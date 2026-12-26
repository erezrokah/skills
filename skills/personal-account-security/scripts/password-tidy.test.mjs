import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { beforeEach, afterEach, test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { Clipboard, Problem, Workspace, commands, deadHosts, formatCsv, makeEntry, makePlan, parseCsv, siteUrl } from './password-tidy.mjs'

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
    await commands[name](ws, options)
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
  assert.throws(() => ws.load(), /doesn't look like/)
  fs.writeFileSync(ws.file('google.csv'), Buffer.from([0xff, 0xfe, 0x41]))
  assert.throws(() => ws.load(), /UTF-8/)
})

test('plan', () => {
  const p = plan()
  assert.deepEqual(refs(p.import), ['google:2'])
  assert.deepEqual(refs(p.delete), ['apple:2'])
  assert.deepEqual(refs(p.check), ['apple:5'])
  assert.deepEqual(refs(p.apps), ['google:5'])
  assert.deepEqual(p.undecided.map((g) => g.host), ['conflict.example'])
})

test('every login is accounted for, into either manager', () => {
  for (const to of ['apple', 'google']) {
    ws.save({ to, exports: '', decisions: {}, dead: [] })
    const { entries } = ws.load()
    const p = plan()
    const id = (e) => JSON.stringify([e.host, e.user, e.password])
    const covered = new Set([...entries.filter((e) => e.source === to), ...p.import, ...p.apps, ...p.undecided.flatMap((g) => g.entries)].map(id))
    assert.deepEqual(entries.filter((e) => !covered.has(id(e))), [])
  }
})

test('into google: apps are imported and lost verification codes are listed', async () => {
  ws.save({ to: 'google', exports: '', decisions: {}, dead: [] })
  assert.deepEqual(refs(plan().codes), ['apple:3'])
  assert.deepEqual(plan().apps, [])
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
  await run('review', { ask: answers('o', 'c2', 'zz', 'k9', 'c0', 'k2', 'd', 'no', 'd', 'yes'), clipboard, browse: (u) => opened.push(u) })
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
  await run('review', { ask: answers('c1', 'k2'), clipboard, browse: () => {} })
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

test('refuses pipes', () => {
  const script = fileURLToPath(new URL('./password-tidy.mjs', import.meta.url))
  assert.equal(spawnSync(process.execPath, [script, 'scan'], { input: '' }).status, 2)
})
