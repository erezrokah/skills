#!/usr/bin/env node
// Compares password manager exports on this computer. Built-in Node modules only.
// Never prints a password. The only network use is `scan --check-domains`, which looks up
// site names in DNS, and the sites the user opens. `page` listens on this computer only.
//
// Outside a terminal the output has counts and fixed messages only, so that an AI
// assistant can run it: no site names, usernames, file contents or raw errors. With
// `--show-sites`, which the user has to agree to, it adds site and app names, and the first
// letter of a username where one site has several logins.
import { spawn, spawnSync } from 'node:child_process'
import { createHash, randomBytes } from 'node:crypto'
import { lookup as dnsLookup } from 'node:dns/promises'
import fs from 'node:fs'
import { createServer } from 'node:http'
import { isIP } from 'node:net'
import os from 'node:os'
import path from 'node:path'
import { createInterface } from 'node:readline/promises'
import { fileURLToPath } from 'node:url'
import { parseArgs } from 'node:util'

// Spotlight skips folders whose name ends in .noindex.
const WORK = path.join(os.homedir(), 'password-tidy.noindex')
const CLEAR_AFTER = 90
const ROUND = 4
const IDLE = 30 * 60 * 1000
const AFTER = 'after.csv'
const IMPORT = 'import.csv'
const STATE = 'decisions.json'
// Written by earlier versions. `clean` still deletes them.
const OLD_FILES = ['todo.txt', 'open-in-terminal.command']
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
    equateplus.com computershare.com computershare.co.uk shareworks.com solium.com netbenefits.com stockplanconnect.com globalshares.com
    carta.com ledgy.com
