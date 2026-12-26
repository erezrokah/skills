#!/usr/bin/env node
// Compares password manager exports on this computer. Built-in Node modules only.
// Never prints a password. The only network use is `scan --check-domains`, which
// looks up site names in DNS, and the pages the user opens during `review`.
//
// Outside a terminal the output has counts and fixed messages only, so that an AI
// assistant can run it: no site names, usernames, file contents or raw errors. The one
// exception is `scan --show-sites`, which the user has to agree to: it adds site names.
import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { lookup as dnsLookup } from 'node:dns/promises'
import fs from 'node:fs'
import { isIP } from 'node:net'
import os from 'node:os'
import path from 'node:path'
import { createInterface } from 'node:readline/promises'
import { fileURLToPath } from 'node:url'
import { parseArgs } from 'node:util'

// Spotlight skips folders whose name ends in .noindex.
const WORK = path.join(os.homedir(), 'password-tidy.noindex')
const CLEAR_AFTER = 45
const ROUND = 10
const AFTER = 'after.csv'
const IMPORT = 'import.csv'
const TODO = 'todo.txt'
const STATE = 'decisions.json'
const WINDOW = 'open-in-terminal.command'
const SAVE_FOLDERS = ['Downloads', 'Desktop', 'Documents']
const DAY = 24 * 60 * 60 * 1000

