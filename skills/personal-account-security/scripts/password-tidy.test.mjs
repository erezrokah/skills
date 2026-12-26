import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import http from 'node:http'
import os from 'node:os'
import path from 'node:path'
import { beforeEach, afterEach, test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { Problem, Workspace, brandOf, canCopy, commands, copySecret, deadHosts, formatCsv, groupOf, makeEntry, makePlan, parseCsv, privateCommand, servePage, siteUrl, unsureSites } from './password-tidy.mjs'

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
const decide = (...args) => run('decide', { args: args.filter((a) => a !== '--yes'), yes: args.includes('--yes') })
const numberOf = (host) => String(ws.load().groups.find((g) => g.host === host).number)
const json = async (name, options) => JSON.parse(await run(name, { names: false, showSites: true, ...options }))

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
  await run('scan')
  assert.ok((await json('steps')).steps.some((s) => s.site === 'dup.example' && /verification code/.test(s.do)))
})

test('reads bitwarden and firefox columns', () => {
  write('bitwarden.csv', 'folder,favorite,type,name,notes,fields,reprompt,login_uri,login_username,login_password,login_totp\n,,login,B,,,0,"https://b.example,https://c.example",u,SECRET-b,\n,,note,N,text,,0,,,,\n')
  write('firefox.csv', '"url","username","password","httpRealm"\n"https://f.example","u","SECRET-f",""\n')
  assert.deepEqual(refs(plan().import), ['bitwarden:1', 'firefox:1', 'google:2'])
  assert.equal(plan().import[0].url, 'https://b.example')
  assert.equal(ws.load().blank, 1)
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

test('clean', async () => {
  await run('scan')
  await assert.rejects(run('clean', { yes: true }), /steps are still open/)
  await run('clean', { ask: answers('no'), forgetSteps: true })
  assert.ok(ws.has('apple.csv'))
  write('google.csv', 'broken')
  await run('clean', { ask: answers('delete') })
  assert.ok(!fs.existsSync(ws.folder))
})

test('control codes and odd urls', () => {
  assert.doesNotMatch(makeEntry({ url: 'https://x.example/', username: 'a\x1b[2Jb' }).label, /\x1b/)
  for (const url of ['file:///etc/passwd', 'javascript://x.example/', 'https://[bad', '']) {
    for (const title of ['t', 'dotted.title']) assert.equal(siteUrl(makeEntry({ url, title })), null)
  }
})

test('groups', () => {
  assert.equal(groupOf('login.yahoo.com'), 'Email')
  for (const host of ['mybank.example', 'online.leumi.co.il', 'cgd.pt', 'www2.dkb.de', 'banco-x.example', 'www.etoro.es', 'hsbc.fr', 'www.equateplus.com']) assert.equal(groupOf(host), 'Money')
  assert.equal(groupOf('amazon.co.uk'), 'Shopping and travel')
  for (const host of ['notpaypal.com', 'paypal', 'max.example']) assert.equal(groupOf(host), 'Not sure')
})

test('site names: only on request, and never one that could show who the user is', async () => {
  const urls = [
    'https://www.clinic.example/patient/SECRET-path?u=carol', 'https://carol:SECRET-pw@forum.example:8443/', 'https://carol.blog.example/',
    'https://carol-home.example/', 'https://192.168.1.1/', 'http://nas.local/', 'android://hash@com.shop.app/', 'hunter2.SECRET', '', 'https://paypal.com/',
  ]
  write('apple.csv', 'Title,URL,Username,Password,Notes,OTPAuth\n')
  write('google.csv', `name,url,username,password,note\n${urls.map((u, i) => `private title ${i},${u},${i % 2 ? 'carol' : 'Carol@carol-home.example'},SECRET-${i},private note`).join('\n')}\n`)
  assert.deepEqual(unsureSites(ws.load().groups), { sites: ['clinic.example', 'com.shop.app', 'forum.example'], hidden: 6 })
  assert.doesNotMatch(await run('scan', { names: false }), /example|Sites in/)
  const out = await run('scan', { names: false, showSites: true })
  assert.match(out, /"Not sure" \(3\), without usernames:\n {2}clinic\.example\n {2}com\.shop\.app\n {2}forum\.example\nLogins left out[^\n]+: 6$/)
  assert.doesNotMatch(out, /carol|private|patient|paypal|hunter2|8443/i)
})

test('brands', () => {
  const brand = (url) => brandOf(makeEntry({ url }))
  assert.deepEqual(['https://x.shop.com.au/', 'https://shop.de', 'android://h@com.shop.app/', 'https://10.0.0.1/'].map(brand), ['shop', 'shop', 'shop', '10.0.0.1'])
  assert.equal(brandOf(makeEntry({ title: 'Shop' })), 'shop')
  assert.deepEqual(['https://tax.gov.il/', 'https://health.gov.il/', 'https://impots.gouv.fr/', 'https://a.github.io/', 'https://team.atlassian.net/', 'https://sub.shop.myshopify.com/'].map(brand), ['tax', 'health', 'impots', 'a', 'team', 'shop'])
})

test('several accounts on one site are not called similar sites', async () => {
  write('apple.csv', 'Title,URL,Username,Password,Notes,OTPAuth\n')
  write('google.csv', 'name,url,username,password,note\nt,https://one.example/,ann,SECRET-1,\nt,https://one.example/,ben,SECRET-2,\n')
  assert.match(await run('scan', { names: false }), /maybe one account: +0\n/)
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
  assert.match(call('scan').text, /Entries in another file: +5[^]+Must be decided: +1/)
  const shown = spawnSync(process.execPath, [script, 'scan', '--show-sites'], { input: '', encoding: 'utf8', env: { ...process.env, HOME: home, USERPROFILE: home } })
  assert.match(shown.stdout, /\n {2}conflict\.example\n/)
  assert.doesNotMatch(shown.stdout + shown.stderr, /SECRET|bob|x\.test|private-name/i)
  assert.equal(call('finish').status, 0)
  put('after.csv', APPLE)
  assert.match(call('verify').text, /Missing: [1-9]\d*\. Undecided: 1\.\nNOT PASSED/)
  for (const args of [['clean'], ['review'], ['decide'], ['next', 'x']]) assert.equal(call(...args).status, 2)
  for (const args of [['next'], ['steps'], ['decide', '1', 'bob'], ['open', '99'], ['copy', '99'], ['done', 'bob']]) call(...args)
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
  assert.match(call('clean', '--yes').text, /^Deleted 6 files/)
  assert.ok(!fs.existsSync(folder))
})

test('review in the conversation: numbers, answers and steps', async () => {
  await run('scan')
  const state = ws.state()
  state.dead = ['dead.example']
  ws.save(state)
  const first = await json('next')
  assert.deepEqual(first.logins.map((l) => l.site), ['conflict.example', 'dead.example'])
  assert.deepEqual(first.logins[0].passwords, [{ password: 1, savedIn: ['apple'] }, { password: 2, savedIn: ['google'] }])
  assert.equal(first.logins[1].siteDoesNotOpen, true)
  assert.deepEqual(first.left, { toAsk: 2, onlyOnThePage: 0, later: 0 })
  const [conflict, dead] = first.logins.map((l) => String(l.number))

  await assert.rejects(decide(conflict, 'use'), /more than one password/)
  await assert.rejects(decide(conflict, 'use', '3'), /no password with that number/)
  await assert.rejects(decide(dead, 'drop'), /--yes/)
  await assert.rejects(decide(dead, 'reset'), /several passwords/)
  await assert.rejects(decide('999', 'use'), /no login/)
  await assert.rejects(decide(dead, 'hello'), /Answers/)
  await assert.rejects(run('next', {}), /Ask the user first/)

  await decide(conflict, 'later')
  assert.deepEqual((await json('next')).left, { toAsk: 1, onlyOnThePage: 0, later: 1 })
  assert.equal((await json('next', { later: true })).logins.length, 2)
  assert.match(await decide(conflict, 'use', '2'), /1 still must be decided\. The user also has to change/)
  assert.match(await run('finish'), /STOP: 1/)
  assert.match(await decide(dead, 'drop', '--yes'), /0 still/)
  assert.doesNotMatch(await run('finish'), /STOP/)
  assert.deepEqual(parseCsv(read('import.csv')).slice(1).map((r) => r[3]), ['SECRET-"q",é'])
  assert.doesNotMatch(read('decisions.json'), /SECRET/)

  const { steps, left } = await json('steps')
  assert.deepEqual(steps[0], { id: `update-${conflict}`, number: Number(conflict), site: 'conflict.example', do: 'In Apple Passwords, change the saved password to the one that works.', password: 2 })
  assert.ok(steps.every((s) => !/^(delete|close|unsure)/.test(s.id)) && left.afterVerify === 2)
  await assert.rejects(run('done', { args: [`delete-${dead}`] }), /not an open step/)
  await run('done', { args: [steps[0].id] })
  assert.equal((await json('steps')).left.open, left.open - 1)

  const kept = APPLE.replace('SECRET-old', 'SECRET-new')
  write('after.csv', kept)
  assert.match(await run('verify', { names: false, showSites: true }), /Missing on: com\.shop\.app, only\.example\. Not shown: 0/)
  write('after.csv', `${kept}${read('import.csv').split('\r\n')[1]}\nshop app,https://shop.example/,bob,SECRET-app,,\n`)
  assert.match(await run('verify'), /PASSED/)
  const after = await json('steps')
  assert.equal(after.left.afterVerify, 0)
  await decide(dead, 'undo')
  assert.ok((await json('steps')).left.afterVerify > 0, 'a new decision needs a new check')

  write('google.csv', `${GOOGLE}new,https://n.example/,u,SECRET-n,\n`)
  for (const [name, args] of [['decide', [conflict, 'use', '1']], ['copy', [conflict, '1']], ['open', [conflict]]]) await assert.rejects(run(name, { args }), /Run `scan` first/)
})

test('logins kept when not recognized or not used', async () => {
  await run('scan')
  await decide(numberOf('same.example'), 'unsure')
  await decide(numberOf('only.example'), 'close')
  assert.deepEqual([plan().unsure, plan().close].map((l) => l.map((e) => e.host)), [['same.example'], ['only.example']])
  assert.deepEqual(refs(plan().import), ['google:2'])
})

test('usernames in the conversation: a first letter, only to tell two logins apart', async () => {
  write('apple.csv', 'Title,URL,Username,Password,Notes,OTPAuth\n')
  write('google.csv', `name,url,username,password,note\n${['two.example,carol', 'two.example,dave@mail.test', 'one.example,erin', 'hard.example,frank', 'hard.example,fiona'].map((l, i) => `private title,https://${l},SECRET-${i},private`).join('\n')}\n`)
  await run('scan')
  const { logins, left } = await json('next', { all: true })
  assert.deepEqual(logins.map((l) => [l.site, l.username]), [['one.example', undefined], ['two.example', 'c...'], ['two.example', 'd... (email address)']])
  assert.deepEqual(left, { toAsk: 3, onlyOnThePage: 2, later: 0 })
  assert.doesNotMatch(JSON.stringify(logins), /carol|dave|erin|frank|private|mail\.test/)
})

test('open and copy', async () => {
  await run('scan')
  const n = numberOf('conflict.example')
  const calls = []
  await run('open', { args: [n], browseSite: (u) => (calls.push(u), 'private') })
  await run('copy', { args: [n, '2'], copy: (p) => calls.push(p) })
  assert.deepEqual(calls, ['https://conflict.example/', 'SECRET-new'])
  await assert.rejects(run('open', { args: [numberOf('com.shop.app')], browseSite: () => 'private' }), /No web page/)
  assert.match(await run('open', { args: [n], browseSite: () => 'normal' }), /normal window/)
  await assert.rejects(run('open', { args: [n], browseSite: () => false }), /Couldn't open/)
})

test('a copied password is cleared after the program ends', { skip: !canCopy }, async () => {
  const board = `password-tidy-test-${process.pid}`
  const code = `ObjC.import('AppKit'); String(ObjC.unwrap($.NSPasteboard.pasteboardWithName('${board}').stringForType('public.utf8-plain-text')))`
  const get = () => spawnSync('osascript', ['-l', 'JavaScript', '-e', code], { encoding: 'utf8' }).stdout.trim()
  copySecret('fake é', { board, seconds: 2 })
  assert.equal(get(), 'fake é')
  await new Promise((r) => setTimeout(r, 4000))
  assert.equal(get(), 'undefined')
})

test('similar logins come together, and marked sites come first', async () => {
  const urls = ['https://aaa.example/', 'https://app.zed.io/', 'https://login.zed.com/', 'https://zed.co.uk/', 'https://mmm.example/']
  write('apple.csv', 'Title,URL,Username,Password,Notes,OTPAuth\n')
  write('google.csv', `name,url,username,password,note\n${urls.map((u, i) => `t,${u},bob,SECRET-${i},`).join('\n')}\n`)
  assert.match(await run('scan', { names: false }), /Similar site names, maybe one account: +3\n/)
  assert.match(await run('mark', { as: 'money', sites: ['www.ZED.co.uk', 'nope.example'] }), /^Marked 1 sites as money\. 1 names did not match/)
  await assert.rejects(run('mark', { as: 'constructor', sites: ['zed.co.uk'] }), /Kinds/)
  const { logins } = await json('next', { all: true })
  assert.deepEqual(logins.map((l) => l.site), ['app.zed.io', 'login.zed.com', 'zed.co.uk', 'aaa.example'])
  assert.deepEqual(logins[0].similarSites, ['login.zed.com', 'zed.co.uk'])
  assert.equal(plan().import.length, 5, 'nothing is merged')
  write('google.csv', `${read('google.csv')}t,https://n.example/,bob,SECRET-n,\n`)
  assert.equal(ws.load().state.marks['zed.co.uk'], 'Money', 'marks survive a new export')
})

test('own spreadsheet: columns by letter, without showing what is in it', async () => {
  write('notes.csv', 'Where,Pass,Login\nNetflix,SECRET-n,bob\nshop.example,SECRET-s,bob\n')
  assert.throws(() => ws.load(), /columns/)
  const out = await run('columns')
  assert.match(out, /3 rows and 3 columns/)
  assert.doesNotMatch(out, /Netflix|Where|bob/)
  const good = { header: 'yes', site: 'A', username: 'c', password: '2' }
  for (const bad of [{ header: 'x' }, { site: 'D' }, { site: undefined }, { username: 'B' }, { password: '0' }]) await assert.rejects(run('columns', { ...good, ...bad }), /different column/)
  await run('columns', good)
  assert.ok(refs(plan().import).includes('notes:2'))
  assert.ok(refs(plan().hand).includes('notes:1'))
  await run('columns', { ...good, header: 'no' })
  assert.equal(ws.load().entries.filter((e) => e.source === 'notes').length, 3)
  fs.rmSync(ws.file('notes.csv'))
  assert.match(await run('columns'), /every file are known/)
})

test('private page', async () => {
  write('apple.csv', `${APPLE}t,https://<b>evil.example/,"<img src=x onerror=alert(1)>",SECRET-x,,\n`)
  await run('scan')
  const copied = []
  const sites = []
  let entry
  const log = console.log
  const lines = []
  console.log = (l) => lines.push(l)
  const done = servePage(ws, { browse: (u) => (entry = u), browseSite: (u) => (sites.push(u), 'private'), copy: (p) => copied.push(p) })
  while (!entry) await new Promise((r) => setTimeout(r, 5))
  console.log = log
  const { origin, pathname } = new URL(entry)
  assert.ok(!lines.join().includes(pathname.slice(1)), 'the address is not printed')

  assert.equal((await fetch(origin)).status, 403)
  const opened = await fetch(entry, { redirect: 'manual' })
  assert.equal(opened.status, 303)
  assert.equal((await fetch(entry, { redirect: 'manual' })).status, 403, 'the first address works once')
  const base = origin + opened.headers.get('location')
  const wrongHost = await new Promise((resolve) => http.get(base, { headers: { host: 'evil.example' } }, (r) => resolve(r.statusCode)))
  assert.equal(wrongHost, 403)

  const post = async (fields, headers = { origin }) => {
    const res = await fetch(`${base}do`, { method: 'POST', headers, body: new URLSearchParams(fields) })
    return { status: res.status, text: await res.text() }
  }
  const page = await fetch(base)
  assert.match(page.headers.get('content-security-policy'), /default-src 'none'/)
  const html = await page.text()
  assert.match(html, /conflict\.example[^]+Password 2, saved in google/)
  assert.doesNotMatch(html, /SECRET/)
  const all = await (await fetch(`${base}?all=1`)).text()
  assert.doesNotMatch(all, /<img|<b>|SECRET/)

  const number = numberOf('conflict.example')
  const use = { action: 'decide', number, answer: 'use', password: 2 }
  for (const headers of [{}, { origin: 'http://evil.example' }, { origin: 'null' }]) assert.equal((await post(use, headers)).status, 403)
  assert.deepEqual(ws.state().decisions, {})
  await post({ action: 'copy', number, password: 2 })
  assert.deepEqual(copied, ['SECRET-new'])
  assert.match((await post({ action: 'open', number })).text, /private window/)
  assert.deepEqual(sites, ['https://conflict.example/'])
  assert.match((await post({ action: 'decide', number, answer: 'drop' })).text, /--yes|Ask the user/)
  assert.match((await post(use)).text, /Steps for you[^]+conflict\.example/)
  assert.deepEqual(ws.state().decisions[JSON.stringify(['conflict.example', 'bob'])], { use: 'google:4' })
  await post({ action: 'done', id: `update-${number}` })
  assert.deepEqual(ws.state().done, [`update-${number}`])
  assert.match((await post({ action: 'stop' })).text, /Finished/)
  await done
})

test('private windows: the usual browser, another one, or none', () => {
  const url = 'https://x.example/'
  const command = (options) => privateCommand(url, { platform: 'darwin', ...options })
  assert.deepEqual(command({ usual: '/Applications/Brave Browser.app', installed: ['Google Chrome', 'Brave Browser'] }), ['/usr/bin/open', '-na', 'Brave Browser', '--args', '--incognito', '--new-window', url])
  assert.deepEqual(command({ usual: '/Applications/Safari.app', installed: ['Firefox'] }), ['/usr/bin/open', '-na', 'Firefox', '--args', '-private-window', url])
  assert.equal(command({ usual: '/Applications/Safari.app' }), null)
  assert.equal(privateCommand(url, { platform: 'linux' }), null)
})

test('trust one place, and answer several logins at once', async () => {
  const rows = (list) => list.map(([site, user, password]) => `t,https://${site}/,${user},SECRET-${password},`).join('\n')
  write('apple.csv', `Title,URL,Username,Password,Notes,OTPAuth\n${rows([['a.example', 'bob', 1], ['b.example', 'bob', 1], ['gone.example', 'bob', 1], ['mybank.example', 'bob', 1]]).replaceAll(/$/gm, ',')}\n`)
  write('google.csv', `name,url,username,password,note\n${rows([['a.example', 'bob', 2], ['b.example', 'bob', 2], ['b.example', 'bob', 3], ['gone.example', 'bob', 2], ['old1.example', 'bob', 4], ['old2.example', 'bob', 4], ['oldbank.example', 'bob', 5], ['other.example', 'eve', 6]])}\n`)
  await run('scan')
  const state = ws.state()
  state.dead = ['gone.example']
  ws.save(state)
  await assert.rejects(run('trust', { args: ['nope'] }), /No logins come from/)
  assert.match(await run('trust', { args: ['google'] }), /Saved for 1 logins\. 2 still/, 'two passwords in google for b.example, and gone.example is asked')
  await decide(numberOf('a.example'), 'undo')
  assert.match(await run('trust', { args: ['apple'] }), /Saved for 2 logins\. 1 still/)
  assert.deepEqual(plan().undecided.map((g) => g.host), ['gone.example'])

  const old = await json('next', { onlyIn: 'google', limit: '25' })
  assert.deepEqual(old.logins.map((l) => l.site), ['oldbank.example', 'old1.example', 'old2.example', 'other.example'])
  await assert.rejects(json('next', { onlyIn: 'nope' }), /No logins come from/)
  await assert.rejects(json('next', { limit: '0' }), /--limit/)

  const several = [numberOf('old1.example'), numberOf('old2.example')].join(',')
  await assert.rejects(decide(several, 'drop'), /--yes/)
  await assert.rejects(decide(`${several},999`, 'drop', '--yes'), /no login/)
  assert.equal(Object.values(ws.state().decisions).filter((d) => d === 'drop').length, 0, 'all or nothing')
  assert.match(await decide(several, 'drop', '--yes'), /Saved for 2 logins/)
  assert.deepEqual(plan().import.map((e) => e.host).sort(), ['oldbank.example', 'other.example'])

  const { related } = await json('related', { args: [numberOf('oldbank.example')] })
  assert.equal(related[0].site, 'mybank.example', 'the same kind comes first')
  assert.ok(!related.some((r) => r.site === 'other.example'))
  await assert.rejects(run('related', { args: ['1'] }), /Ask the user first/)
})

test('another password in the same manager is never called a copy to delete', async () => {
  write('apple.csv', 'Title,URL,Username,Password,Notes,OTPAuth\nA,https://a.example/,bob,SECRET-1,,\nA,https://a.example/,bob,SECRET-1,,\nShared,https://a.example/,bob,SECRET-2,,\n')
  write('google.csv', 'name,url,username,password,note\n')
  await run('scan')
  await decide(numberOf('a.example'), 'use', '1')
  assert.deepEqual([refs(plan().delete), refs(plan().differs)], [['apple:2'], ['apple:3']])
  const state = ws.state()
  state.verified = true
  ws.save(state)
  const { steps } = await json('steps')
  assert.deepEqual(steps.map((s) => s.id.split('-')[0]), ['differs', 'delete'])
  for (const s of steps) assert.match(s.do, /more than one website[^]+shared group/)
  assert.match(steps[1].do, /^Optional/)
  state.decisions[ws.load().groups[0].key] = 'drop'
  ws.save(state)
  assert.match((await json('steps')).steps[0].do, /^You chose not to keep/)
})

test('browser extensions get a name', async () => {
  const known = makeEntry({ url: 'chrome-extension://nkbihfbeogaeaoehlefnkodbefgpgknn/', username: 'bob' })
  assert.match(known.label, /^MetaMask \(browser extension\)/)
  write('google.csv', `name,url,username,password,note\nx,chrome-extension://${'abcd'.repeat(8)}/,bob,SECRET-1,\n`)
  await run('scan')
  const { steps } = await json('steps', { limit: '25' })
  assert.ok(steps.some((s) => s.site === 'Browser extension abcd...' && s.id.startsWith('hand')))
})