`.trim().split(/\s+/)

// Names that are the same in many countries (etoro.es, hsbc.fr), and rare enough not to be anything else.
const MONEY_BRANDS = new Set(`paypal revolut klarna payoneer skrill coinbase binance kraken bitstamp etoro interactivebrokers ibkr degiro saxobank
    plus500 trading212 traderepublic swissquote americanexpress mastercard citibank hsbc barclays santander bnpparibas unicredit
    raiffeisen computershare equateplus mercadopago`.trim().split(/\s+/))

const SHARED = ['github.io', 'gitlab.io', 'web.app', 'firebaseapp.com', 'vercel.app', 'netlify.app', 'herokuapp.com', 'pages.dev', 'workers.dev', 'azurewebsites.net', 'cloudfront.net', 'amazonaws.com', 'myshopify.com', 'wordpress.com', 'blogspot.com', 'wixsite.com', 'atlassian.net', 'sharepoint.com', 'zendesk.com', 'freshdesk.com', 'okta.com', 'auth0.com', 'onelogin.com', 'my.salesforce.com']
const SECOND_LEVEL = new Set(['co', 'com', 'org', 'net', 'gov', 'gob', 'gouv', 'govt', 'gv', 'go', 'ac', 'edu', 'sch', 'k12', 'muni', 'or', 'ne', 'mil', 'nhs', 'ltd', 'plc', 'me'])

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
  if (host.includes('.') && !isIP(host) && MONEY_BRANDS.has(brandOfHost(host))) return 'Money'
  if (/(^|[.-])(web)?mail[.-]/.test(host)) return 'Email'
  if (/bank|banco|banque|banca|sparkasse|creditunion|brokerage/.test(host)) return 'Money'
  if (/(^|\.)amazon\./.test(host)) return 'Shopping and travel'
  return NOT_SURE
}
const rank = (host, marks) => [...Object.keys(GROUPS), NOT_SURE].indexOf(groupOf(host, marks))

// "app.shop.example", "shop.co.uk" and the Android app "com.shop.android" all give "shop".
// Only for showing similar logins together: it is a guess, so nothing is merged by it.
export function brandOf(entry) {
  if (isIP(entry.host) || !entry.host.includes('.')) return entry.host
  return entry.isWeb ? brandOfHost(entry.host) : entry.host.split('.')[1]
}
function brandOfHost(host) {
  // On these, the part before the shared name belongs to different owners.
  const shared = SHARED.find((s) => host.endsWith(`.${s}`))
  if (shared) return host.slice(0, -shared.length - 1).split('.').at(-1)
  const labels = host.split('.')
  const country = labels.length > 2 && labels.at(-1).length === 2 && SECOND_LEVEL.has(labels.at(-2))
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

const EXTENSIONS = {
  nngceckbapebfimnlniiiahkandclblb: 'Bitwarden',
  aeblfdkhhhdcdjpifhhbdiojplfjncoa: '1Password',
  hdokiejnpimakedhajhdlcegeplioahd: 'LastPass',
  nkbihfbeogaeaoehlefnkodbefgpgknn: 'MetaMask',
  bfnaelmomeimhlpmgjnjophhpkkoljpa: 'Phantom',
}
const isExtension = (e) => scheme(e.url) === 'chrome-extension' && /^[a-p]{32}$/.test(e.host)

export function makeEntry(fields) {
  const e = { title: '', url: '', username: '', password: '', notes: '', otp: '', used: '', ...fields }
  const host = (parseUrl(e.url)?.hostname ?? '').replace(/^\[|\]$/g, '').replace(/\.$/, '').toLowerCase()
  e.host = host ? host.replace(/^www\./, '') : e.title.trim().toLowerCase()
  e.isWeb = ['http', 'https', ''].includes(scheme(e.url))
  const name = e.username.trim()
  e.user = name.includes('@') ? name.toLowerCase() : name
  // An extension is saved under 32 letters that nobody recognizes.
  e.site = isExtension(e) ? `${EXTENSIONS[e.host] ?? `Browser extension ${e.host.slice(0, 4)}...`}${EXTENSIONS[e.host] ? ' (browser extension)' : ''}` : safe(e.host)
  e.label = `${e.site || '(no site)'}  ${safe(e.username) || '(no username)'}`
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
      `Can't tell the columns of a file (${publicSource(source)}). If it is the user's own list, use \`columns\`.`,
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
    .map((g, i) => {
      const byPassword = new Map()
      const targetFirst = [...g.entries.filter((e) => e.source === to), ...g.entries.filter((e) => e.source !== to)]
      for (const e of targetFirst) byPassword.set(e.password, [...(byPassword.get(e.password) ?? []), e])
      return { ...g, number: i + 1, candidates: [...byPassword.values()] }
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
  const plan = { import: [], delete: [], differs: [], update: [], reset: [], check: [], undecided: [], hand: [], codes: [], close: [], unsure: [] }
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
      // It can be another account: Apple Passwords can keep several websites in one entry.
      if (e.source === state.to && e.password !== keep.password) plan.differs.push(e)
      else if (losesData(e, keep)) plan.check.push(e)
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

// What is left to do by hand. Nothing is deleted before `verify` passed.
const KEEP = 'Do not delete an entry that lists more than one website ("and 2 more"), is in a shared group, or shows a passkey: deleting it can remove a login that you or your family use.'
const STEPS = {
  update: (to) => `In ${to}, change the saved password to the one that works.`,
  reset: () => 'No saved password works. Use "Forgot password" on the site, and save the new one.',
  hand: (to) => `Add this login to ${to} by hand. The import cannot do it. Keep this name in the title.`,
  codes: (to) => `Set up the verification code again. ${to} does not import it.`,
  check: (to, g) => `This login is saved more than once (${[...new Set(g.entries.map((e) => publicSource(e.source)))].join(', ')}), and one copy has a note or a verification code that another one does not have. Open the copies and compare the notes and the code. Add what is missing to the one in ${to}. Do not delete anything yet.`,
  close: () => `Close this account on the site if you no longer use it. Then you can delete the login. ${KEEP}`,
  unsure: () => "Find out what this is: search your email for the site's name. The login is kept.",
  differs: (to) => `${to} has another entry for this site with the same username and a different password. It can be a different account. Open it and look at its websites. ${KEEP}`,
  delete: (to, g, dropped) => dropped ? `You chose not to keep this login. Before you delete it in ${to}, open it and look at its websites. ${KEEP}` : `Optional: ${to} has an extra copy. It does no harm, so you can leave it. If you want to delete it, open it and look at its websites first. ${KEEP}`,
}
const AFTER_VERIFY = ['close', 'unsure', 'differs', 'delete']

export function stepsOf(groups, state) {
  const plan = makePlan(groups, state)
  const groupOfEntry = new Map(groups.flatMap((g) => g.entries.map((e) => [e.ref, g])))
  return Object.keys(STEPS).flatMap((kind) => {
    const found = new Map()
    for (const item of plan[kind]) {
      const g = kind === 'reset' ? item : groupOfEntry.get(item.ref)
      found.set(g, (found.get(g) ?? 0) + 1)
    }
    return [...found].map(([g, copies]) => ({
      id: `${kind}-${g.number}`, kind, g, copies, text: STEPS[kind](TARGETS[state.to].name, g, state.decisions[g.key] === 'drop'), waits: AFTER_VERIFY.includes(kind) && !state.verified,
    }))
  })
}
const openSteps = (groups, state) => stepsOf(groups, state).filter((s) => !state.done?.includes(s.id))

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

  load(quiet) {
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
      if (!quiet && Object.keys(saved.decisions).length) console.log('The export files changed, so earlier decisions were dropped.')
      // Decisions point at row numbers, so they only hold for these exact files.
      state = { to: saved.to, columns: saved.columns, marks: saved.marks, exports: exportsId, decisions: {}, dead: [] }
    }
    return { entries, state, blank: rows.length - entries.length, groups: groupEntries(entries, state.to) }
  }

  // Numbers point at logins in these exact files, so refuse them once a file changed.
  current() {
    const saved = this.state()
    const loaded = this.load(true)
    if (loaded.state.exports !== saved.exports) throw new Problem('The export files are new or changed. Run `scan` first.')
    return loaded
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
  delay(Number(argv[2]));
  const pb = argv[1] ? $.NSPasteboard.pasteboardWithName(argv[1]) : $.NSPasteboard.generalPasteboard;
  if (String(pb.changeCount) === argv[0]) pb.clearContents;
}`

// macOS only: copies stay on this Mac, are marked as secret for clipboard managers,
// and are cleared only if nothing else was copied since. Elsewhere the clipboard can
// be kept in a history or synced, so the user copies from the password manager.
export const canCopy = process.platform === 'darwin'
export function copySecret(text, { board = '', seconds = CLEAR_AFTER } = {}) {
  if (!canCopy) throw new Problem('Copying works only on a Mac. Copy it from the password manager.')
  const script = ['-l', 'JavaScript', '-e']
  const done = spawnSync('/usr/bin/osascript', [...script, COPY_JS, board], { input: text, encoding: 'utf8' })
  if (done.status !== 0) throw new Problem("Couldn't copy to the clipboard.")
  // Clears it after this program has ended. It gets the clipboard's number, not the password.
  spawn('/usr/bin/osascript', [...script, CLEAR_JS, done.stdout.trim(), board, String(seconds)], { detached: true, stdio: 'ignore' }).unref()
}

// Only addresses that start with http(s), and Android apps: in a personal list anything can be
// in the wrong column. A site name can also hold the user's own name (bob.example.com, or the
// domain of their email address), so those are left out.
const ownNames = (groups) => [...new Set(groups.flatMap((g) => g.user.toLowerCase().split('@')))].filter(Boolean)
function siteName(g, own) {
  const shown = (e) =>
    ((/^https?$/.test(scheme(e.url)) && checkable(e)) || (scheme(e.url) === 'android' && e.host.includes('.'))) &&
    /^[a-z0-9._-]+$/.test(e.host) && !own.some((name) => `.${e.host}.`.includes(`.${name}.`))
  if (g.entries.some(isExtension)) return g.entries[0].site
  return g.entries.some(shown) ? g.host : null
}

export function unsureSites(groups, marks) {
  const own = ownNames(groups)
  const names = groups.filter((g) => groupOf(g.host, marks) === NOT_SURE).map((g) => siteName(g, own))
  return { sites: [...new Set(names.filter(Boolean))].sort(), hidden: names.filter((n) => !n).length }
}

// What an assistant may see of one login after the user agreed. Null when it can't be shown,
// or can't be told apart from another login on the same site.
export function describer(groups, state) {
  const own = ownNames(groups)
  const related = families(groups)
  const hint = (g) => (g.user ? `${safe(g.user).slice(0, 1)}...${g.user.includes('@') ? ' (email address)' : ''}` : 'no username saved')
  return (g) => {
    const site = siteName(g, own)
    const twins = groups.filter((o) => o !== g && o.host === g.host)
    if (!site || twins.some((o) => hint(o) === hint(g))) return null
    const similar = [...new Set(related.get(brandOf(g.entries[0])).filter((o) => o.host !== g.host).map((o) => siteName(o, own)).filter(Boolean))]
    return {
      number: g.number,
      site,
      ...(twins.length && { username: hint(g) }),
      kind: groupOf(g.host, state.marks),
      ...(state.dead.includes(g.host) && { siteDoesNotOpen: true }),
      ...(similar.length && { similarSites: similar.slice(0, 4) }),
      passwords: g.candidates.map((c, i) => ({ password: i + 1, savedIn: [...new Set(c.map((e) => publicSource(e.source)))], ...lastUse(c) })),
    }
  }
}
const lastUse = (candidate) => {
  const used = candidate.map((e) => e.used).sort().at(-1)
  return used ? { lastUsed: used } : {}
}

// Most important first. Similar logins come one after the other, at the place of the most
// important one.
export function toReview(groups, state, all) {
  const must = new Set(makePlan(groups, state).undecided.map((g) => g.key))
  const list = groups.filter((g) => must.has(g.key) || (all && !state.decisions[g.key]))
  const place = new Map([...families(list)].map(([brand, logins]) => [brand, Math.min(...logins.map((g) => rank(g.host, state.marks)))]))
  return list
    .map((g) => ({ g, brand: brandOf(g.entries[0]) }))
    .sort((a, b) => place.get(a.brand) - place.get(b.brand) || (a.brand < b.brand ? -1 : a.brand > b.brand ? 1 : 0))
    .map(({ g }) => g)
}

const byNumber = (groups, number) => {
  const g = groups.find((g) => String(g.number) === String(number))
  if (!g) throw new Problem('There is no login with that number.')
  return g
}
const pick = (g, password) => {
  if (!password && g.candidates.length > 1) throw new Problem('This login has more than one password. Add its number.')
  const candidate = g.candidates[Number(password ?? 1) - 1]
  if (!candidate) throw new Problem('There is no password with that number.')
  return candidate
}

const ANSWERS = ['use', 'close', 'unsure', 'reset', 'drop', 'later', 'undo']
// One answer for one login, or for several: "12,15,18". All of them are checked first.
export function answer(ws, { number, answer: said, password, yes }) {
  const { state, groups } = ws.current()
  if (!ANSWERS.includes(said)) throw new Problem(`Answers: ${ANSWERS.join(', ')}.`)
  if (said === 'drop' && !yes) throw new Problem('`drop` is the only answer that loses a login. Ask the user again, then add --yes.')
  const chosen = [...new Set(String(number).split(','))].map((n) => byNumber(groups, n))
  if (said === 'reset' && chosen.some((g) => g.candidates.length < 2)) throw new Problem('`reset` is for a login with several passwords, when none works.')
  const decisions = chosen.map((g) => {
    if (['use', 'close', 'unsure'].includes(said)) return { use: pick(g, password)[0].ref, ...(said !== 'use' && { flag: said }) }
    return ['reset', 'drop'].includes(said) ? said : undefined
  })
  return decideAll(ws, state, groups, chosen, decisions, said === 'later')
}

function decideAll(ws, state, groups, chosen, decisions, later) {
  const keys = new Set(chosen.map((g) => g.key))
  const numbers = new Set(chosen.map((g) => String(g.number)))
  state.later = (state.later ?? []).filter((key) => !keys.has(key))
  if (later) state.later.push(...keys)
  chosen.forEach((g, i) => {
    delete state.decisions[g.key]
    if (decisions[i]) state.decisions[g.key] = decisions[i]
  })
  // A new decision changes what has to be checked and done.
  state.verified = false
  state.done = (state.done ?? []).filter((id) => !numbers.has(id.split('-')[1]))
  ws.save(state)
  const plan = makePlan(groups, state)
  return { count: chosen.length, left: plan.undecided.length, update: plan.update.some((e) => chosen.some((g) => g.entries.includes(e))) }
}

// The open conflicts that one place can settle: it has exactly one of the passwords. Sites
// that do not open are left out, because they need another question.
const settledBy = (groups, state, source) =>
  makePlan(groups, state).undecided.filter((g) => !state.dead.includes(g.host) && g.candidates.filter((c) => c.some((e) => e.source === source)).length === 1)

export function trust(ws, source) {
  const { state, groups } = ws.current()
  if (!groups.some((g) => g.entries.some((e) => e.source === source))) throw new Problem('No logins come from that place. Use a name from `scan`, such as apple or google.')
  const chosen = settledBy(groups, state, source)
  const decisions = chosen.map((g) => ({ use: g.candidates.find((c) => c.some((e) => e.source === source))[0].ref }))
  return decideAll(ws, state, groups, chosen, decisions)
}

function markDone(ws, ids) {
  const { state, groups } = ws.current()
  const known = stepsOf(groups, state)
  if (!ids.length || !ids.every((id) => known.some((s) => s.id === id && !s.waits))) throw new Problem('That is not an open step.')
  state.done = [...new Set([...(state.done ?? []), ...ids])]
  ws.save(state)
  return openSteps(groups, state).length
}

function openSite(ws, number, browse) {
  const url = byNumber(ws.current().groups, number).entries.map(siteUrl).find(Boolean)
  if (!url) throw new Problem('No web page is saved for this login.')
  const how = browse(url)
  if (!how) throw new Problem("Couldn't open the browser.")
  return how === 'private'
    ? 'Opened the site in a new private window. All open private windows share one sign-in: if you are already signed in there, or want to try another password, sign out or close all of them first.'
    : 'Opened the site in a normal window: no browser with a private window was found. You may have to sign out there first.'
}

function lostLogins(ws, groups, state) {
  const now = readCsv(ws.file(AFTER), 'after').filter((e) => e.password)
  return expected(groups, state).filter((e) => !arrived(e, now, TARGETS[state.to]))
}

const checkLimit = (limit) => {
  if (!/^[1-9]\d?$/.test(limit)) throw new Problem('Use --limit with a number from 1 to 99.')
}
const needsYes = (showSites) => {
  if (!showSites) throw new Problem('This shows site names. Ask the user first, then add --show-sites. If they say no, use `page`.')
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
  return spawnSync(command, [...args, target], { stdio: 'ignore' }).status === 0
}

// Safari and Arc have no way to open a private window from outside, so they are not here.
// Without --new-window, Chromium adds a tab to a private window that is already open.
const PRIVATE = [
  ['Google Chrome', '--incognito', '--new-window'], ['Brave Browser', '--incognito', '--new-window'], ['Microsoft Edge', '--inprivate', '--new-window'], ['Firefox', '-private-window'],
  ['Vivaldi', '--incognito', '--new-window'], ['Opera', '--private'], ['Chromium', '--incognito', '--new-window'],
]
const DEFAULT_JS = "ObjC.import('AppKit'); $.NSWorkspace.sharedWorkspace.URLForApplicationToOpenURL($.NSURL.URLWithString('https://example.com')).path.js"

// The user's own browser if it can do it, otherwise another installed one.
export function privateCommand(url, { platform = process.platform, usual = '', installed = [] } = {}) {
  if (platform === 'win32') return ['cmd', '/c', 'start', '', 'msedge', '--inprivate', '--new-window', url]
  if (platform !== 'darwin') return null
  const found = PRIVATE.find(([name]) => usual.endsWith(`/${name}.app`)) ?? PRIVATE.find(([name]) => installed.includes(name))
  return found ? ['/usr/bin/open', '-na', found[0], '--args', ...found.slice(1), url] : null
}

// A private window starts signed out, so a saved password can be tried without signing out first.
function openPrivate(url) {
  let options
  if (process.platform === 'darwin') {
    const usual = spawnSync('/usr/bin/osascript', ['-l', 'JavaScript', '-e', DEFAULT_JS], { encoding: 'utf8' }).stdout?.trim()
    const folders = ['/Applications', path.join(os.homedir(), 'Applications')]
    options = { usual, installed: PRIVATE.map(([name]) => name).filter((name) => folders.some((f) => fs.existsSync(path.join(f, `${name}.app`)))) }
  }
  const [command, ...args] = privateCommand(url, options) ?? []
  if (command && spawnSync(command, args, { stdio: 'ignore' }).status === 0) return 'private'
  return open(url) ? 'normal' : false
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

const escape = (text) => safe(String(text)).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`)
const STYLE = `body{font:17px/1.5 system-ui,sans-serif;max-width:46rem;margin:2rem auto;padding:0 1rem;color:#1d2939;background:#f7f8fa}
h1{font-size:1.6rem}h2{font-size:1.2rem;margin:0;overflow-wrap:anywhere}section{background:#fff;border:1px solid #d0d5dd;border-radius:12px;padding:1rem 1.2rem;margin:1rem 0}
p{margin:.4rem 0}.soft{color:#55606f}.row{display:flex;flex-wrap:wrap;gap:.5rem;align-items:center;margin:.6rem 0}form{margin:0}
button{font:inherit;padding:.45rem .9rem;border-radius:8px;border:1px solid #98a2b3;background:#fff;color:inherit;cursor:pointer}
button.main{background:#1f5fd6;border-color:#1f5fd6;color:#fff}button:focus-visible,summary:focus-visible{outline:3px solid #f79009;outline-offset:2px}
.note{background:#fff6e5;border-color:#f0c36d}summary{cursor:pointer}`

