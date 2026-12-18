import assert from 'node:assert/strict'
import { test } from 'node:test'
import { builtInItems, createSearch, listedBundles } from '../src/client/search.ts'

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
