#!/usr/bin/env node
// Compares password manager exports on this computer. Built-in Node modules only.
// Never prints a password. The only network use is `scan --check-domains`, which
// looks up site names in DNS, and the pages the user opens during `review`.
import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { lookup as dnsLookup } from 'node:dns/promises'
import fs from 'node:fs'
import { isIP } from 'node:net'
import os from 'node:os'
import path from 'node:path'
import { createInterface } from 'node:readline/promises'
import { fileURLToPath } from 'node:url'

// Spotlight skips folders whose name ends in .noindex.
const WORK = path.join(os.homedir(), 'password-tidy.noindex')
const CLEAR_AFTER = 45
const AFTER = 'after.csv'
const IMPORT = 'import.csv'
const TODO = 'todo.txt'
const STATE = 'decisions.json'

export const TARGETS = {
  apple: {
    name: 'Apple Passwords',
    header: ['Title', 'URL', 'Username', 'Password', 'Notes', 'OTPAuth'],
    row: (e) => [e.title || e.host, e.url, e.username, e.password, e.notes, e.otp],
    keepsCodes: true,
    keepsApps: false,
    exportSteps: 'Passwords app on a Mac: File > Export All Passwords to File.',
    importSteps: 'Passwords app on a Mac: File > Import Passwords from File.',
  },
  google: {
    name: 'Google Password Manager',
    header: ['name', 'url', 'username', 'password', 'note'],
    row: (e) => [e.title || e.host, e.url, e.username, e.password, e.notes],
    keepsCodes: false,
    keepsApps: true,
    exportSteps: 'Chrome: Google Password Manager > Settings > Export passwords > Download file.',
    importSteps: 'Chrome: Google Password Manager > Settings > Import passwords. 3,000 at most per file.',
  },
}

const COLUMNS = {
  title: ['title', 'name'],
  url: ['url', 'login_uri', 'website', 'urls', 'login url'],
  username: ['username', 'login_username', 'login name'],
  password: ['password', 'login_password'],
  notes: ['notes', 'note', 'extra'],
  otp: ['otpauth', 'login_totp', 'totp', 'otpurl', 'otpsecret'],
}

export class Problem extends Error {}

// Site names and usernames come from websites, so drop terminal control codes.
export const safe = (text) => text.replace(/[\p{C}\p{Zl}\p{Zp}]/gu, '?')

export function parseCsv(text) {
  const rows = []
  let row = []
  let field = ''
  let quoted = false
  let used = false
  const endRow = () => {
    row.push(field)
    if (used) rows.push(row)
    row = []
    field = ''
    used = false
  }
  for (let i = 0; i < text.length; i++) {
    const c = text[i]
    if (quoted) {
      if (c !== '"') field += c
      else if (text[i + 1] === '"') field += text[++i]
      else quoted = false
    } else if (c === '"' && field === '') {
      quoted = true
      used = true
    } else if (c === ',') {
      row.push(field)
      field = ''
      used = true
    } else if (c === '\n') endRow()
    else if (c === '\r' && text[i + 1] === '\n') continue
    else {
      field += c
      used = true
    }
  }
  if (quoted) throw new Problem('A CSV file ends in the middle of a quoted value. Export it again.')
  if (used) endRow()
  return rows
}