export function pageHtml(ws, { all, message = '', nonce = '' } = {}) {
  const { state, groups } = ws.current()
  const target = TARGETS[state.to]
  const later = new Set(state.later)
  const list = toReview(groups, state, all)
  const now = [...list.filter((g) => !later.has(g.key)), ...list.filter((g) => later.has(g.key))]
  const related = families(groups)
  const form = (label, fields, { main, extra = '' } = {}) =>
    `<form method="post" action="do${all ? '?all=1' : ''}">${Object.entries(fields).map(([k, v]) => `<input type="hidden" name="${k}" value="${escape(v)}">`).join('')}${extra}<button${main ? ' class="main"' : ''}>${escape(label)}</button></form>`
  const removal = (g, title) =>
    `<details><summary>${title}</summary>${form('Remove this login', { action: 'decide', number: g.number, answer: 'drop' }, { extra: '<p><label><input type="checkbox" name="yes" value="1" required> I am sure. This login will not be kept.</label></p>' })}</details>`
  const card = (g) => {
    const conflict = g.candidates.length > 1
    const decide = (label, said, password, options) => form(label, { action: 'decide', number: g.number, answer: said, ...(password && { password }) }, options)
    const others = related.get(brandOf(g.entries[0])).filter((o) => o.host !== g.host).slice(0, 4)
    return `<section><h2>${escape(g.entries[0].site || '(no site)')}</h2><p>${escape(g.entries[0].username || '(no username)')} <span class="soft">- ${escape(groupOf(g.host, state.marks))}</span></p>
${state.dead.includes(g.host) ? "<p>This site does not open: its address was not found.</p>" : ''}${others.length ? `<p class="soft">Similar, maybe the same account: ${others.map((o) => escape(o.entries[0].label)).join('; ')}</p>` : ''}
${conflict ? `<p>Different passwords are saved. Open the site, copy one, and try it. Stop after a failed try or two, so you don't get locked out.</p>` : ''}
<div class="row">${g.entries.some(siteUrl) ? form('Open the site', { action: 'open', number: g.number }) : ''}</div>
${g.candidates.map((c, i) => `<div class="row"><span>Password ${i + 1}, saved in ${escape([...new Set(c.map((e) => e.source))].join(', '))}${lastUse(c).lastUsed ? `, last used ${lastUse(c).lastUsed}` : ''}</span>
${canCopy ? form('Copy', { action: 'copy', number: g.number, password: i + 1 }) : ''}${decide(conflict ? 'This one works' : 'I use this', 'use', i + 1, { main: true })}</div>`).join('')}
<div class="row">${conflict ? decide('No password works', 'reset') : decide("I don't use this", 'close', 1) + decide("I don't recognize it", 'unsure', 1)}${decide('Decide later', 'later')}</div>
${conflict ? `<details><summary>I don't use it, or don't recognize it</summary><p>Choose the password to keep for now. If it is the wrong one, the site's "Forgot password" link helps.</p>
${g.candidates.map((c, i) => `<div class="row"><span>Keep password ${i + 1}:</span>${decide("I don't use this", 'close', i + 1)}${decide("I don't recognize it", 'unsure', i + 1)}</div>`).join('')}</details>` : ''}
${removal(g, "The account is already closed, or I don't want to keep this login")}</section>`
  }
  const steps = openSteps(groups, state)
  const ready = steps.filter((s) => !s.waits)
  const lost = ws.has(AFTER) && !state.verified ? lostLogins(ws, groups, state) : []
  const body = [
    message && `<section class="note" role="status">${escape(message)}</section>`,
    ...(now.length ? [...new Set(groups.flatMap((g) => g.entries.map((e) => e.source)))] : []).map((source) => {
      const count = settledBy(groups, state, source).length
      return count > 1 && `<section><p>Is ${escape(source)} the place you always kept up to date? Then use its password for all ${count} logins where the saved passwords differ.</p>${form(`Always use ${source}`, { action: 'trust', source })}</section>`
    }),
    now.length
      ? `<p>${now.length} logins to look at, the most important first. Every answer is saved. If you don't recognize a login, say so: it is kept.</p>${now.slice(0, 5).map(card).join('')}`
      : `<section class="note"><h2>${all ? 'Every login has an answer.' : 'All needed decisions are made.'}</h2><p>If there are steps below, do them now. Then go back to Claude and say "done".</p>${all ? '' : '<p><a href="?all=1">Look at every login (optional)</a></p>'}</section>`,
    lost.length && `<section class="note"><h2>Not found in ${escape(target.name)} yet</h2><ul>${lost.map((e) => `<li>${escape(e.label)} (from ${escape(e.source)})</li>`).join('')}</ul></section>`,
    !now.length && ready.length && `<h1>Steps for you</h1>${ready.map((s) => `<section><h2>${escape(s.g.entries[0].site || '(no site)')}</h2><p>${escape(s.g.entries[0].username)}</p><p>${escape(s.text)}${s.copies > 1 ? ` (${s.copies} copies)` : ''}</p><div class="row">
${s.g.entries.some(siteUrl) ? form('Open the site', { action: 'open', number: s.g.number }) : ''}${canCopy && ['update', 'hand'].includes(s.kind) ? form('Copy the password', { action: 'copy', number: s.g.number, password: s.g.candidates.indexOf(chosenOrFirst(s.g, state)) + 1 }) : ''}${form('Done', { action: 'done', id: s.id }, { main: true })}</div>${s.waits || AFTER_VERIFY.includes(s.kind) ? '' : removal(s.g, "I don't want to keep this login")}</section>`).join('')}`,
    steps.length > ready.length && `<p class="soft">${steps.length - ready.length} more steps come after Claude has checked that every password arrived. Delete nothing yet.</p>`,
    form('Close this page', { action: 'stop' }),
  ]
  return `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Password cleanup - keep this tab</title><style nonce="${nonce}">${STYLE}</style>
<h1>Password cleanup</h1><p class="soft">This page runs only on this computer. Its contents are not sent to Claude.</p>${body.filter(Boolean).join('\n')}</html>`
}
const chosenOrFirst = (g, state) => (state.decisions[g.key]?.use ? chosenCandidate(g, state.decisions[g.key]) : g.candidates[0])

