import assert from 'node:assert/strict'
import { test } from 'node:test'
import { builtInItems, createSearch, fuzzySource, listedBundles } from '../lib/client/search.js'
import { describeMatch } from '../lib/search-match.js'

const atlas = {
  name: '@company/toolkit', installed: true, enabled: false,
  meta: { title: { en: 'Toolkit', zh: '工具箱' } },
  rows: [
    { moduleName: '@company/toolkit', rowId: 'toolkit-root' },
    { moduleName: '@company/reload', rowId: 'local-restore', meta: {
      title: { en: 'Local Reload', zh: '本地重载' }, description: { zh: '从原始位置重新安装' },
    } },
    { moduleName: '@company/audit', rowId: 'audit-files', meta: { title: { zh: '本地审计', fr: 'Vérification' } } },
  ],
}
const simple = { name: 'other', description: 'Show local changes', installed: true, rows: [] }
const search = createSearch([simple, atlas], [{ id: 'shell', label: '终端' }], 'zh')
const titles = query => search(query).map(hit => hit.members.map(member => member.title))

test('blank input shows each destination once without enumerating members', () => {
  const all = search('　 ')
  assert.deepEqual(all.map(({ target }) => target.bundle?.name ?? target.item.id), ['shell', simple.name, atlas.name])
  assert.ok(all.every(({ members }) => members.length === 0))
  assert.deepEqual(search('toolkit-root')[0].members, [])
  assert.equal(search('工具箱')[0].target.bundle, atlas)
  assert.equal(search('shell')[0].target.item.label, '终端')
})

test('titles, descriptions, aliases and row identifiers match across locales', () => {
  for (const query of ['ＲＥＬＯＡＤ', '重新安装', '@company/reload', 'Local    重载', 'local-restore']) {
    assert.deepEqual(titles(query), [['本地重载']], query)
  }
  assert.deepEqual(titles('verification'), [['本地审计']])
  assert.deepEqual(titles('本地'), [['本地重载', '本地审计']])
  assert.deepEqual(search('local nonexistent'), [])
  assert.deepEqual(search('原安'), [])
})

test('the strongest member match beats weaker package descriptions', () => {
  assert.deepEqual(search('local').map(hit => hit.target.bundle.name), [atlas.name, simple.name])
})

test('explains ranked matches on packages, root IDs, members and registered settings without pooling sibling words', () => {
  const heading = (query, title) => describeMatch(search(query)[0].heading, title, '', fuzzySource)
  assert.deepEqual(heading('toolkit-root', '工具箱').reasons.map(r => r.text), ['toolkit-root'])
  assert.deepEqual(heading('toolkit', '工具箱').reasons.map(r => [r.language, r.kind]), [['en', 'title']])
  assert.deepEqual(heading('shell', '终端').reasons.map(r => r.text), ['shell'])
  assert.deepEqual(heading('verification', '工具箱').reasons, [])
  const translated = search('verification')[0].members[0]
  const detail = describeMatch(translated, translated.title)
  assert.deepEqual(detail.reasons, [{ language: 'fr', kind: 'title', text: 'Vérification', ranges: [{ start: 0, end: 12 }] }])
  const match = search('重新安装 ＲＥＬＯＡＤ')[0].members[0]
  const explanation = describeMatch(match, match.title, match.description)
  assert.deepEqual(explanation.description, [{ start: 5, end: 9 }])
  assert.deepEqual(explanation.reasons.map(r => [r.language, r.kind, r.text]), [['en', 'title', 'Local Reload']])
  assert.deepEqual(search('安装审计'), [])
})