export const TARGETS = {
  apple: {
    name: 'Apple Passwords',
    header: ['Title', 'URL', 'Username', 'Password', 'Notes', 'OTPAuth'],
    row: (e) => [e.title || e.host, e.url, e.username, e.password, e.notes, e.otp],
    keepsCodes: true,
    keepsApps: false,
    exportSteps: 'Passwords app on a Mac: unlock it, then File > Export All Passwords to File > Export Passwords.',
    importSteps: 'Passwords app on a Mac: File > Import Passwords from File > Choose File.',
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
  used: ['timelastused'],
}

const MONEY = `
    paypal.com wise.com revolut.com stripe.com klarna.com n26.com monzo.com starlingbank.com venmo.com cash.app
    payoneer.com skrill.com westernunion.com remitly.com coinbase.com binance.com kraken.com bitstamp.net
    crypto.com gemini.com etoro.com interactivebrokers.com ibkr.com robinhood.com fidelity.com schwab.com
    vanguard.com etrade.com morganstanley.com tradingview.com trading212.com degiro.com degiro.nl degiro.eu
    saxobank.com plus500.com wealthfront.com betterment.com americanexpress.com visa.com mastercard.com
    dinersclub.com discover.com chase.com bankofamerica.com wellsfargo.com capitalone.com citi.com citibank.com
    usbank.com pnc.com truist.com ally.com sofi.com navyfederal.org usaa.com creditkarma.com experian.com
    equifax.com transunion.com intuit.com rbc.com rbcroyalbank.com td.com scotiabank.com bmo.com cibc.com
    questrade.com wealthsimple.com tangerine.ca hsbc.com hsbc.co.uk barclays.co.uk barclaycard.co.uk
    lloydsbank.com lloydsbank.co.uk natwest.com rbs.co.uk santander.com santander.co.uk santander.pt santander.es
    halifax.co.uk halifax-online.co.uk nationwide.co.uk tsb.co.uk hl.co.uk aib.ie permanenttsb.ie sparkasse.de
    commerzbank.de deutsche-bank.de dkb.de ing.com ing.de ing.nl comdirect.de consorsbank.de postbank.de
    traderepublic.com scalable.capital volksbank.de erstebank.at raiffeisen.at raiffeisen.ch ubs.com
    postfinance.ch zkb.ch swissquote.com swissquote.ch abnamro.nl rabobank.nl bunq.com asnbank.nl knab.nl ics-
    cards.nl kbc.be belfius.be bnpparibasfortis.be bnpparibas.net credit-agricole.fr societegenerale.fr
    boursorama.com boursobank.com labanquepostale.fr lcl.fr caisse-epargne.fr bbva.com bbva.es caixabank.es
    bankinter.com ingdirect.es openbank.es sabadell.com cgd.pt millenniumbcp.pt novobanco.pt bancobpi.pt
    activobank.pt moey.pt creditoagricola.pt montepio.pt unibanco.pt wizink.pt mbway.pt intesasanpaolo.com
    unicredit.it finecobank.com poste.it nexi.it nordea.com nordea.fi nordea.se nordea.dk swedbank.se seb.se
    handelsbanken.se avanza.se nordnet.se danskebank.dk danskebank.com dnb.no op.fi klarna.se pkobp.pl mbank.pl
    ingbank.pl csob.cz kb.cz otpbank.hu bankhapoalim.co.il leumi.co.il discountbank.co.il mizrahi-tefahot.co.il
    fibi.co.il bankyahav.co.il bankjerusalem.co.il onezerobank.com isracard.co.il cal-online.co.il max.co.il
    americanexpress.co.il psagot.co.il meitavdash.co.il meitav.co.il ibi.co.il xnes.co.il altshul.co.il harel-
    group.co.il migdal.co.il menora.co.il clalbit.co.il fnx.co.il payboxapp.com bitpay.co.il commbank.com.au
    westpac.com.au anz.com anz.com.au nab.com.au ing.com.au macquarie.com asb.co.nz kiwibank.co.nz hdfcbank.com
    icicibank.com onlinesbi.sbi axisbank.com kotak.com zerodha.com paytm.com phonepe.com dbs.com dbs.com.sg
    ocbc.com uob.com.sg maybank2u.com.my rakuten-card.co.jp smbc.co.jp mufg.jp itau.com.br bradesco.com.br
    bb.com.br caixa.gov.br nubank.com.br inter.co mercadopago.com mercadopago.com.br mercadopago.com.ar
    bancolombia.com bbva.mx banorte.com absa.co.za fnb.co.za standardbank.co.za nedbank.co.za capitecbank.co.za
`.trim().split(/\s+/)

// Most important first. Only well-known names: everything else is "not sure".
const GROUPS = {
  Email: ['gmail.com', 'accounts.google.com', 'google.com', 'outlook.com', 'live.com', 'hotmail.com', 'yahoo.com', 'icloud.com', 'proton.me', 'fastmail.com', 'gmx.net', 'gmx.com', 'aol.com', 'zoho.com'],
  'Platform or password manager': ['apple.com', 'microsoft.com', 'microsoftonline.com', '1password.com', 'bitwarden.com', 'dashlane.com', 'lastpass.com'],
  Money: MONEY,
  'Storage and work': ['dropbox.com', 'github.com', 'gitlab.com', 'slack.com', 'zoom.us', 'notion.so', 'atlassian.com', 'atlassian.net', 'figma.com', 'canva.com', 'adobe.com', 'cloudflare.com', 'aws.amazon.com', 'openai.com', 'claude.ai'],
  Social: ['facebook.com', 'instagram.com', 'x.com', 'twitter.com', 'linkedin.com', 'reddit.com', 'tiktok.com', 'pinterest.com', 'discord.com', 'snapchat.com', 'whatsapp.com', 'telegram.org'],
  'Shopping and travel': ['amazon.com', 'ebay.com', 'etsy.com', 'aliexpress.com', 'ikea.com', 'walmart.com', 'target.com', 'booking.com', 'airbnb.com', 'uber.com', 'expedia.com', 'shein.com', 'temu.com'],
  'Streaming and games': ['netflix.com', 'spotify.com', 'disneyplus.com', 'hulu.com', 'twitch.tv', 'steampowered.com', 'epicgames.com', 'playstation.com', 'nintendo.com', 'xbox.com'],
}
const NOT_SURE = 'Not sure'

// Short names for `mark`, in the order of GROUPS.
const MARKS = Object.fromEntries(['email', 'platform', 'money', 'work', 'social', 'shopping', 'streaming'].map((k, i) => [k, Object.keys(GROUPS)[i]]))

export function groupOf(host, marks = {}) {
  if (Object.hasOwn(marks, host)) return marks[host]
  for (const [name, sites] of Object.entries(GROUPS)) {
    if (sites.some((site) => host === site || host.endsWith(`.${site}`))) return name
  }
  if (/(^|[.-])(web)?mail[.-]/.test(host)) return 'Email'
  if (/bank|banco|banque|banca|sparkasse|creditunion|brokerage/.test(host)) return 'Money'
  if (/(^|\.)amazon\./.test(host)) return 'Shopping and travel'
  return NOT_SURE
}
const rank = (host, marks) => [...Object.keys(GROUPS), NOT_SURE].indexOf(groupOf(host, marks))

// "app.shop.example", "shop.co.uk" and the Android app "com.shop.android" all give "shop".
// Only for showing similar logins together: it is a guess, so nothing is merged by it.
export function brandOf(entry) {
  const labels = entry.host.split('.')
  if (isIP(entry.host) || labels.length < 2) return entry.host
  if (!entry.isWeb) return labels[1]
  const country = labels.length > 2 && labels.at(-1).length === 2 && /^(co|com|org|net|gov|ac|edu|or|ne)$/.test(labels.at(-2))
  return labels.at(country ? -3 : -2)
}

// `message` can name files and sites. `code` is what is shown outside a terminal.
export class Problem extends Error {
  constructor(message, code = message) {
    super(message)
    this.code = code
  }
}

const KNOWN_SOURCES = ['apple', 'google', 'chrome', 'brave', 'edge', 'firefox', 'safari', 'bitwarden', '1password', 'dashlane', 'lastpass', 'keepassxc', 'protonpass', 'nordpass', 'notes']
const publicSource = (name) => (KNOWN_SOURCES.includes(name.toLowerCase()) ? name.toLowerCase() : 'another file')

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
  const e = { title: '', url: '', username: '', password: '', notes: '', otp: '', used: '', ...fields }
  const host = (parseUrl(e.url)?.hostname ?? '').replace(/^\[|\]$/g, '').replace(/\.$/, '').toLowerCase()
  e.host = host ? host.replace(/^www\./, '') : e.title.trim().toLowerCase()
  e.isWeb = ['http', 'https', ''].includes(scheme(e.url))
  const name = e.username.trim()
  e.user = name.includes('@') ? name.toLowerCase() : name
  e.label = `${safe(e.host) || '(no site)'}  ${safe(e.username) || '(no username)'}`
  return e
}