// A page for this computer only. The address that opens it works once and leads to a second
// secret address, because other programs can see the first one while the browser starts.
export async function servePage(ws, { browse, browseSite = openPrivate, idle = IDLE, copy = copySecret }) {
  const once = randomBytes(24).toString('hex')
  const base = `/${randomBytes(24).toString('hex')}/`
  let used = false
  let finish
  const finished = new Promise((resolve) => (finish = resolve))
  let timer
  const server = createServer(async (req, res) => {
    const self = `127.0.0.1:${server.address().port}`
    const nonce = randomBytes(16).toString('hex')
    const send = (status, text, headers = {}) => {
      res.writeHead(status, {
        'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'referrer-policy': 'same-origin', 'x-content-type-options': 'nosniff',
        'content-security-policy': `default-src 'none'; style-src 'nonce-${nonce}'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'`, ...headers,
      })
      res.end(text)
    }
    try {
      const url = new URL(req.url, `http://${self}`)
      // Another site can point its own name at this computer, so check the name that was used.
      if (req.headers.host !== self) return send(403, 'Not allowed.')
      if (url.pathname === `/${once}` && !used) {
        used = true
        return send(303, '', { location: base })
      }
      if (!url.pathname.startsWith(base)) return send(403, 'This page is closed. Ask Claude to open it again.')
      clearTimeout(timer)
      timer = setTimeout(finish, idle)
      const all = url.searchParams.has('all')
      let message = ''
      if (req.method === 'POST') {
        if (req.headers.origin !== `http://${self}`) return send(403, 'Not allowed.')
        let body = ''
        for await (const part of req) if ((body += part).length > 10_000) return send(413, 'Too long.')
        const f = Object.fromEntries(new URLSearchParams(body))
        try {
          if (f.action === 'stop') {
            res.on('finish', finish)
            return send(200, 'Finished. You can close this page and go back to Claude.')
          }
          if (f.action === 'decide') message = answer(ws, { ...f, password: f.password || undefined }).update ? 'Saved. A step for this login comes at the end.' : 'Saved.'
          else if (f.action === 'open') message = openSite(ws, f.number, browseSite)
          else if (f.action === 'trust') message = `Saved for ${trust(ws, f.source).count} logins.`
          else if (f.action === 'copy') {
            copy(pick(byNumber(ws.current().groups, f.number), f.password)[0].password)
            message = `Copied. It is cleared from the clipboard after ${CLEAR_AFTER} seconds.`
          } else if (f.action === 'done') markDone(ws, [f.id])
        } catch (err) {
          if (!(err instanceof Problem)) throw err
          message = err.message
        }
      }
      send(200, pageHtml(ws, { all, message, nonce }))
    } catch (err) {
      send(500, err instanceof Problem ? 'This cleanup was changed or deleted. Go back to Claude.' : 'Something went wrong. Go back to Claude.')
    }
  })
  await new Promise((resolve, reject) => server.on('error', reject).listen(0, '127.0.0.1', resolve))
  timer = setTimeout(finish, idle)
  try {
    if (browse(`http://127.0.0.1:${server.address().port}/${once}`) === false) throw new Problem("Couldn't open the browser.")
    console.log('Opened a private page in the browser. Its contents and address are not shown here.')
    await finished
  } finally {
    clearTimeout(timer)
    server.close()
    server.closeIdleConnections()
  }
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
3. Run \`scan\`, decide with \`next\` or \`page\`, then \`finish\`, \`steps\` and \`verify\`. Run \`clean\` the same day.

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
      ['Similar site names, maybe one account', [...families(groups).values()].filter((f) => new Set(f.map((g) => g.host)).size > 1).reduce((n, f) => n + f.length, 0)],
      ['Site does not open', state.checkedDomains ? groups.filter((g) => state.dead.includes(g.host)).length : 'not checked (use --check-domains)'],
      [`To import into ${target.name}`, plan.import.length],
      ['To add by hand', plan.hand.length],
      [`Extra copies in ${target.name} (harmless)`, plan.delete.length],
      ['Copies with extra notes or codes', plan.check.length],
      ['Must be decided', plan.undecided.length],
    ])
    if (showSites) {
      const { sites, hidden } = unsureSites(groups, state.marks)
      console.log(`\nSites and apps in "${NOT_SURE}" (${sites.length}), without usernames:`)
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

  columns(ws, { header, site, username, password, notes }) {
    const state = ws.state()
    const unknown = ws.exports().filter((f) => !complete(detectColumns(readRows(ws.file(f))[0] ?? [])))
    const file = unknown.find((f) => !state.columns?.[f]) ?? unknown[0]
    if (!file) return console.log('The columns of every file are known. Next: `scan`.')
    const rows = readRows(ws.file(file))
    const width = rows[0]?.length ?? 0
    if (width < 3) throw new Problem('The list needs separate columns for the site, the username and the password.')
    if (header === undefined) {
      return console.log(`The user's own list has ${rows.length} rows and ${width} columns. Ask which column is which, then run:
columns --header yes|no --site A --username B --password C [--notes D]`)
    }
    const at = (value) => (/^[a-z]$/i.test(value ?? '') ? value.toLowerCase().charCodeAt(0) - 97 : Number(value || NaN) - 1)
    const index = Object.fromEntries(Object.entries({ url: site, username, password, ...(notes && { notes }) }).map(([k, v]) => [k, at(v)]))
    const chosen = Object.values(index)
    if (!['yes', 'no'].includes(header) || !chosen.every((i) => Number.isInteger(i) && i >= 0 && i < width) || new Set(chosen).size !== chosen.length) {
      throw new Problem(`Use --header yes or no, and a different column for each, from A or 1 to column ${width}.`)
    }
    state.columns = { ...state.columns, [file]: { header: header === 'yes', index } }
    ws.save(state)
    console.log('Saved. Next: `scan`.')
  },

  next(ws, { showSites, all, later, onlyIn, limit = String(ROUND) }) {
    needsYes(showSites)
    const { state, groups } = ws.current()
    const describe = describer(groups, state)
    const skipped = new Set(state.later)
    checkLimit(limit)
    if (onlyIn && !groups.some((g) => g.entries.some((e) => e.source === onlyIn))) throw new Problem('No logins come from that place. Use a name from `scan`, such as apple or google.')
    const list = toReview(groups, state, all || onlyIn).filter((g) => !onlyIn || g.entries.every((e) => e.source === onlyIn))
    const items = list.filter((g) => later || !skipped.has(g.key)).map(describe)
    console.log(JSON.stringify({
      logins: items.filter(Boolean).slice(0, Number(limit)),
      left: { toAsk: items.filter(Boolean).length, onlyOnThePage: items.filter((i) => !i).length, later: list.filter((g) => skipped.has(g.key)).length },
    }, null, 1))
  },

  decide(ws, { args: [number, said, password], yes }) {
    const { count, left, update } = answer(ws, { number, answer: said, password, yes })
    console.log(`Saved${count > 1 ? ` for ${count} logins` : ''}. ${left} still must be decided.${update ? ' The user also has to change the saved password: it is in `steps`.' : ''}`)
  },

  open(ws, { args: [number], browseSite = openPrivate }) {
    console.log(openSite(ws, number, browseSite))
  },

  trust(ws, { args: [source] }) {
    const { count, left } = trust(ws, source)
    console.log(`Saved for ${count} logins. ${left} still must be decided.`)
  },

  // For "do I have another login for this?": other sites with the same username or a similar name.
  related(ws, { args: [number], showSites }) {
    needsYes(showSites)
    const { state, groups } = ws.current()
    const g = byNumber(groups, number)
    const own = ownNames(groups)
    const kind = groupOf(g.host, state.marks)
    const brand = brandOf(g.entries[0])
    const found = groups
      .filter((o) => o !== g && ((g.user && o.user === g.user) || brandOf(o.entries[0]) === brand))
      .map((o) => ({ number: o.number, site: siteName(o, own), kind: groupOf(o.host, state.marks), similarName: brandOf(o.entries[0]) === brand, sameUsername: Boolean(g.user) && o.user === g.user }))
      .sort((a, b) => b.similarName - a.similarName || (b.kind === kind) - (a.kind === kind))
    const shown = found.filter((o) => o.site)
    console.log(JSON.stringify({ related: shown.slice(0, 25), left: { more: Math.max(0, shown.length - 25), notShown: found.length - shown.length } }, null, 1))
  },

  copy(ws, { args: [number, password], copy = copySecret }) {
    copy(pick(byNumber(ws.current().groups, number), password)[0].password)
    console.log(`Copied. It is cleared from the clipboard after ${CLEAR_AFTER} seconds.`)
  },

  async page(ws, { browse = open, idle, copy }) {
    ws.current()
    await servePage(ws, { browse, idle, copy })
    if (!ws.has(STATE)) return
    const { state, groups } = ws.load(true)
    console.log(`The page is closed. ${makePlan(groups, state).undecided.length} still must be decided. Open steps: ${openSteps(groups, state).length}.`)
  },

  steps(ws, { showSites, limit = String(ROUND) }) {
    checkLimit(limit)
    const { state, groups } = ws.current()
    const list = openSteps(groups, state)
    const ready = list.filter((s) => !s.waits)
    const left = { open: ready.length, afterVerify: list.length - ready.length }
    if (!showSites) return console.log(JSON.stringify({ left }))
    const describe = describer(groups, state)
    const items = ready.map((s) => {
      const { site, username } = describe(s.g) ?? {}
      return site && { id: s.id, number: s.g.number, site, ...(username && { username }), do: s.text, ...(s.copies > 1 && { copies: s.copies }), ...(['update', 'hand'].includes(s.kind) && { password: s.g.candidates.indexOf(chosenOrFirst(s.g, state)) + 1 }) }
    })
    console.log(JSON.stringify({ steps: items.filter(Boolean).slice(0, Number(limit)), left: { ...left, onlyOnThePage: items.filter((i) => !i).length } }, null, 1))
  },

  done(ws, { args }) {
    console.log(`Saved. Open steps: ${markDone(ws, args)}.`)
  },

  finish(ws, { names } = {}) {
    const { state, groups } = ws.load()
    const target = TARGETS[state.to]
    const plan = makePlan(groups, state)
    writePrivate(ws.file(IMPORT), formatCsv([target.header, ...plan.import.map(target.row)]))
    console.log(`${plan.import.length} logins to import: ${names ? ws.file(IMPORT) : IMPORT}
${openSteps(groups, state).length} steps for the user: \`steps\` or \`page\`

1. ${target.importSteps} Choose ${IMPORT}.
2. Go through the steps, but delete no password until \`verify\` passes.`)
    if (plan.undecided.length) {
      console.log(`\nSTOP: ${plan.undecided.length} logins are still undecided and are not in the import file.
Don't delete anything yet. Decide them with \`next\` or \`page\`, then run \`finish\` again.`)
    } else {
      console.log(`3. Export from ${target.name} again, and run \`collect --as after\`.
4. Run \`verify\`.`)
    }
  },

  verify(ws, { names, showSites } = {}) {
    const { state, groups } = ws.load()
    const target = TARGETS[state.to]
    if (!ws.has(AFTER)) {
      throw new Problem(`Export from ${target.name} again, and save the file as ${ws.file(AFTER)}`, `Missing ${AFTER}: a new export from ${target.name}.`)
    }
    fs.chmodSync(ws.file(AFTER), 0o600)
    const lost = lostLogins(ws, groups, state)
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
      if (showSites) {
        const own = ownNames(groups)
        const sites = lost.map((e) => siteName({ host: e.host, entries: [e] }, own))
        console.log(`Missing on: ${sites.filter(Boolean).join(', ') || 'none that can be shown'}. Not shown: ${sites.filter((s) => !s).length}.`)
      } else if (!names) console.log('Use `verify --show-sites` after a yes, or `page`, to see which ones.')
      return 1
    }
    state.verified = true
    ws.save(state)
    console.log(`PASSED. ${target.name} has every password you decided to keep.
Before you clear the other places, check each one for passkeys: clearing can delete those too,
and they are not in these files. Then run \`clean\`.`)
  },

  async clean(ws, { ask, yes, names, forgetSteps }) {
    let open = 0
    try {
      const { state, groups } = ws.current()
      open = openSteps(groups, state).length
    } catch {
      // Broken or missing files must never stop the user from deleting the rest.
    }
    if (open && !forgetSteps) throw new Problem(`${open} steps are still open, and their list is deleted too. Give the user the list first (\`steps\` or \`page\`). Then add --forget-steps.`)
    const found = fs.existsSync(ws.folder)
      ? [...ws.exports(), ...[AFTER, IMPORT, STATE, ...OLD_FILES].filter((f) => ws.has(f))].map((f) => ws.file(f))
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
  collect --as <source> [--replace] [file]
                            move a new export from Downloads, Desktop or Documents
                            into the work folder. Sources: apple, google, firefox, ... or after
  columns [--header yes|no --site A --username B --password C --notes D]
                            say which column is which in the user's own list
  scan [--check-domains]    show what is there: groups, duplicates, conflicts, dead sites
  scan --show-sites *       also list the sites it can't place
  mark --as <kind> <site>...
                            say what sites are, so that banks come first. Kinds: money, email, ...

  trust <source>            use the password from this place wherever the saved ones differ
  next --show-sites * [--all] [--later] [--only-in <source>] [--limit 25]
                            the next logins to decide, with their numbers
  related <number> --show-sites *
                            other sites with the same username or a similar name
  decide <number>[,<number>...] <answer> [password] [--yes]
                            answers: use, close, unsure, reset, drop (needs --yes), later, undo
  open <number>             open the site of a login in a private window
  copy <number> [password]  copy a password to the clipboard for ${CLEAR_AFTER} seconds (Mac)
  page                      do all of this on a private page in the browser instead

  finish                    write the import file
  steps [--show-sites *] [--limit 25]
                            what is left to do by hand
  done <step>...            mark steps as done
  verify [--show-sites *]   check that every password you kept arrived
  clean [--yes] [--forget-steps]
                            delete the exports and everything this tool wrote

  * shows site and app names, never full usernames or passwords. An assistant asks first`

const flag = { type: 'boolean' }
const text = { type: 'string' }
// [options, fewest and most other arguments]
const FLAGS = {
  start: [{ to: text }],
  collect: [{ as: text, replace: flag }, 0, 1],
  columns: [{ header: text, site: text, username: text, password: text, notes: text }],
  scan: [{ 'check-domains': flag, 'show-sites': flag }],
  mark: [{ as: text }, 1, Infinity],
  trust: [{}, 1, 1],
  next: [{ 'show-sites': flag, all: flag, later: flag, 'only-in': text, limit: text }],
  related: [{ 'show-sites': flag }, 1, 1],
  decide: [{ yes: flag }, 2, 3],
  open: [{}, 1, 1],
  copy: [{}, 1, 2],
  steps: [{ 'show-sites': flag, limit: text }],
  done: [{}, 1, Infinity],
  verify: [{ 'show-sites': flag }],
  clean: [{ yes: flag, 'forget-steps': flag }],
}

function readArgs(name, args) {
  const [options, least = 0, most = 0] = FLAGS[name] ?? [{}]
  try {
    const { values, positionals } = parseArgs({ args, options, allowPositionals: most > 0 })
    if (positionals.length < least || positionals.length > most) return null
    return { ...values, checkDomains: values['check-domains'], showSites: values['show-sites'], onlyIn: values['only-in'], forgetSteps: values['forget-steps'], args: positionals, file: positionals[0], sites: positionals }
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
  if (!terminal && name === 'clean' && !options.yes) {
    console.error('Outside a terminal, `clean` needs --yes, after the user agreed.')
    return 2
  }
  process.umask(0o077)
  let rl
  const ask = (question) => {
    if (!rl) {
      rl = createInterface({ input: process.stdin, output: process.stdout, historySize: 0 })
      const stop = () => {
        console.log('\nStopped.')
        process.exit(130)
      }
      rl.on('SIGINT', stop)
      rl.on('close', stop)
    }
    return rl.question(question)
  }
  try {
    const ws = new Workspace(WORK)
    return (await commands[name](ws, { ...options, ask, names: terminal })) ?? 0
  } catch (err) {
    if (terminal && !(err instanceof Problem)) throw err
    // Other errors can quote file contents or names.
    if (err instanceof Problem) console.error(terminal ? err.message : err.code)
    else console.error('Something went wrong. No details are shown here, because they could hold names.')
    return 1
  } finally {
    rl?.removeAllListeners('close')
    rl?.close()
  }
}

if (process.argv[1] && fs.realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exit(await main(process.argv.slice(2)))
}