export const formatCsv = (rows) =>
  rows.map((r) => r.map((v) => (/[",\r\n]|^\s|\s$/.test(v) ? `"${v.replaceAll('"', '""')}"` : v)).join(',')).join('\r\n') + '\r\n'

const scheme = (url) => (url.includes('://') ? url.split('://', 1)[0].toLowerCase() : '')
const parseUrl = (url) => {
  try {
    return new URL(url.includes('://') ? url : `https://${url}`)
  } catch {
    return null
  }
}

export function makeEntry(fields) {
  const e = { title: '', url: '', username: '', password: '', notes: '', otp: '', ...fields }
  const host = (parseUrl(e.url)?.hostname ?? '').replace(/^\[|\]$/g, '').replace(/\.$/, '').toLowerCase()
  e.host = host ? host.replace(/^www\./, '') : e.title.trim().toLowerCase()
  e.isWeb = ['http', 'https', ''].includes(scheme(e.url))
  const name = e.username.trim()
  e.user = name.includes('@') ? name.toLowerCase() : name
  e.label = `${safe(e.host) || '(no site)'}  ${safe(e.username) || '(no username)'}`
  return e
}

function readCsv(file, source) {
  let text
  try {
    text = new TextDecoder('utf-8', { fatal: true }).decode(fs.readFileSync(file))
  } catch (err) {
    if (err instanceof TypeError) throw new Problem(`${path.basename(file)} is not a UTF-8 file. Export it again.`)
    throw err
  }
  const [header = [], ...rows] = parseCsv(text)
  const names = header.map((h) => h.trim().toLowerCase())
  const index = Object.fromEntries(
    Object.entries(COLUMNS).map(([k, options]) => [k, options.map((o) => names.indexOf(o)).find((i) => i >= 0) ?? -1]),
  )
  if (index.url < 0 || index.username < 0 || index.password < 0) {
    throw new Problem(`${path.basename(file)} doesn't look like a password export (no URL, username and password columns).`)
  }
  return rows.map((row, i) => {
    if (row.length !== header.length) {
      throw new Problem(`${path.basename(file)}: entry ${i + 1} has ${row.length} columns instead of ${header.length}. Export it again.`)
    }
    const f = Object.fromEntries(Object.entries(index).map(([k, at]) => [k, at < 0 ? '' : row[at]]))
    // Bitwarden joins several addresses of one login with commas.
    f.url = f.url.split(/,(?=[a-z][a-z0-9+.-]*:\/\/)/i)[0]
    return makeEntry({ ...f, ref: `${source}:${i + 1}`, source })
  })
}

export function groupEntries(entries, to) {
  const groups = new Map()
  for (const e of entries) {
    const key = JSON.stringify([e.host, e.user])
    if (!groups.has(key)) groups.set(key, { key, host: e.host, user: e.user, entries: [] })
    groups.get(key).entries.push(e)
  }
  return [...groups.values()]
    .sort((a, b) => (a.key < b.key ? -1 : 1))
    .map((g) => {
      const byPassword = new Map()
      const targetFirst = [...g.entries.filter((e) => e.source === to), ...g.entries.filter((e) => e.source !== to)]
      for (const e of targetFirst) byPassword.set(e.password, [...(byPassword.get(e.password) ?? []), e])
      return { ...g, candidates: [...byPassword.values()] }
    })
}

// Which copy to keep: one with a verification code setup, then one with notes.
const best = (entries) => {
  const score = (e) => (e.otp ? 2 : 0) + (e.notes ? 1 : 0)
  return entries.reduce((a, b) => (score(b) > score(a) ? b : a))
}
const losesData = (e, kept) => Boolean((e.otp && e.otp !== kept.otp) || (e.notes && e.notes !== kept.notes))

const chosenCandidate = (g, decision) => g.candidates.find((c) => c.some((e) => e.ref === decision.use))

// Decisions: { use: ref }, 'drop' or 'reset'.
export function makePlan(groups, state) {
  const target = TARGETS[state.to]
  const plan = { import: [], delete: [], update: [], reset: [], check: [], undecided: [], apps: [], codes: [] }
  const dead = new Set(state.dead)
  const add = (e) => {
    plan.import.push(e)
    if (e.otp && !target.keepsCodes) plan.codes.push(e)
  }
  for (const g of groups) {
    const decision = state.decisions[g.key]
    const own = g.entries.filter((e) => e.source === state.to)
    if (decision === 'drop') {
      plan.delete.push(...own)
      continue
    }
    if (!decision && (g.candidates.length > 1 || dead.has(g.host))) {
      plan.undecided.push(g)
      continue
    }
    if (decision === 'reset') {
      plan.reset.push(g)
      if (!own.length) add(best(g.entries))
      continue
    }
    const chosen = decision ? chosenCandidate(g, decision) : g.candidates[0]
    const chosenOwn = chosen.filter((e) => e.source === state.to)
    let keep
    if (chosenOwn.length) keep = best(chosenOwn)
    else if (own.length) {
      // An import does not replace an existing password, so this one is edited by hand.
      keep = best(own)
      plan.update.push(keep)
    } else {
      keep = best(chosen)
      if (!keep.isWeb && !target.keepsApps) {
        plan.apps.push(keep)
        continue
      }
      add(keep)
    }
    for (const e of g.entries) {
      if (e === keep) continue
      if (losesData(e, keep)) plan.check.push(e)
      else if (e.source === state.to) plan.delete.push(e)
    }
  }
  return plan
}

// The entries whose password must be in the target before other copies can go.
function expected(groups, state) {
  return groups.flatMap((g) => {
    const decision = state.decisions[g.key]
    if (decision === 'drop' || decision === 'reset') return []
    return decision ? [chosenCandidate(g, decision)[0]] : g.candidates.map((c) => c[0])
  })
}

function todoText(plan, target) {
  const lines = ['No passwords in this file, but it does list your sites and usernames.', '']
  const section = (title, rows) => {
    if (rows.length) lines.push(`${title} (${rows.length})`, ...rows.map((r) => `  [ ] ${r}`), '')
  }
  const labels = (list) => list.map((e) => e.label)
  section(`UPDATE in ${target.name}: the password from the other place was the right one`, labels(plan.update))
  section('RESET on the site: no saved password worked', plan.reset.map((g) => g.entries[0].label))
  section('LOOK at both copies first: one has notes or a code the other lacks', plan.check.map((e) => `${e.label}  (${e.source} copy)`))
  section(`SET UP THE VERIFICATION CODE again: ${target.name} does not import it`, labels(plan.codes))
  section('ADD BY HAND if you still use the app: saved for an Android app', labels(plan.apps))
  section(`DELETE from ${target.name}. Keep any entry that shows a passkey`, labels(plan.delete))
  return lines.join('\n')
}

function writePrivate(file, text) {
  const tmp = `${file}.tmp`
  fs.rmSync(tmp, { force: true })
  fs.writeFileSync(tmp, text, { flag: 'wx', mode: 0o600 })
  fs.renameSync(tmp, file)
}

export class Workspace {
  constructor(folder) {
    this.folder = folder
  }

  file(name) {
    return path.join(this.folder, name)
  }

  has(name) {
    return fs.existsSync(this.file(name))
  }

  exports() {
    if (!fs.existsSync(this.folder)) throw new Problem('Run `start` first.')
    return fs.readdirSync(this.folder).filter((f) => /^[^.].*\.csv$/i.test(f) && ![AFTER, IMPORT].includes(f)).sort()
  }

  load() {
    const saved = this.has(STATE) ? JSON.parse(fs.readFileSync(this.file(STATE), 'utf8')) : null
    if (!saved) throw new Problem('Run `start` first.')
    const names = this.exports()
    if (!names.includes(`${saved.to}.csv`)) throw new Problem(`Missing ${this.file(`${saved.to}.csv`)}. Run \`start\` for the export steps.`)
    const digest = createHash('sha256')
    const rows = names.flatMap((name) => {
      fs.chmodSync(this.file(name), 0o600)
      digest.update(name).update('\0').update(createHash('sha256').update(fs.readFileSync(this.file(name))).digest())
      return readCsv(this.file(name), name.replace(/\.csv$/i, ''))
    })
    const exportsId = digest.digest('hex')
    // An entry without a password may be a passkey, so never suggest changing it.
    const entries = rows.filter((e) => e.password)
    let state = saved
    if (saved.exports !== exportsId) {
      if (Object.keys(saved.decisions).length) console.log('The export files changed, so earlier decisions were dropped.')
      // Decisions point at row numbers, so they only hold for these exact files.
      state = { to: saved.to, exports: exportsId, decisions: {}, dead: [] }
    }
    return { entries, state, blank: rows.length - entries.length, groups: groupEntries(entries, state.to) }
  }

  save(state) {
    writePrivate(this.file(STATE), JSON.stringify(state, null, 1))
  }
}

async function missing(host) {
  try {
    await dnsLookup(host)
    return false
  } catch (err) {
    return err.code === 'ENOTFOUND'
  }
}

const checkable = (e) => e.isWeb && e.host.includes('.') && !isIP(e.host) && !/\.(local|internal|lan|home\.arpa|test)$/.test(e.host)

export async function deadHosts(entries, lookup = missing) {
  // A lost connection also looks like "not found", so known names must resolve before and after.
  const online = async () => !(await lookup('apple.com')) && !(await lookup('google.com'))
  if (!(await online())) throw new Problem("Can't look up apple.com or google.com, so domain checks would be wrong. Check your connection or VPN.")
  const hosts = [...new Set(entries.filter(checkable).map((e) => e.host))].sort()
  const dead = []
  const gone = async (host) => {
    const labels = host.split('.')
    for (const name of new Set([host, `www.${host}`, labels.length > 2 ? labels.slice(1).join('.') : host])) {
      if (!(await lookup(name))) return false
    }
    return true
  }
  for (let i = 0; i < hosts.length; i += 16) {
    const batch = hosts.slice(i, i + 16)
    const result = await Promise.all(batch.map(gone))
    dead.push(...batch.filter((_, n) => result[n]))
  }
  if (!(await online())) throw new Problem('The connection dropped during the domain check. Run it again.')
  return dead
}

const COPY_JS = `
ObjC.import('AppKit');
function run(argv) {
  const data = $.NSFileHandle.fileHandleWithStandardInput.readDataToEndOfFile;
  const text = $.NSString.alloc.initWithDataEncoding(data, 4);
  const pb = argv[0] ? $.NSPasteboard.pasteboardWithName(argv[0]) : $.NSPasteboard.generalPasteboard;
  pb.prepareForNewContentsWithOptions(1);
  pb.setStringForType(text, 'public.utf8-plain-text');
  pb.setStringForType('', 'org.nspasteboard.ConcealedType');
  return String(pb.changeCount);
}`
const CLEAR_JS = `
ObjC.import('AppKit');
function run(argv) {
  const pb = argv[1] ? $.NSPasteboard.pasteboardWithName(argv[1]) : $.NSPasteboard.generalPasteboard;
  if (String(pb.changeCount) === argv[0]) pb.clearContents;
}`

// macOS only: copies stay on this Mac, are marked as secret for clipboard managers,
// and are cleared only if nothing else was copied since. Elsewhere the clipboard can
// be kept in a history or synced, so the user copies from the password manager.
export class Clipboard {
  constructor(board = '', platform = process.platform) {
    this.board = board
    this.available = platform === 'darwin'
    process.on('exit', () => this.clear())
  }

  script(code, args, input) {
    return spawnSync('/usr/bin/osascript', ['-l', 'JavaScript', '-e', code, ...args], { input, encoding: 'utf8' })
  }

  copy(text) {
    this.clear()
    const done = this.script(COPY_JS, [this.board], text)
    if (done.status !== 0) throw new Problem("Couldn't copy to the clipboard.")
    this.count = done.stdout.trim()
    this.timer = setTimeout(() => this.clear(), CLEAR_AFTER * 1000)
    this.timer.unref()
  }

  clear() {
    clearTimeout(this.timer)
    const count = this.count
    this.count = undefined
    if (count) this.script(CLEAR_JS, [count, this.board])
  }
}

// Only the site's front page over https: saved paths can hold old tokens.
export function siteUrl(entry) {
  if (!entry.isWeb || !entry.url || !entry.host.includes('.')) return null
  const host = parseUrl(entry.url)?.hostname
  return host && /^[a-z0-9.-]+$/.test(host) ? `https://${host}/` : null
}

function open(target) {
  const [command, ...args] = {
    darwin: ['/usr/bin/open'],
    win32: ['rundll32', 'url.dll,FileProtocolHandler'],
  }[process.platform] ?? ['xdg-open']
  spawnSync(command, [...args, target], { stdio: 'ignore' })
}

export const commands = {
  start(ws, { to }) {
    const target = TARGETS[to]
    if (!target) throw new Problem('Say where the passwords should end up: `start --to apple` or `start --to google`.')
    if (ws.has(STATE) && JSON.parse(fs.readFileSync(ws.file(STATE), 'utf8')).to !== to) {
      throw new Problem('A cleanup into another manager is in progress. Run `clean` first.')
    }
    const isNew = !fs.existsSync(ws.folder)
    fs.mkdirSync(ws.folder, { mode: 0o700, recursive: true })
    fs.chmodSync(ws.folder, 0o700)
    if (isNew && process.platform === 'darwin') {
      console.log('Keeping the work folder out of Time Machine backups (about 10 seconds)...')
      const done = spawnSync('/usr/bin/tmutil', ['addexclusion', ws.folder], { stdio: 'ignore' })
      if (done.status !== 0) console.log("That didn't work: a backup that runs before `clean` can hold the exports.")
    }
    if (!ws.has(STATE)) ws.save({ to, exports: '', decisions: {}, dead: [] })
    console.log(`Work folder: ${ws.folder}

1. Export from ${target.name}, and save it in that folder as ${to}.csv.
   ${target.exportSteps}
2. Export every other place that holds passwords as CSV, one file each, named after it
   (google.csv, firefox.csv, bitwarden.csv). Save them in that folder, not in Downloads.
3. Run \`scan\`, then \`review\`, then \`finish\`, then \`verify\`. Run \`clean\` the same day.

The export files are NOT encrypted. Any program on this computer could read them.`)
  },

  async scan(ws, { checkDomains, lookup }) {
    const { entries, state, blank, groups } = ws.load()
    if (checkDomains) {
      console.log("Looking up each site's domain (your DNS provider sees the site names)...")
      state.dead = await deadHosts(entries, lookup)
      state.checkedDomains = true
    }
    ws.save(state)
    const plan = makePlan(groups, state)
    const target = TARGETS[state.to]
    const lines = ws.exports().map((f) => f.replace(/\.csv$/i, '')).map((s) => [`Entries in ${safe(s)}`, entries.filter((e) => e.source === s).length])
    lines.push(
      ['Separate logins', groups.length],
      ['Without a password (left alone)', blank],
      ['Different passwords for one login', groups.filter((g) => g.candidates.length > 1).length],
      ['Domain no longer exists', state.checkedDomains ? groups.filter((g) => state.dead.includes(g.host)).length : 'not checked (use --check-domains)'],
      [`To import into ${target.name}`, plan.import.length],
      ['Android app logins to add by hand', plan.apps.length],
      [`Extra copies in ${target.name} to delete`, plan.delete.length],
      ['Copies with extra notes or codes', plan.check.length],
      ['Still to decide in `review`', plan.undecided.length],
    )
    const width = Math.max(...lines.map(([k]) => k.length)) + 2
    console.log(`\n${lines.map(([k, v]) => `${`${k}:`.padEnd(width)}${v}`).join('\n')}`)
  },

  async review(ws, { ask, clipboard = new Clipboard(), browse = open }) {
    const { state, groups } = ws.load()
    const todo = makePlan(groups, state).undecided
    console.log(`${todo.length} to go. Quit any time, decisions are saved as you go.`)
    console.log("Sign in only on the real site, and stop after a failed try or two so you don't get locked out.")
    if (!clipboard.available) console.log('Copy the passwords to try from the manager named next to each one.')
    const copyHelp = clipboard.available ? 'c1=copy 1  ' : ''
    for (const [n, g] of todo.entries()) {
      console.log(`\n[${n + 1}/${todo.length}] ${g.entries[0].label}`)
      if (state.dead.includes(g.host)) console.log("  This site's domain no longer exists.")
      g.candidates.forEach((c, i) => console.log(`  password ${i + 1}: saved in ${[...new Set(c.map((e) => safe(e.source)))].join(', ')}`))
      for (;;) {
        const answer = (await ask(`  o=open site  ${copyHelp}k1=keep 1  r=none works  d=drop login  s=skip  q=quit > `)).trim().toLowerCase()
        const [, action, number] = /^([ck])(\d+)$/.exec(answer) ?? []
        const candidate = g.candidates[number - 1]
        const decide = (decision) => {
          state.decisions[g.key] = decision
          ws.save(state)
        }
        if (answer === 'q') return clipboard.clear()
        if (answer === 's') break
        if (answer === 'o') {
          const url = g.entries.map(siteUrl).find(Boolean)
          if (url) browse(url)
          else console.log('  No web page saved for this one.')
        } else if (action === 'c' && candidate && clipboard.available) {
          clipboard.copy(candidate[0].password)
          console.log(`  Copied. The clipboard clears in ${CLEAR_AFTER} seconds.`)
        } else if (action === 'k' && candidate) {
          decide({ use: candidate[0].ref })
          if (candidate[0].source !== state.to && g.entries.some((e) => e.source === state.to)) {
            if (clipboard.available) clipboard.copy(candidate[0].password)
            console.log(`  ${clipboard.available ? 'Copied. ' : ''}Update this one in ${TARGETS[state.to].name} now: the import can't replace it.`)
          }
          break
        } else if (answer === 'r') {
          decide('reset')
          break
        } else if (answer === 'd') {
          if ((await ask('  Drop every saved password for this login? Type yes > ')).trim().toLowerCase() === 'yes') {
            decide('drop')
            break
          }
        } else console.log("  Didn't understand that.")
      }
    }
    console.log("\nThat's the end of the list. Skipped ones come back next time. Next: `finish`.")
  },

  finish(ws) {
    const { state, groups } = ws.load()
    const target = TARGETS[state.to]
    const plan = makePlan(groups, state)
    writePrivate(ws.file(IMPORT), formatCsv([target.header, ...plan.import.map(target.row)]))
    writePrivate(ws.file(TODO), todoText(plan, target))
    console.log(`${plan.import.length} logins to import: ${ws.file(IMPORT)}
Steps by hand: ${ws.file(TODO)}

1. ${target.importSteps} Choose ${IMPORT}.
2. Work through ${TODO}, but delete nothing until \`verify\` passes.`)
    if (plan.undecided.length) {
      console.log(`\nSTOP: ${plan.undecided.length} logins are still undecided and are not in either file.
Don't delete anything yet. Run \`review\`, then \`finish\` again.`)
    } else {
      console.log(`3. Export from ${target.name} again, as ${AFTER} in the same folder.
4. Run \`verify\`.`)
    }
  },

  verify(ws) {
    const { state, groups } = ws.load()
    const target = TARGETS[state.to]
    if (!ws.has(AFTER)) throw new Problem(`Export from ${target.name} again, and save the file as ${ws.file(AFTER)}`)
    fs.chmodSync(ws.file(AFTER), 0o600)
    const id = (e) => JSON.stringify([e.host, e.user, e.password])
    const now = new Set(readCsv(ws.file(AFTER), 'after').map(id))
    const lost = expected(groups, state).filter((e) => !now.has(id(e)))
    const { undecided } = makePlan(groups, state)
    for (const e of lost) console.log(`  MISSING:    ${e.label}  (from ${safe(e.source)})`)
    for (const g of undecided) console.log(`  UNDECIDED:  ${g.entries[0].label}`)
    if (lost.length || undecided.length) {
      console.log(`\nDon't delete anything yet.
An entry you changed or removed on purpose since the first export also shows up here.`)
      return 1
    }
    console.log(`${target.name} has every password you decided to keep.
Before you clear the other places, check each one for passkeys: clearing can delete those too,
and they are not in these files. Then run \`clean\`.`)
  },

  async clean(ws, { ask }) {
    const found = fs.existsSync(ws.folder)
      ? [...ws.exports(), ...[AFTER, IMPORT, TODO, STATE].filter((f) => ws.has(f))].map((f) => ws.file(f))
      : []
    if (!found.length) return console.log('Nothing to delete.')
    console.log(`These files will be deleted for good:\n${found.map((f) => `  ${safe(f)}`).join('\n')}`)
    if ((await ask('Import finished and checked? Type delete > ')).trim().toLowerCase() !== 'delete') return console.log('Nothing deleted.')
    found.forEach((f) => fs.rmSync(f))
    console.log('Deleted. Also check Downloads and the trash for other copies of the exports.')
    if (fs.readdirSync(ws.folder).every((f) => f === '.DS_Store')) fs.rmSync(ws.folder, { recursive: true })
    else console.log(`Other files are still in ${ws.folder}.`)
  },
}

const USAGE = `Usage: node password-tidy.mjs <command>

  start --to apple|google   make the work folder and show the export steps
  scan [--check-domains]    count duplicates, conflicts and dead sites
  review                    decide conflicts one by one
  finish                    write the import file and a to-do list
  verify                    check that every password you kept arrived
  clean                     delete the exports and everything this tool wrote`

async function main([name, ...args]) {
  const flags = { start: ['--to'], scan: ['--check-domains'] }[name] ?? []
  const known = args.length === 0 || (flags.includes(args[0]) && args.length === (name === 'start' ? 2 : 1))
  if (!Object.hasOwn(commands, name ?? '') || !known) {
    console.log(USAGE)
    return name ? 2 : 0
  }
  // The output names sites and accounts, so keep it out of logs, pipes and AI tools.
  if (!process.stdin.isTTY || !process.stdout.isTTY) {
    console.error('Run this yourself in a terminal window.')
    return 2
  }
  process.umask(0o077)
  // Closing the terminal window must still clear a copied password.
  for (const signal of ['SIGHUP', 'SIGTERM', 'SIGINT']) process.on(signal, () => process.exit(1))
  let rl
  const ask = (question) => {
    if (!rl) {
      rl = createInterface({ input: process.stdin, output: process.stdout, historySize: 0 })
      const stop = () => {
        console.log('\nStopped. Decisions so far are saved.')
        process.exit(130)
      }
      rl.on('SIGINT', stop)
      rl.on('close', stop)
    }
    return rl.question(question)
  }
  try {
    return (await commands[name](new Workspace(WORK), { ask, to: args[1], checkDomains: args.includes('--check-domains') })) ?? 0
  } catch (err) {
    if (!(err instanceof Problem)) throw err
    console.error(err.message)
    return 1
  } finally {
    rl?.removeAllListeners('close')
    rl?.close()
  }
}

if (process.argv[1] && fs.realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exit(await main(process.argv.slice(2)))
}