test('describes aliases of standalone plugins and components, including split phrases and fuzzy translations', () => {
  const pin = { name: '@miorin/dsh-auto-pin-session', enabled: true, installed: true, rows: [],
    meta: { title: { zh: '入木三分', en: 'Instant Pin' }, description: { zh: '自动将新会话置顶' } } }
  const row = { rowId: 'undo', moduleName: '@miorin/dsh-session-rewind', meta: { title: { zh: '君子未言', en: 'Left Unsaid' } } }
  const find = createSearch([pin, { ...atlas, rows: [row] }], [], 'zh')
  const match = describeMatch(find('自动置顶')[0].heading, '入木三分', pin.meta.description.zh)
  assert.deepEqual(match.description, [{ start: 0, end: 2 }, { start: 6, end: 8 }])
  assert.deepEqual(match.reasons.map(r => [r.kind, r.text]), [['alias', '自动置顶']])
  assert.equal(find('新会话自动置顶')[0].target.bundle, pin)
  const member = find('撤回消息')[0].members[0]
  assert.equal(describeMatch(member, member.title).reasons[0].text, '撤回消息')
  const fuzzy = find('unsd')[0].members[0]
  const reason = describeMatch(fuzzy, fuzzy.title, '', fuzzySource).reasons[0]
  assert.equal(reason.language, 'en')
  assert.equal(reason.ranges.map(r => reason.text.slice(r.start, r.end)).join(''), 'Unsd')
})

test('different entries with the same display name stay separate under one result', () => {
  const rows = ['first', 'second'].map(rowId => ({
    rowId, moduleName: `@company/alias/${rowId}`, meta: { title: 'Alias' },
  }))
  const find = createSearch([{ ...atlas, rows }], [], 'en')
  assert.deepEqual(find('alias').map(hit => hit.members.map(member => member.rowId)), [['first', 'second']])
  assert.equal(find('second')[0].members[0].rowId, 'second')
})

test('a package subpath can be a component without duplicating the package root', () => {
  const row = { rowId: 'extra', moduleName: `${atlas.name}/extra`, meta: { title: 'Extra' } }
  const find = createSearch([{ ...atlas, rows: [atlas.rows[0], row] }], [], 'en')
  assert.deepEqual(find(atlas.name)[0].members.map(member => member.rowId), ['extra'])
})

test('only visible built-in settings get metadata from the system bundle', () => {
  const hidden = { name: '@deepseek-ai/dsh-base', rows: [
    { rowId: 'shell', meta: { title: { en: 'Terminal' }, description: { zh: '限制运行时长' } } },
    { rowId: 'private', meta: { title: 'hidden' } },
  ] }
  const items = builtInItems([{ id: 'shell', label: '终端' }], [hidden])
  const find = createSearch([], items, 'zh')
  assert.equal(find('terminal')[0].target.item.label, '终端')
  assert.equal(find('运行时长')[0].target.item.id, 'shell')
  assert.deepEqual(find('hidden'), [])
})

test('member information uses Atlas descriptions and distinguishes unavailable, off, enabled and failed entries', () => {
  const bundle = { ...atlas, rows: atlas.rows.map(row => ({ ...row, entryId: row.rowId })) }
  const members = entries => createSearch([bundle], [], 'zh', entries)('reload')[0].members
  assert.equal(members([])[0].description, '从原始位置重新安装')
  assert.equal(members([])[0].status, undefined)
  const entry = { entryId: 'local-restore', enabled: true }
  assert.equal(members([entry])[0].status, 'enabled')
  assert.equal(members([{ ...entry, enabled: false }])[0].status, 'off')
  assert.equal(members([{ ...entry, fiberPhase: 'failed' }])[0].status, 'failed')
})

test('visibility matches the Web plugin manager for disabled, restricted, active and broken packages', () => {
  const optional = { name: 'optional', official: true, listedByDefault: false, rows: [{ entryId: 'live' }] }
  const broken = { name: 'broken', error: 'load failed', rows: [] }
  const bundles = [atlas, optional, broken, { name: 'not-installed', rows: [] },
    { ...atlas, name: '@deepseek-ai/dsh-base' }, { ...atlas, name: '@deepseek-ai/dsh-office-frame-forwarding-bundle' }]
  assert.deepEqual(listedBundles(bundles, new Set()), [atlas, broken])
  assert.deepEqual(listedBundles(bundles, new Set(['live'])), [atlas, optional, broken])
})
