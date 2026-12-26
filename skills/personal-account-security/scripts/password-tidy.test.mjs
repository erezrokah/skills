import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { beforeEach, afterEach, test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { Clipboard, Problem, Workspace, brandOf, commands, deadHosts, formatCsv, groupOf, makeEntry, makePlan, parseCsv, siteUrl, unsureSites, windowScript } from './password-tidy.mjs'

const APPLE = `Title,URL,Username,Password,Notes,OTPAuth
Same,https://same.example/,a@x.test,SECRET-same,,
Dup,https://dup.example/,bob,SECRET-dup,,
Dup,https://www.dup.example/login,bob,SECRET-dup,,otpauth://totp/x?secret=SECRETOTP
Note,https://note.example/,bob,SECRET-note,first,
Note,https://note.example/,bob,SECRET-note,second,
Conflict,https://conflict.example/,bob,SECRET-old,,
Dead,https://dead.example/,bob,SECRET-dead,,
`
const GOOGLE = `name,url,username,password,note
same,https://same.example/login?token=abc,A@X.test,SECRET-same,
only,https://only.example/,bob,"SECRET-""q"",é",hello
only,https://only.example/x,bob,"SECRET-""q"",é",
conflict,https://conflict.example/,bob,SECRET-new,
app,android://hash@com.shop.app/,bob,SECRET-app,
`

let ws
let root
const write = (name, text) => fs.writeFileSync(ws.file(name), text)
const read = (name) => fs.readFileSync(ws.file(name), 'utf8')
const refs = (list) => list.map((e) => e.ref)
const plan = () => {
  const { groups, state } = ws.load()
  return makePlan(groups, state)
}

async function run(name, options = {}) {
  const lines = []
  const log = console.log
  console.log = (...args) => lines.push(args.join(' '))
  try {
    await commands[name](ws, { names: true, ...options })
  } finally {
    console.log = log
  }
  const text = lines.join('\n')
  assert.doesNotMatch(text, /SECRET/)
  return text
}

const answers = (...list) => async () => list.shift()
const fakeClipboard = (available = true) => ({ available, copied: [], copy(t) { this.copied.push(t) }, clear() {} })

beforeEach(() => {
  root = fs.mkdtempSync(path.join(os.tmpdir(), 'tidy-'))
  ws = new Workspace(path.join(root, 'w'))
  fs.mkdirSync(ws.folder)
  ws.save({ to: 'apple', exports: '', decisions: {}, dead: [] })
  write('apple.csv', APPLE)
  write('google.csv', GOOGLE)
})
afterEach(() => fs.rmSync(root, { recursive: true, force: true }))

test('csv round trip and broken files', () => {
  const rows = [['a', 'b'], ['x,"y"', 'line1\r\nline2'], ['', ' space '], ['é', '']]
  assert.deepEqual(parseCsv(formatCsv(rows)), rows)
  assert.deepEqual(parseCsv('a,b\n1,"2"'), [['a', 'b'], ['1', '2']])
  assert.throws(() => parseCsv('a,"b'), Problem)
  write('google.csv', `${GOOGLE}broken,https://x.example/,u,SECRET,with,commas\n`)
  assert.throws(() => ws.load(), /entry 6 has 6 columns/)
  write('google.csv', 'colour,size\nred,1\n')
  assert.throws(() => ws.load(), /can't tell which columns/)
  fs.writeFileSync(ws.file('google.csv'), Buffer.from([0xff, 0xfe, 0x41]))
  assert.throws(() => ws.load(), /UTF-8/)
})

test('plan', () => {
  const p = plan()
  assert.deepEqual(refs(p.import), ['google:2'])
  assert.deepEqual(refs(p.delete), ['apple:2'])
  assert.deepEqual(refs(p.check), ['apple:5'])
  assert.deepEqual(refs(p.hand), ['google:5'])
  assert.deepEqual(p.undecided.map((g) => g.host), ['conflict.example'])
})

test('every login is accounted for, into either manager', () => {
  for (const to of ['apple', 'google']) {
    ws.save({ to, exports: '', decisions: {}, dead: [] })
    const { entries } = ws.load()
    const p = plan()
    const id = (e) => JSON.stringify([e.host, e.user, e.password])
    const covered = new Set([...entries.filter((e) => e.source === to), ...p.import, ...p.hand, ...p.undecided.flatMap((g) => g.entries)].map(id))
    assert.deepEqual(entries.filter((e) => !covered.has(id(e))), [])
  }
})

test('into google: apps are imported and lost verification codes are listed', async () => {
  ws.save({ to: 'google', exports: '', decisions: {}, dead: [] })
  assert.deepEqual(refs(plan().codes), ['apple:3'])
  assert.deepEqual(plan().hand, [])
  await run('finish')
  assert.equal(read('import.csv').split('\r\n')[0], 'name,url,username,password,note')
  assert.match(read('todo.txt'), /VERIFICATION CODE[^\n]+\(1\)\n {2}\[ \] dup\.example/)
})

test('reads bitwarden and firefox columns', () => {
  write('bitwarden.csv', 'folder,favorite,type,name,notes,fields,reprompt,login_uri,login_username,login_password,login_totp\n,,login,B,,,0,"https://b.example,https://c.example",u,SECRET-b,\n,,note,N,text,,0,,,,\n')
  write('firefox.csv', '"url","username","password","httpRealm"\n"https://f.example","u","SECRET-f",""\n')
  assert.deepEqual(refs(plan().import), ['bitwarden:1', 'firefox:1', 'google:2'])
  assert.equal(plan().import[0].url, 'https://b.example')
  assert.equal(ws.load().blank, 1)
})

test('review and finish', async () => {
  const { state } = ws.load()
  state.dead = ['dead.example']
  ws.save(state)
  assert.match(await run('finish'), /STOP: 2/)
  const clipboard = fakeClipboard()
  const opened = []
  await run('review', { ask: answers('x', 'o', 'c2', 'zz', 'k', 'k9', 'c0', 'k2', '', 'n', 'yes'), clipboard, browse: (u) => opened.push(u) })
  assert.deepEqual(clipboard.copied, ['SECRET-new', 'SECRET-new'])
  assert.deepEqual(opened, ['https://conflict.example/'])
  assert.doesNotMatch(await run('finish'), /STOP/)
  assert.deepEqual(refs(plan().update), ['apple:6'])
  assert.deepEqual(refs(plan().delete).sort(), ['apple:2', 'apple:7'])
  for (const f of ['todo.txt', 'decisions.json']) assert.doesNotMatch(read(f), /SECRET/)
  if (process.platform !== 'win32') {
    for (const f of fs.readdirSync(ws.folder)) assert.equal(fs.statSync(ws.file(f)).mode & 0o777, 0o600, f)
  }
  assert.deepEqual(parseCsv(read('import.csv')).slice(1).map((r) => r[3]), ['SECRET-"q",é'])
})

test('review without a safe clipboard never copies', async () => {
  const clipboard = fakeClipboard(false)
  await run('review', { ask: answers('c1', 'k2', '', 'l'), clipboard, browse: () => {} })
  assert.deepEqual(clipboard.copied, [])
  assert.equal(new Clipboard('', 'win32').available, false)
})

test('a changed export drops decisions', async () => {
  const { state } = ws.load()
  state.decisions.x = 'drop'
  ws.save(state)
  write('google.csv', `${GOOGLE}new,https://n.example/,u,SECRET-n,\n`)
  assert.match(await run('scan'), /decisions were dropped/)
  assert.deepEqual(ws.load().state.decisions, {})
})

test('entries without a password are left alone', () => {
  write('apple.csv', `${APPLE}Key,https://only.example/,bob,,,\n`)
  assert.equal(ws.load().blank, 1)
  assert.deepEqual(refs(plan().import), ['google:2'])
  assert.deepEqual(refs(plan().delete), ['apple:2'])
})

test('dead hosts', async () => {
  const { entries } = ws.load()
  assert.deepEqual(await deadHosts(entries, async (h) => h.endsWith('dead.example')), ['dead.example'])
  await assert.rejects(deadHosts(entries, async () => true), Problem)
})

test('verify blocks until everything arrived', async () => {
  const { state } = ws.load()
  state.decisions[JSON.stringify(['com.shop.app', 'bob'])] = 'drop'
  ws.save(state)
  await run('finish')
  const imported = read('import.csv').split('\r\n').slice(1).join('\n')
  write('after.csv', APPLE + imported)
  assert.match(await run('verify'), /UNDECIDED: +conflict\.example[^]+Don't delete/)
  state.decisions[JSON.stringify(['conflict.example', 'bob'])] = { use: 'google:4' }
  ws.save(state)
  const out = await run('verify')
  assert.match(out, /MISSING: +conflict\.example/)
  assert.equal(out.match(/MISSING/g).length, 1)
  write('after.csv', APPLE.replace('SECRET-old', 'SECRET-new') + imported)
  assert.match(await run('verify'), /has every password/)
})

test('start keeps progress and refuses to switch target', async () => {
  await assert.rejects(run('start', { to: 'google' }), /in progress/)
  await assert.rejects(run('start', {}), /start --to/)
  await run('start', { to: 'apple' })
  assert.ok(ws.has('apple.csv'))
})

test('collect finds a new export by its columns and moves it', async () => {
  const home = path.join(root, 'home')
  for (const d of ['Downloads', 'Desktop']) fs.mkdirSync(path.join(home, d), { recursive: true })
  const put = (name, text, age = 0) => {
    const file = path.join(home, name)
    fs.writeFileSync(file, text)
    const time = Date.now() / 1000 - age
    fs.utimesSync(file, time, time)
    return file
  }
  for (const f of ['apple.csv', 'google.csv']) fs.rmSync(ws.file(f))
  put('Downloads/budget.csv', 'Date,Amount\n1,SECRET\n')
  put('Downloads/old.csv', APPLE, 2 * 86400)
  await assert.rejects(run('collect', { as: 'apple', home }), /No new export/)
  const google = put('Downloads/Chrome Passwords.csv', GOOGLE)
  const apple = put('Desktop/Passwords.csv', APPLE)
  const older = put('Downloads/first try.csv', APPLE, 600)
  assert.match(await run('collect', { as: 'apple', home }), /from Desktop[^]+1 more like it still in Downloads/)
  assert.ok(!fs.existsSync(apple) && fs.existsSync(older) && fs.existsSync(google))
  assert.equal(read('apple.csv'), APPLE)
  await run('collect', { as: 'google', home })
  assert.equal(read('google.csv'), GOOGLE)
  await assert.rejects(run('collect', { as: 'apple', home }), /already/)
  await run('collect', { as: 'after', home })
  assert.ok(ws.has('after.csv') && !fs.existsSync(older))
  const list = put('Desktop/my list.csv', 'Where,Pass,Login\n')
  await assert.rejects(run('collect', { as: 'google', file: list, replace: true, home }), /does not look like/)
  await run('collect', { as: 'notes', file: list, home })
  assert.ok(ws.has('notes.csv'))
  for (const as of [undefined, '../x', 'private']) await assert.rejects(run('collect', { as, home }), /Say where/)
  assert.ok(fs.existsSync(path.join(home, 'Downloads/budget.csv')))
})

test('the window script quotes its paths', { skip: process.platform === 'win32' }, () => {
  const text = windowScript('review --all')
  assert.match(text, /^'[^\n]+' '[^\n]+password-tidy\.mjs' review --all$/m)
  assert.equal(spawnSync('/bin/sh', ['-n'], { input: text }).status, 0)
})

test('clean', async () => {
  await run('clean', { ask: answers('no') })
  assert.ok(ws.has('apple.csv'))
  await run('clean', { ask: answers('delete') })
  assert.ok(!fs.existsSync(ws.folder))
})

test('control codes and odd urls', () => {
  assert.doesNotMatch(makeEntry({ url: 'https://x.example/', username: 'a\x1b[2Jb' }).label, /\x1b/)
  for (const url of ['file:///etc/passwd', 'javascript://x.example/', 'https://[bad', '']) {
    for (const title of ['t', 'dotted.title']) assert.equal(siteUrl(makeEntry({ url, title })), null)
  }
})

test('clipboard on a private board', { skip: process.platform !== 'darwin' }, () => {
  const clipboard = new Clipboard('password-tidy-test')
  const code = "ObjC.import('AppKit'); const p=$.NSPasteboard.pasteboardWithName('password-tidy-test'); String(ObjC.unwrap(p.stringForType('public.utf8-plain-text')))"
  const get = () => spawnSync('osascript', ['-l', 'JavaScript', '-e', code], { encoding: 'utf8' }).stdout.trim()
  clipboard.copy('fake é')
  assert.equal(get(), 'fake é')
  clipboard.clear()
  assert.equal(get(), 'undefined')
})

test('guided review: every login, in rounds, important first', async () => {
  const many = Array.from({ length: 12 }, (_, i) => `s${i},https://s${i}.example/,bob,SECRET-${i},`).join('\n')
  write('apple.csv', 'Title,URL,Username,Password,Notes,OTPAuth\n')
  write('google.csv', `name,url,username,password,note\n${many}\npp,https://www.paypal.com/,bob,SECRET-pp,\nmail,https://mail.example/,bob,SECRET-m,\n`)
  const prompts = []
  const list = ['k', 'x', 'n', '', 'l', 'k', 'k', 'k', 'k', 'k', 'k', 'q']
  const out = await run('review', { all: true, clipboard: fakeClipboard(), ask: async (q) => (prompts.push(q), list.shift()) })
  assert.match(out, /\[1\/14\] mail\.example[^]+\[2\/14\] paypal\.com/)
  assert.match(out, /Round done\. 4 left/)
  assert.match(out, /Safe to share: 9 decided now, 0 still/)
  const p = plan()
  assert.deepEqual(p.unsure.map((e) => e.host), ['paypal.com'])
  assert.equal(p.close.length, 1)
  assert.equal(p.import.length, 14, 'not recognized and not used logins are kept')
  await run('finish')
  assert.match(read('todo.txt'), /CLOSE THE ACCOUNT[^]+FIND OUT/)
})

test('groups', () => {
  assert.equal(groupOf('login.yahoo.com'), 'Email')
  for (const host of ['mybank.example', 'online.leumi.co.il', 'cgd.pt', 'www2.dkb.de', 'banco-x.example']) assert.equal(groupOf(host), 'Money')
  assert.equal(groupOf('amazon.co.uk'), 'Shopping and travel')
  assert.equal(groupOf('notpaypal.com'), 'Not sure')
})

test('site names: only on request, and never one that could show who the user is', async () => {
  const urls = [
    'https://www.clinic.example/patient/SECRET-path?u=carol', 'https://carol:SECRET-pw@forum.example:8443/', 'https://carol.blog.example/',
    'https://carol-home.example/', 'https://192.168.1.1/', 'http://nas.local/', 'android://hash@com.shop.app/', 'hunter2.SECRET', '', 'https://paypal.com/',
  ]
  write('apple.csv', 'Title,URL,Username,Password,Notes,OTPAuth\n')
  write('google.csv', `name,url,username,password,note\n${urls.map((u, i) => `private title ${i},${u},${i % 2 ? 'carol' : 'Carol@carol-home.example'},SECRET-${i},private note`).join('\n')}\n`)
  assert.deepEqual(unsureSites(ws.load().groups), { sites: ['clinic.example', 'forum.example'], hidden: 7 })
  assert.doesNotMatch(await run('scan', { names: false }), /example|Sites in/)
  const out = await run('scan', { names: false, showSites: true })
  assert.match(out, /"Not sure" \(2\), without usernames:\n {2}clinic\.example\n {2}forum\.example\nLogins left out[^\n]+: 7$/)
  assert.doesNotMatch(out, /carol|private|patient|paypal|hunter2|8443/i)
})

test('similar logins are shown together, and marked sites come first', async () => {
  const urls = ['https://aaa.example/', 'https://app.zed.io/', 'https://login.zed.com/', 'https://zed.co.uk/', 'https://mmm.example/']
  write('apple.csv', 'Title,URL,Username,Password,Notes,OTPAuth\n')
  write('google.csv', `name,url,username,password,note\n${urls.map((u, i) => `t,${u},bob,SECRET-${i},`).join('\n')}\n`)
  assert.match(await run('scan', { names: false }), /same service: +3\n/)
  const out = await run('mark', { as: 'money', sites: ['www.ZED.co.uk', 'nope.example'] })
  assert.match(out, /^Marked 1 sites as money\. 1 names did not match/)
  await assert.rejects(run('mark', { as: 'constructor', sites: ['zed.co.uk'] }), /Kinds/)
  await assert.rejects(run('mark', { as: 'money', sites: [] }), /Kinds/)
  const review = await run('review', { all: true, clipboard: fakeClipboard(), ask: answers('l', 'l', 'l', 'l', 'l') })
  assert.deepEqual([...review.matchAll(/^\[\d\/5\] (\S+)/gm)].map((m) => m[1]), ['app.zed.io', 'login.zed.com', 'zed.co.uk', 'aaa.example', 'mmm.example'])
  assert.match(review, /Similar, maybe the same account: login\.zed\.com bob; zed\.co\.uk bob/)
  assert.equal(plan().import.length, 5, 'nothing is merged')
  write('google.csv', `${read('google.csv')}t,https://n.example/,bob,SECRET-n,\n`)
  assert.equal(ws.load().state.marks['zed.co.uk'], 'Money', 'marks survive a new export')
})

test('brands', () => {
  const brand = (url) => brandOf(makeEntry({ url }))
  assert.deepEqual(['https://x.shop.com.au/', 'https://shop.de', 'android://h@com.shop.app/', 'https://10.0.0.1/'].map(brand), ['shop', 'shop', 'shop', '10.0.0.1'])
  assert.equal(brandOf(makeEntry({ title: 'Shop' })), 'shop')
})

test('own spreadsheet: columns are chosen by the user', async () => {
  write('notes.csv', 'Where,Pass,Login\nNetflix,SECRET-n,bob\nshop.example,SECRET-s,bob\n')
  assert.throws(() => ws.load(), /columns/)
  const out = await run('columns', { ask: answers('y', '1', '3', '3', '2', '0') })
  assert.match(out, /1: Where/)
  const p = plan()
  assert.ok(refs(p.import).includes('notes:2'))
  assert.ok(refs(p.hand).includes('notes:1'))
  fs.rmSync(ws.file('notes.csv'))
  assert.match(await run('columns'), /every file are known/)
})

test('own spreadsheet without titles never shows the first login', async () => {
  write('notes.csv', 'Netflix,bob,SECRET-n\n')
  assert.match(await run('columns', { ask: answers('n', '1', '2', '3', '0') }), /3: 8 characters/)
  assert.ok(refs(plan().hand).includes('notes:1'))
})

test('verify accepts a login added by hand only under a matching name', async () => {
  write('apple.csv', 'Title,URL,Username,Password,Notes,OTPAuth\n')
  write('google.csv', 'name,url,username,password,note\napp,android://hash@com.shop.app/,bob,SECRET-app,\n')
  const after = (host) => write('after.csv', `Title,URL,Username,Password,Notes,OTPAuth\nx,https://${host}/,bob,SECRET-app,,\n`)
  after('other.example')
  assert.match(await run('verify'), /NOT PASSED/)
  after('shop.example')
  assert.match(await run('verify'), /^Missing: 0[^]+PASSED/)
})

test('outside a terminal: counts only, errors included', () => {
  const script = fileURLToPath(new URL('./password-tidy.mjs', import.meta.url))
  const home = path.join(root, 'home')
  fs.mkdirSync(home)
  const folder = path.join(home, 'password-tidy.noindex')
  const call = (...args) => {
    const done = spawnSync(process.execPath, [script, ...args], { input: '', encoding: 'utf8', env: { ...process.env, HOME: home, USERPROFILE: home } })
    const text = done.stdout + done.stderr
    assert.doesNotMatch(text, /SECRET|bob|x\.test|\.example|com\.shop|private-name/i, `${args}: ${text}`)
    return { status: done.status, text }
  }
  // Made here so that the test does not wait for the Time Machine step of `start`.
  fs.mkdirSync(folder)
  const put = (name, text) => fs.writeFileSync(path.join(folder, name), text)
  assert.equal(call('start', '--to', 'apple').status, 0)
  assert.equal(call('scan').status, 1)
  put('apple.csv', APPLE)
  put('google.csv', GOOGLE)
  put('private-name.csv', GOOGLE)
  assert.match(call('scan').text, /Entries in another file: +5[^]+Must be decided in `review`: +1/)
  const shown = spawnSync(process.execPath, [script, 'scan', '--show-sites'], { input: '', encoding: 'utf8', env: { ...process.env, HOME: home, USERPROFILE: home } })
  assert.match(shown.stdout, /\n {2}conflict\.example\n/)
  assert.doesNotMatch(shown.stdout + shown.stderr, /SECRET|bob|x\.test|com\.shop|private-name/i)
  assert.equal(call('finish').status, 0)
  put('after.csv', APPLE)
  assert.match(call('verify').text, /Missing: [1-9]\d*\. Undecided: 1\.\nNOT PASSED/)
  for (const name of ['review', 'columns', 'clean']) assert.equal(call(name).status, 2)
  for (const bad of ['Where,Pass,Login\nx.example,SECRET,bob\n', `${GOOGLE}x.example,SECRET,bob\n`, 'url,"bob SECRET']) {
    put('private-name.csv', bad)
    assert.equal(call('scan').status, 1)
  }
  put('private-name.csv', GOOGLE)
  put('decisions.json', '{"to": "apple", "bob": x.example SECRET')
  assert.match(call('scan').text, /Something went wrong/)
  assert.equal(call('scan', 'bob').status, 2)
  assert.equal(call('collect', '--as', 'bob').status, 1)
  assert.equal(call('mark', '--as', 'money', 'x.example').status, 1)
  assert.equal(call('collect', '--as', 'apple', '--bob').status, 2)
  assert.match(call('clean', '--yes').text, /^Deleted 7 files/)
  assert.ok(!fs.existsSync(folder))
})