function readRows(file) {
  let text
  try {
    text = new TextDecoder('utf-8', { fatal: true }).decode(fs.readFileSync(file))
  } catch (err) {
    if (err instanceof TypeError) throw new Problem(`${path.basename(file)} is not a UTF-8 file. Export it again.`, 'A file is not UTF-8. Export it again.')
    throw err
  }
  return parseCsv(text)
}

const detectColumns = (header) => {
  const names = header.map((h) => h.trim().toLowerCase())
  return Object.fromEntries(
    Object.entries(COLUMNS).map(([k, options]) => [k, options.map((o) => names.indexOf(o)).find((i) => i >= 0) ?? -1]),
  )
}
const complete = (index) => index.url >= 0 && index.username >= 0 && index.password >= 0

const lastUsed = (value) => {
  const date = new Date(Number(value))
  return /^\d{13}$/.test(value) && !Number.isNaN(date.getTime()) ? date.toISOString().slice(0, 7) : ''
}

function readCsv(file, source, chosen) {
  const rows = readRows(file)
  const width = rows[0]?.length ?? 0
  const index = chosen ? { ...Object.fromEntries(Object.keys(COLUMNS).map((k) => [k, -1])), ...chosen.index } : detectColumns(rows[0] ?? [])
  const name = path.basename(file)
  if (!complete(index)) {
    throw new Problem(
      `${name}: can't tell which columns hold the site, username and password. Run \`columns\` if this is your own list, or export it again.`,
      `Can't tell the columns of a file (${publicSource(source)}). If it is the user's own list, they run \`columns\` in their terminal.`,
    )
  }
  const from = !chosen || chosen.header ? 1 : 0
  return rows.slice(from).map((row, i) => {
    if (row.length !== width) {
      throw new Problem(
        `${name}: entry ${i + 1} has ${row.length} columns instead of ${width}. Export it again.`,
        `A file (${publicSource(source)}) has a broken row. Export it again.`,
      )
    }
    const f = Object.fromEntries(Object.entries(index).map(([k, at]) => [k, at < 0 ? '' : row[at]]))
    // Bitwarden joins several addresses of one login with commas.
    f.url = f.url.split(/,(?=[a-z][a-z0-9+.-]*:\/\/)/i)[0]
    // A personal list often has a name ("Netflix") where an export has an address.
    if (chosen && !/^\S+\.\S+$/.test(f.url.trim())) {
      f.title = f.url
      f.url = ''
    }
    f.used = lastUsed(f.used)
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

// An Android app login or a name without an address: an import can't place these.
const byHand = (e, target) => (!e.isWeb && !target.keepsApps) || !e.url

const chosenCandidate = (g, decision) => g.candidates.find((c) => c.some((e) => e.ref === decision.use))

// Decisions: { use: ref, flag?: 'close' | 'unsure' }, 'drop' or 'reset'.
export function makePlan(groups, state) {
  const target = TARGETS[state.to]
  const plan = { import: [], delete: [], update: [], reset: [], check: [], undecided: [], hand: [], codes: [], close: [], unsure: [] }
  const dead = new Set(state.dead)
  const add = (e) => {
    if (byHand(e, target)) {
      plan.hand.push(e)
      return
    }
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
    if (decision?.flag) plan[decision.flag].push(g.entries[0])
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

// Something added by hand gets a new address, so match it by name as well as by password.
const words = (text) => text.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter((w) => w.length > 2 && !['com', 'org', 'net', 'app', 'android', 'www'].includes(w))
const arrived = (e, now, target) =>
  now.some((n) => n.user === e.user && n.password === e.password &&
    (n.host === e.host || (byHand(e, target) && words(e.host).some((w) => words(`${n.host} ${n.title}`).includes(w)))))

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
  section('ADD BY HAND: saved for an Android app, or without a web address. Keep the name in the title', labels(plan.hand))
  section('CLOSE THE ACCOUNT on the site if you no longer use it, then delete the login', labels(plan.close))
  section("FIND OUT what this is. Search your email for the site's name. The login is kept", labels(plan.unsure))
  section(`DELETE from ${target.name}. Keep any entry that shows a passkey`, labels(plan.delete))
  return lines.join('\n')
}

// The first row of a CSV file, without reading the logins below it.
function readHeader(file) {
  const fd = fs.openSync(file, 'r')
  try {
    const buffer = Buffer.alloc(4096)
    const line = new TextDecoder().decode(buffer.subarray(0, fs.readSync(fd, buffer))).split(/\r?\n/, 1)[0]
    return parseCsv(line)[0] ?? []
  } catch (err) {
    if (err instanceof Problem) return []
    throw err
  } finally {
    fs.closeSync(fd)
  }
}

// Apple's export has columns of its own (Safari has the same passwords). Chrome, Brave and Edge all write the Google ones.
function looksLike(header, source) {
  const isApple = header.join() === TARGETS.apple.header.join()
  return ['apple', 'safari'].includes(source) ? isApple : !isApple && complete(detectColumns(header))
}

function findExports(home, source) {
  const found = []
  for (const name of SAVE_FOLDERS) {
    const folder = path.join(home, name)
    if (!fs.existsSync(folder)) continue
    let files
    try {
      files = fs.readdirSync(folder)
    } catch (err) {
      if (['EPERM', 'EACCES'].includes(err.code)) throw new Problem(`No permission to look in ${name}. Allow it when the computer asks, or add the path of the file.`)
      throw err
    }
    for (const f of files.filter((f) => /\.csv$/i.test(f))) {
      const file = path.join(folder, f)
      const stat = fs.lstatSync(file)
      if (stat.isFile() && Date.now() - stat.mtimeMs < DAY && looksLike(readHeader(file), source)) found.push({ file, folder: name, time: stat.mtimeMs })
    }
  }
  return found.sort((a, b) => b.time - a.time)
}

function moveFile(from, to) {
  try {
    fs.renameSync(from, to)
  } catch (err) {
    if (err.code !== 'EXDEV') throw err
    fs.copyFileSync(from, to)
    fs.rmSync(from)
  }
  fs.chmodSync(to, 0o600)
}

const quote = (text) => `'${text.replaceAll("'", "'\\''")}'`
export const windowScript = (command) => `#!/bin/sh
clear
${quote(process.execPath)} ${quote(fileURLToPath(import.meta.url))} ${command}
echo
echo 'You can close this window and go back to Claude.'
`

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

  state() {
    if (!this.has(STATE)) throw new Problem('Run `start` first.')
    return JSON.parse(fs.readFileSync(this.file(STATE), 'utf8'))
  }

  load() {
    const saved = this.state()
    const names = this.exports()
    if (!names.includes(`${saved.to}.csv`)) {
      throw new Problem(`Missing ${this.file(`${saved.to}.csv`)}. Run \`start\` for the export steps.`, `Missing ${saved.to}.csv in the work folder.`)
    }
    const digest = createHash('sha256').update(JSON.stringify(saved.columns ?? {}))
    const rows = names.flatMap((name) => {
      fs.chmodSync(this.file(name), 0o600)
      digest.update(name).update('\0').update(createHash('sha256').update(fs.readFileSync(this.file(name))).digest())
      return readCsv(this.file(name), name.replace(/\.csv$/i, ''), saved.columns?.[name])
    })
    const exportsId = digest.digest('hex')
    // An entry without a password may be a passkey, so never suggest changing it.
    const entries = rows.filter((e) => e.password)
    let state = saved
    if (saved.exports !== exportsId) {
      if (Object.keys(saved.decisions).length) console.log('The export files changed, so earlier decisions were dropped.')
      // Decisions point at row numbers, so they only hold for these exact files.
      state = { to: saved.to, columns: saved.columns, marks: saved.marks, exports: exportsId, decisions: {}, dead: [] }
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

// Only addresses that start with http(s): in a personal list anything can be in the wrong
// column. A site name can also hold the user's own name (bob.example.com, or the domain of
// their email address), so those are left out.
export function unsureSites(groups, marks) {
  const unsure = groups.filter((g) => groupOf(g.host, marks) === NOT_SURE)
  const own = [...new Set(groups.flatMap((g) => g.user.toLowerCase().split('@')))].filter(Boolean)
  const shown = (e) =>
    /^https?$/.test(scheme(e.url)) && checkable(e) && /^[a-z0-9.-]+$/.test(e.host) && !own.some((name) => `.${e.host}.`.includes(`.${name}.`))
  const visible = unsure.filter((g) => g.entries.some(shown))
  return { sites: [...new Set(visible.map((g) => g.host))].sort(), hidden: unsure.length - visible.length }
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

function table(lines) {
  const width = Math.max(...lines.map(([k]) => k.length)) + 2
  console.log(lines.map(([k, v]) => `${`${k}:`.padEnd(width)}${v}`).join('\n'))
}

function families(groups) {
  const found = new Map()
  for (const g of groups) {
    const brand = brandOf(g.entries[0])
    found.set(brand, [...(found.get(brand) ?? []), g])
  }
  return found
}

export const commands = {
  start(ws, { to }) {
    const target = TARGETS[to]
    if (!target) throw new Problem('Say where the passwords should end up: `start --to apple` or `start --to google`.')
    if (ws.has(STATE) && ws.state().to !== to) {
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

1. Export from ${target.name}, and save the file in Downloads under any name.
   ${target.exportSteps}
   Then run \`collect --as ${to}\`, which moves it into the work folder.
2. Do the same for every other place that holds passwords, one at a time:
   \`collect --as google\`, \`collect --as firefox\`, \`collect --as bitwarden\`.
   Your own spreadsheet of passwords: save it as CSV, run \`collect --as notes <file>\`, then \`columns\`.
3. Run \`scan\`, then \`review\`, then \`finish\`, then \`verify\`. Run \`clean\` the same day.

The export files are NOT encrypted. Any program on this computer could read them.`)
  },

  collect(ws, { as, file, replace, home = os.homedir() }) {
    const { to } = ws.state()
    if (![...KNOWN_SOURCES, 'after'].includes(as)) throw new Problem(`Say where the file is from: \`collect --as ${to}\`. Known names: ${KNOWN_SOURCES.join(', ')}, and after for the last check.`)
    const name = `${as}.csv`
    if (ws.has(name) && !replace) throw new Problem(`${name} is already in the work folder. To use a newer export instead, add --replace.`)
    let found
    if (file) {
      if (!fs.existsSync(file) || !fs.lstatSync(file).isFile() || !/\.csv$/i.test(file)) throw new Problem('That is not a CSV file, or it is not there.')
      if (as !== 'notes' && !looksLike(readHeader(file), as === 'after' ? to : as)) throw new Problem(`That file does not look like an export for ${name}.`)
      found = [{ file }]
    } else {
      if (as === 'notes') throw new Problem('For your own spreadsheet, say which file: `collect --as notes <file>`.')
      found = findExports(home, as === 'after' ? to : as)
      if (!found.length) throw new Problem(`No new export for ${name} in ${SAVE_FOLDERS.join(', ')}. It was not saved, is older than a day, or is somewhere else. Save it in Downloads.`)
    }
    moveFile(found[0].file, ws.file(name))
    console.log(`Moved the ${file ? 'file' : `newest export from ${found[0].folder}`} into the work folder as ${name}.`)
    const older = found.slice(1).map((f) => f.folder)
    if (older.length) console.log(`${older.length} more like it still in ${[...new Set(older)].join(', ')}. They also hold passwords: collect them if they are from another place, or delete them.`)
  },

  async scan(ws, { checkDomains, showSites, lookup, names }) {
    const { entries, state, blank, groups } = ws.load()
    if (checkDomains) {
      console.log("Looking up each site's domain (your DNS provider sees the site names)...")
      state.dead = await deadHosts(entries, lookup)
      state.checkedDomains = true
    }
    ws.save(state)
    const plan = makePlan(groups, state)
    const target = TARGETS[state.to]
    const perSource = new Map(ws.exports().map((f) => [names ? safe(f.replace(/\.csv$/i, '')) : publicSource(f.replace(/\.csv$/i, '')), 0]))
    for (const e of entries) {
      const source = names ? safe(e.source) : publicSource(e.source)
      perSource.set(source, perSource.get(source) + 1)
    }
    table([...perSource].map(([source, count]) => [`Entries in ${source}`, count]))
    console.log('\nWhat the logins are for, by well-known site names:')
    table([...Object.keys(GROUPS), NOT_SURE].map((name) => [name, groups.filter((g) => groupOf(g.host, state.marks) === name).length]))
    console.log('')
    table([
      ['Separate logins', groups.length],
      ['Exact duplicates, settled without asking', groups.reduce((n, g) => n + g.entries.length - g.candidates.length, 0)],
      ['Without a password (left alone)', blank],
      ['Different passwords for one login', groups.filter((g) => g.candidates.length > 1).length],
      ['Logins that look like the same service', [...families(groups).values()].filter((f) => f.length > 1).reduce((n, f) => n + f.length, 0)],
      ['Domain no longer exists', state.checkedDomains ? groups.filter((g) => state.dead.includes(g.host)).length : 'not checked (use --check-domains)'],
      [`To import into ${target.name}`, plan.import.length],
      ['To add by hand', plan.hand.length],
      [`Extra copies in ${target.name} to delete`, plan.delete.length],
      ['Copies with extra notes or codes', plan.check.length],
      ['Must be decided in `review`', plan.undecided.length],
    ])
    if (showSites) {
      const { sites, hidden } = unsureSites(groups, state.marks)
      console.log(`\nSites in "${NOT_SURE}" (${sites.length}), without usernames:`)
      for (const site of sites) console.log(`  ${site}`)
      console.log(`Logins left out, because they have no normal web address or the name could show who you are: ${hidden}`)
    }
  },

  // Site names come from `scan --show-sites` or from the user. Answers with counts only.
  mark(ws, { as, sites }) {
    const { state, groups } = ws.load()
    if (!Object.hasOwn(MARKS, as ?? '') || !sites.length) throw new Problem(`Say what the sites are: \`mark --as money <site> <site>\`. Kinds: ${Object.keys(MARKS).join(', ')}.`)
    const hosts = new Set(groups.map((g) => g.host))
    const known = [...new Set(sites.map((s) => s.toLowerCase().replace(/^www\./, '')))].filter((s) => hosts.has(s))
    state.marks = { ...state.marks, ...Object.fromEntries(known.map((s) => [s, MARKS[as]])) }
    ws.save(state)
    console.log(`Marked ${known.length} sites as ${MARKS[as].toLowerCase()}. ${sites.length - known.length} names did not match a login.`)
  },

  async columns(ws, { ask }) {
    const state = ws.state()
    const files = ws.exports().filter((f) => !complete(detectColumns(readRows(ws.file(f))[0] ?? [])))
    if (!files.length) return console.log('The columns of every file are known. Next: `scan`.')
    for (const file of files) {
      const rows = readRows(ws.file(file))
      const width = rows[0]?.length ?? 0
      if (width < 3) throw new Problem(`${file} needs separate columns for the site, the username and the password.`)
      console.log(`\n${safe(file)}: ${rows.length} rows, ${width} columns.`)
      const header = /^y/i.test((await ask('  Is the first row column titles, not a login? y/n > ')).trim())
      // Without titles the first row is a login, so show its length and not its text.
      rows[0].forEach((v, i) => console.log(`  ${i + 1}: ${header ? safe(v) || '(no title)' : `${v.length} characters in the first row`}`))
      const index = {}
      for (const [key, question] of [['url', 'site'], ['username', 'username'], ['password', 'password'], ['notes', 'notes, or 0 for none']]) {
        for (;;) {
          const n = Number((await ask(`  Which column is the ${question}? > `)).trim() || NaN)
          if (key === 'notes' && n === 0) break
          if (Number.isInteger(n) && n >= 1 && n <= width && !Object.values(index).includes(n - 1)) {
            index[key] = n - 1
            break
          }
          console.log(`  Type a column number from 1 to ${width} that is not used yet.`)
        }
      }
      state.columns = { ...state.columns, [file]: { header, index } }
      ws.save(state)
    }
    console.log('\nSaved. Next: `scan`.')
  },

  async review(ws, { ask, all = false, clipboard = new Clipboard(), browse = open }) {
    const { state, groups } = ws.load()
    const target = TARGETS[state.to]
    const must = new Set(makePlan(groups, state).undecided.map((g) => g.key))
    const related = families(groups)
    const open = groups.filter((g) => must.has(g.key) || (all && !state.decisions[g.key]))
    // Similar logins come one after the other, at the place of the most important one.
    const place = new Map([...families(open)].map(([brand, list]) => [brand, Math.min(...list.map((g) => rank(g.host, state.marks)))]))
    const todo = open
      .map((g) => ({ g, brand: brandOf(g.entries[0]) }))
      .sort((a, b) => place.get(a.brand) - place.get(b.brand) || (a.brand < b.brand ? -1 : a.brand > b.brand ? 1 : 0))
      .map(({ g }) => g)
    let decided = 0
    const summary = () => {
      clipboard.clear()
      const left = makePlan(groups, state).undecided.length
      console.log(`\nSafe to share: ${decided} decided now, ${left} still must be decided.`)
      console.log(left ? 'Run `review` again to go on. The unencrypted exports stay on this computer until `clean`.' : 'Next: `finish`.')
    }
    console.log(`${todo.length} to look at, in rounds of ${ROUND}, most important first. Every answer is saved.`)
    console.log("Nobody remembers every login. If you don't recognize one, say so: it is kept.")
    console.log("Sign in only on the real site, and stop after a failed try or two so you don't get locked out.")
    if (!clipboard.available) console.log('Copy the passwords to try from the manager named next to each one.')
    for (const [n, g] of todo.entries()) {
      if (n && n % ROUND === 0) {
        console.log(`\nRound done. ${todo.length - n} left.`)
        if ((await ask('  Enter=next round  q=stop here > ')).trim().toLowerCase() === 'q') return summary()
      }
      const conflict = g.candidates.length > 1
      const decide = (decision) => {
        state.decisions[g.key] = decision
        ws.save(state)
        decided++
      }
      const keep = async (candidate, flag) => {
        decide({ use: candidate[0].ref, ...(flag && { flag }) })
        if (candidate[0].source !== state.to && g.entries.some((e) => e.source === state.to)) {
          if (clipboard.available) clipboard.copy(candidate[0].password)
          console.log(`  ${clipboard.available ? 'Copied. ' : ''}Update this one in ${target.name} now: the import can't replace it.`)
          // The end of the review clears the clipboard, so wait until it is pasted.
          await ask('  Press Enter when that is done > ')
        }
      }
      console.log(`\n[${n + 1}/${todo.length}] ${g.entries[0].label}   (${groupOf(g.host, state.marks).toLowerCase()})`)
      const others = related.get(brandOf(g.entries[0])).filter((o) => o !== g)
      if (others.length) {
        const shown = others.slice(0, 4).map((o) => o.entries[0].label.replace('  ', ' ')).join('; ')
        console.log(`  Similar, maybe the same account: ${shown}${others.length > 4 ? `; and ${others.length - 4} more` : ''}`)
      }
      if (state.dead.includes(g.host)) console.log("  This site's domain no longer exists.")
      g.candidates.forEach((c, i) => {
        const used = c.map((e) => e.used).sort().at(-1)
        console.log(`  password ${i + 1}: saved in ${[...new Set(c.map((e) => safe(e.source)))].join(', ')}${used ? `, last used ${used}` : ''}`)
      })
      const choices = [
        conflict ? 'k1, k2=use it, and keep that password' : 'k=I use this',
        "n=I don't use this",
        "x=I don't recognize it",
        'l=decide later',
        ...(conflict ? ['r=no password works'] : []),
        'o=open the site',
        ...(clipboard.available ? ['c1=copy password 1'] : []),
        'q=stop',
      ]
      console.log(`  ${choices.join('   ')}`)
      for (;;) {
        const answer = (await ask('  > ')).trim().toLowerCase()
        const [, action, number] = /^([ck])(\d+)$/.exec(answer === 'k' && !conflict ? 'k1' : answer) ?? []
        const candidate = g.candidates[number - 1]
        if (answer === 'q') return summary()
        if (answer === 'l') break
        if (answer === 'o') {
          const url = g.entries.map(siteUrl).find(Boolean)
          if (url) browse(url)
          else console.log('  No web page saved for this one.')
        } else if (action === 'c' && candidate && clipboard.available) {
          clipboard.copy(candidate[0].password)
          console.log(`  Copied. The clipboard clears in ${CLEAR_AFTER} seconds.`)
        } else if (action === 'k' && candidate) {
          await keep(candidate)
          break
        } else if (answer === 'r' && conflict) {
          decide('reset')
          break
        } else if (answer === 'x') {
          if (!conflict) {
            await keep(g.candidates[0], 'unsure')
            console.log("  Kept. Try searching your email for the site's name.")
            break
          }
          console.log("  Nothing is deleted. Open the site or search your email for its name. Then choose, or type l for later.")
        } else if (answer === 'n') {
          console.log('  Deleting a saved password does not close the account or delete your data there.')
          const gone = (await ask('  Is the account already closed, or the site gone? Type yes to drop the login, or Enter to keep it > ')).trim().toLowerCase()
          if (gone === 'yes') {
            decide('drop')
            break
          }
          if (!conflict) {
            await keep(g.candidates[0], 'close')
            console.log('  Kept, and added to your list of accounts to close.')
            break
          }
          console.log('  Kept. You need the right password to close it, so choose one, or type l for later.')
        } else console.log("  Didn't understand that.")
      }
    }
    summary()
  },

  finish(ws, { names } = {}) {
    const { state, groups } = ws.load()
    const target = TARGETS[state.to]
    const plan = makePlan(groups, state)
    writePrivate(ws.file(IMPORT), formatCsv([target.header, ...plan.import.map(target.row)]))
    writePrivate(ws.file(TODO), todoText(plan, target))
    const steps = ['update', 'reset', 'check', 'codes', 'hand', 'close', 'unsure', 'delete'].reduce((n, k) => n + plan[k].length, 0)
    console.log(`${plan.import.length} logins to import: ${names ? ws.file(IMPORT) : IMPORT}
${steps} steps by hand: ${names ? ws.file(TODO) : TODO}

1. ${target.importSteps} Choose ${IMPORT}.
2. Work through ${TODO}, but delete nothing until \`verify\` passes.`)
    if (plan.undecided.length) {
      console.log(`\nSTOP: ${plan.undecided.length} logins are still undecided and are not in either file.
Don't delete anything yet. Run \`review\`, then \`finish\` again.`)
    } else {
      console.log(`3. Export from ${target.name} again, and run \`collect --as after\`.
4. Run \`verify\`.`)
    }
  },

  verify(ws, { names } = {}) {
    const { state, groups } = ws.load()
    const target = TARGETS[state.to]
    if (!ws.has(AFTER)) {
      throw new Problem(`Export from ${target.name} again, and save the file as ${ws.file(AFTER)}`, `Missing ${AFTER}: a new export from ${target.name}.`)
    }
    fs.chmodSync(ws.file(AFTER), 0o600)
    const now = readCsv(ws.file(AFTER), 'after').filter((e) => e.password)
    const lost = expected(groups, state).filter((e) => !arrived(e, now, target))
    const { undecided } = makePlan(groups, state)
    if (names) {
      for (const e of lost) console.log(`  MISSING:    ${e.label}  (from ${safe(e.source)})`)
      for (const g of undecided) console.log(`  UNDECIDED:  ${g.entries[0].label}`)
    }
    console.log(`Missing: ${lost.length}. Undecided: ${undecided.length}.`)
    if (lost.length || undecided.length) {
      console.log(`NOT PASSED. Don't delete anything yet.
An entry you changed or removed on purpose since the first export also counts as missing.
One you added by hand counts as found when its site or title has the name from the list.`)
      if (!names) console.log('Run `verify` in your own terminal to see which ones.')
      return 1
    }
    console.log(`PASSED. ${target.name} has every password you decided to keep.
Before you clear the other places, check each one for passkeys: clearing can delete those too,
and they are not in these files. Then run \`clean\`.`)
  },

  async clean(ws, { ask, yes, names }) {
    const found = fs.existsSync(ws.folder)
      ? [...ws.exports(), ...[AFTER, IMPORT, TODO, STATE, WINDOW].filter((f) => ws.has(f))].map((f) => ws.file(f))
      : []
    if (!found.length) return console.log('Nothing to delete.')
    if (names) console.log(`These files will be deleted for good:\n${found.map((f) => `  ${safe(f)}`).join('\n')}`)
    if (!yes && (await ask('Import finished and checked? Type delete > ')).trim().toLowerCase() !== 'delete') return console.log('Nothing deleted.')
    found.forEach((f) => fs.rmSync(f))
    console.log(`Deleted ${found.length} files. Also check Downloads and the trash for other copies of the exports.`)
    if (fs.readdirSync(ws.folder).every((f) => f === '.DS_Store')) fs.rmSync(ws.folder, { recursive: true })
    else console.log(names ? `Other files are still in ${ws.folder}.` : 'Other files are still in the work folder.')
  },
}

const USAGE = `Usage: node password-tidy.mjs <command>

  start --to apple|google   make the work folder and show the export steps
  columns *                 say which column is which in your own spreadsheet
  collect --as <source> [--replace] [file]
                            move a new export from Downloads, Desktop or Documents
                            into the work folder. Sources: apple, google, firefox, ... or after
  scan [--check-domains]    show what is there: groups, duplicates, conflicts, dead sites
  scan --show-sites         also list the sites it can't place, by name only
  mark --as <kind> <site>...
                            say what sites are, so that banks come first. Kinds: money, email, ...
  review [--all] *          go through conflicts and dead sites, or every login
  finish                    write the import file and a to-do list
  verify                    check that every password you kept arrived
  clean [--yes]             delete the exports and everything this tool wrote

  * shows sites and usernames, so it runs only in your own terminal.
    On a Mac, --window opens a Terminal window for it`

const flag = { type: 'boolean' }
const FLAGS = {
  start: { to: { type: 'string' } },
  collect: { as: { type: 'string' }, replace: flag },
  mark: { as: { type: 'string' } },
  scan: { 'check-domains': flag, 'show-sites': flag },
  columns: { window: flag },
  review: { all: flag, window: flag },
  clean: { yes: flag },
}

function readArgs(name, args) {
  try {
    const { values, positionals } = parseArgs({ args, options: FLAGS[name] ?? {}, allowPositionals: ['collect', 'mark'].includes(name) })
    return name !== 'mark' && positionals.length > 1 ? null : { ...values, file: positionals[0], sites: positionals }
  } catch {
    return null
  }
}

async function main([name, ...args]) {
  const options = Object.hasOwn(commands, name ?? '') ? readArgs(name, args) : null
  if (!options) {
    console.log(USAGE)
    return name ? 2 : 0
  }
  const terminal = Boolean(process.stdin.isTTY && process.stdout.isTTY)
  const windowed = options.window && process.platform === 'darwin'
  if (!terminal && ((['review', 'columns'].includes(name) && !windowed) || (name === 'clean' && !options.yes))) {
    console.error(name === 'clean' ? 'Outside a terminal, `clean` needs --yes, after the user agreed.' : `\`${name}\` runs only in the user's own terminal. On a Mac, --window opens one.`)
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
    const ws = new Workspace(WORK)
    if (windowed) {
      ws.state()
      writePrivate(ws.file(WINDOW), windowScript(options.all ? `${name} --all` : name))
      fs.chmodSync(ws.file(WINDOW), 0o700)
      open(ws.file(WINDOW))
      console.log('Opened a Terminal window for the user. Its contents are not shown here.')
      return 0
    }
    return (await commands[name](ws, {
      ...options, ask, names: terminal, checkDomains: options['check-domains'], showSites: options['show-sites'],
    })) ?? 0
  } catch (err) {
    if (terminal && !(err instanceof Problem)) throw err
    // Other errors can quote file contents or names.
    if (err instanceof Problem) console.error(terminal ? err.message : err.code)
    else console.error('Something went wrong. Run the same command in your own terminal to see the details.')
    return 1
  } finally {
    rl?.removeAllListeners('close')
    rl?.close()
  }
}

if (process.argv[1] && fs.realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exit(await main(process.argv.slice(2)))
}
