import assert from 'node:assert/strict'
import { test } from 'node:test'
import { HIDDEN_BUNDLES } from '@deepseek-ai/dsh-official-bundles'
import { builtInItems, createSearch, fuzzySource, listedBundles } from '../lib/client/search.js'
import { describeMatch } from '@miorin/dsh-plugin-manager-ui/search-match'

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
function allResults(...args) {
  const search = createSearch(...args)
  return query => search(query).results
}
const search = allResults([simple, atlas], [{ id: 'shell', label: '终端' }], 'zh')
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
  const find = allResults([pin, { ...atlas, rows: [row] }], [], 'zh')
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
  const find = allResults([{ ...atlas, rows }], [], 'en')
  assert.deepEqual(find('alias').map(hit => hit.members.map(member => member.rowId)), [['first', 'second']])
  assert.equal(find('second')[0].members[0].rowId, 'second')
})

test('a package subpath can be a component without duplicating the package root', () => {
  const row = { rowId: 'extra', moduleName: `${atlas.name}/extra`, meta: { title: 'Extra' } }
  const find = allResults([{ ...atlas, rows: [atlas.rows[0], row] }], [], 'en')
  assert.deepEqual(find(atlas.name)[0].members.map(member => member.rowId), ['extra'])
})

test('only visible built-in settings get metadata from the system bundle', () => {
  const hidden = { name: '@deepseek-ai/dsh-base', rows: [
    { rowId: 'shell', meta: { title: { en: 'Terminal' }, description: { zh: '限制运行时长' } } },
    { rowId: 'private', meta: { title: 'hidden' } },
  ] }
  const items = builtInItems([{ id: 'shell', label: '终端' }], [hidden])
  const find = allResults([], items, 'zh')
  assert.equal(find('terminal')[0].target.item.label, '终端')
  assert.equal(find('运行时长')[0].target.item.id, 'shell')
  assert.deepEqual(find('hidden'), [])
})

test('member information uses Atlas descriptions and distinguishes unavailable, off, enabled and failed entries', () => {
  const bundle = { ...atlas, enabled: true, rows: atlas.rows.map(row => ({ ...row, entryId: row.rowId })) }
  const members = entries => allResults([bundle], [], 'zh', entries)('reload')[0].members
  assert.equal(members([])[0].description, '从原始位置重新安装')
  assert.equal(members([])[0].state, undefined)
  const entry = { entryId: 'local-restore', enabled: true }
  assert.equal(members([entry])[0].state, 'enabled')
  assert.equal(members([{ ...entry, enabled: false }])[0].state, 'disabled')
  const failed = members([{ ...entry, fiberPhase: 'failed' }])[0]
  assert.equal(failed.failed, true)
  assert.equal(failed.state, 'enabled')
})

test('state filters respect native availability, including bundled tools and missing files', () => {
  const installed = { ...simple, enabled: true, availability: 'profile' }
  const supplied = { name: 'shipped', availability: 'installation', installed: false, official: true, enabled: false, rows: [] }
  const optional = { ...supplied, name: 'codex', availability: 'missing' }
  const damaged = { ...optional, name: 'lost-files', installed: true, error: 'missing' }
  const failed = { ...installed, name: 'failed', error: 'load failed' }
  const find = createSearch([installed, supplied, optional, damaged, failed], [{ id: 'shell', label: '终端' }], 'zh')
  const names = (filter, query = '') => find(query, filter).results.map(({ target }) => target.bundle?.name ?? target.item.id)
  assert.deepEqual(names('all'), ['shell', 'other', 'shipped', 'codex', 'lost-files', 'failed'])
  assert.deepEqual(names('enabled'), ['other', 'failed'])
  assert.deepEqual(names('disabled'), ['shipped'])
  assert.deepEqual(names('notInstalled', 'CODEX'), ['codex'])
  assert.deepEqual(names('notInstalled'), ['codex'])
  assert.deepEqual(names('disabled', '终端'), [])
})

test('Local covers linked directories and archives regardless of activation, and excludes other sources', () => {
  const linked = { ...atlas, source: 'link:/work/toolkit', availability: 'profile' }
  const bundles = [
    linked, { ...simple, name: 'archive', source: 'file:/tmp/plugin.tgz', enabled: true },
    { ...simple, name: 'windows', source: 'link:C:\\plugins\\example' },
    { ...simple, name: 'registry', source: 'registry@1.0.0' }, { ...simple, name: 'git', source: 'github:example/plugin' },
    { ...simple, name: 'url', source: 'https://example.org/plugin.tgz' }, { ...simple, name: 'unknown' },
    { ...simple, name: 'shipped', source: 'link:/dsh/shipped', availability: 'installation' },
    { ...simple, name: 'offered', source: 'link:/dsh/offered', installed: false, official: true, availability: 'missing' },
  ]
  const find = createSearch(bundles, [{ id: 'shell', label: '终端' }], 'zh')
  const names = query => find(query, 'local').results.map(({ target }) => target.bundle.name)
  assert.deepEqual(names(''), [linked.name, 'archive', 'windows'])
  assert.ok(find('', 'local').results.every(({ members }) => members.length === 0))
  assert.deepEqual(names('终端'), [])
  assert.deepEqual(names('registry'), [])
  // A source filter narrows packages without widening an exact package name to all of its members.
  for (const query of ['重新安装', linked.name]) {
    const [local] = find(query, 'local').results, [all] = find(query).results
    assert.deepEqual(local.members.map(member => member.rowId), all.members.map(member => member.rowId), query)
  }
  assert.equal(find('重新安装', 'local').incomplete, false)
})

test('filters matching children individually and retains only their parent as a navigation target', () => {
  const mixed = { ...atlas, enabled: true, rows: atlas.rows.map(row => ({ ...row, entryId: row.rowId })) }
  const entries = [{ entryId: 'audit-files', enabled: true }, { entryId: 'local-restore', enabled: false }]
  const find = createSearch([mixed], [], 'zh', entries)
  const members = (query, filter) => find(query, filter).results.map(hit => hit.members.map(m => m.rowId))
  assert.deepEqual(members('', 'all'), [[]])
  for (const keyword of ['', '本地', '工具箱', 'Toolkit', atlas.name]) {
    assert.deepEqual(members(keyword, 'disabled'), [['local-restore']], keyword)
    assert.deepEqual(members(keyword, 'enabled'), [['audit-files']], keyword)
  }
  assert.deepEqual(members('reload', 'enabled'), [])
  assert.deepEqual(members('审计', 'disabled'), [])
  assert.deepEqual(members('本地', 'notInstalled'), [])
  assert.deepEqual(members('工具', 'disabled'), [])
  assert.deepEqual(members('工具', 'enabled'), [[]])
  const [hit] = find('reload', 'disabled').results
  assert.equal(hit.target.bundle, mixed)
  assert.equal(hit.target.state, 'enabled')
  assert.equal(hit.members[0].state, 'disabled')
  assert.deepEqual(hit.heading.terms, [])
  assert.deepEqual(hit.members[0].terms, ['reload'])
  const off = createSearch([{ ...mixed, enabled: false }], [], 'zh', entries)
  assert.deepEqual(off('审计', 'enabled').results, [])
  assert.equal(off('审计', 'disabled').results[0].members[0].state, 'disabled')
  assert.equal(off('', 'disabled').results[0].members.length, 2)
})

test('only reports unknown switch states for matching members in activation filters', () => {
  const find = createSearch([{ ...atlas, enabled: true }], [], 'zh')
  for (const filter of ['enabled', 'disabled']) {
    assert.deepEqual(find('reload', filter), { results: [], incomplete: true })
    assert.equal(find('absent', filter).incomplete, false)
  }
  assert.equal(find('reload', 'all').results[0].members.length, 1)
  assert.equal(find('reload', 'all').incomplete, false)
  assert.deepEqual(find('reload', 'notInstalled'), { results: [], incomplete: false })
  assert.equal(createSearch([atlas], [], 'zh')('reload', 'disabled').incomplete, false)
})

test('visibility matches the Web plugin manager for disabled, restricted, active and broken packages', () => {
  const optional = { name: 'optional', official: true, listedByDefault: false, rows: [{ entryId: 'live' }] }
  const broken = { name: 'broken', error: 'load failed', rows: [] }
  const bundles = [atlas, optional, broken, { name: 'not-installed', rows: [] },
    { ...atlas, name: '@deepseek-ai/dsh-base' }, { ...atlas, name: '@deepseek-ai/dsh-office-frame-forwarding-bundle' }]
  assert.deepEqual(listedBundles(bundles, new Set()), [atlas, broken])
  assert.deepEqual(listedBundles(bundles, new Set(['live'])), [atlas, optional, broken])
})

test('Hidden only lists inventory entries named by DSH, independently of installation, visibility or activation', () => {
  const internal = [...HIDDEN_BUNDLES].map((name, i) => ({
    name, rows: [], listedByDefault: false, official: false, installed: i % 2 === 0,
    enabled: i % 3 === 0, availability: i % 3 === 2 ? 'missing' : 'installation',
  }))
  const others = [atlas, { ...atlas, name: '@deepseek-ai/dsh-base-tools' },
    { ...atlas, name: '@deepseek-ai/dsh-office-frame-forwarding-bundle' },
    { name: 'unlisted', listedByDefault: false, official: true, rows: [] }]
  const find = createSearch([...internal, ...others], [{ id: 'shell', label: 'Terminal' }], 'en')
  assert.deepEqual(find('', 'hidden').results.map(({ target }) => target.bundle), internal)
  for (const filter of ['all', 'enabled', 'disabled', 'notInstalled']) {
    assert.ok(find('', filter).results.every(({ target }) => !HIDDEN_BUNDLES.has(target.bundle?.name)))
  }
  assert.deepEqual(createSearch(others, [], 'en')('', 'hidden'), { results: [], incomplete: false })
  assert.deepEqual(find('Terminal', 'hidden').results, [])
})

test('hidden manifests retain their own rows, full module paths, aliases, translated metadata and unknown states', () => {
  const name = '@deepseek-ai/dsh-base'
  const rows = [
    { rowId: 'base-root', moduleName: name },
    { rowId: 'plain-one', moduleName: '@internal/parts/one', entryId: 'one' },
    { rowId: 'plain-two', moduleName: '@internal/parts/two', entryId: 'two' },
    { rowId: 'unnamed', moduleName: '', meta: { title: '  ' } },
    { rowId: 'shell', moduleName: 'built-in-shell', meta: { title: { en: 'Terminal', zh: '终端' } } },
    { ...atlas.rows[1], moduleName: '@miorin/dsh-session-rewind' },
  ]
  const hidden = { name, rows, enabled: true, meta: { title: { zh: '核心模块', en: 'Core Modules' } } }
  const items = builtInItems([{ id: 'shell', label: '运行命令' }], [hidden])
  const find = createSearch([hidden, simple], items, 'zh', [
    { entryId: 'one', enabled: true, fiberPhase: 'failed' }, { entryId: 'two', enabled: false },
  ])
  for (const query of ['', name, '核心模块', 'Core Modules']) {
    const { results, incomplete } = find(query, 'hidden')
    assert.equal(incomplete, false)
    assert.equal(results.length, 1)
    assert.equal(results[0].target.kind, 'hidden')
    assert.deepEqual(results[0].members.map(member => member.rowId), rows.map(row => row.rowId))
  }
  const members = find('', 'hidden').results[0].members
  assert.deepEqual(members.map(member => member.title), [name, '@internal/parts/one', '@internal/parts/two', 'unnamed', '终端', '本地重载'])
  assert.deepEqual(members.map(member => member.state), [undefined, 'enabled', 'disabled', undefined, undefined, undefined])
  assert.equal(members[1].phase, 'failed')
  for (const query of ['撤回消息', '重新安装', 'local-restore', 'Local Reload']) {
    assert.deepEqual(find(query, 'hidden').results[0].members.map(member => member.rowId), ['local-restore'])
    for (const filter of ['all', 'enabled', 'disabled', 'notInstalled']) {
      assert.deepEqual(find(query, filter), { results: [], incomplete: false })
    }
  }
  assert.deepEqual(find('Terminal', 'all').results.map(({ target }) => target.item.id), ['shell'])
  assert.deepEqual(find('Terminal', 'hidden').results[0].members.map(member => member.rowId), ['shell'])
  assert.deepEqual(find('Terminal', 'enabled').results, [])
})

test('a package-only hidden hit lets the reader inspect its contents without widening member matches', () => {
  const desktop = { name: '@deepseek-ai/dsh-desktop-host', enabled: true, rows: [
    { rowId: 'remote-config', moduleName: '@deepseek-ai/dsh-remote-config' },
    { rowId: 'extra', moduleName: 'other' },
  ] }
  const find = createSearch([desktop, { ...desktop, name: 'desktop-host-tools', installed: true }], [], 'en')
  const inspect = (query, filter = 'hidden') => find(query, filter).results[0].members.map(member => member.rowId)
  assert.deepEqual(inspect('desktop-host'), ['remote-config', 'extra'])
  assert.deepEqual(inspect('remote-config'), ['remote-config'])
  assert.deepEqual(inspect('deepseek'), ['remote-config'])
  assert.deepEqual(inspect('desktop-host', 'enabled'), [])
})

test('retired activity collector names match activity hub in catalog mode and its subplugin rows when installed', () => {
  const catalogEntry = {
    name: '@miorin/dsh-activity-hub',
    title: '侧栏中控台',
    description: 'Unify activity sources in the sidebar.',
    keywords: [],
    installed: false,
  }
  const catalogFind = allResults([], [], 'zh', [], [catalogEntry])
  for (const query of ['dsh-approval-inbox', '提问收件箱', '后台进程']) {
    const hits = catalogFind(query)
    assert.equal(hits.length, 1, query)
    assert.equal(hits[0].target.kind, 'catalog', query)
    assert.equal(hits[0].target.catalog.name, '@miorin/dsh-activity-hub', query)
  }
  const hubBundle = {
    name: '@miorin/dsh-activity-hub',
    installed: true,
    enabled: true,
    meta: { title: { zh: '侧栏中控台', en: 'Activity hub' } },
    rows: [
      { rowId: 'root', moduleName: '@miorin/dsh-activity-hub' },
      { rowId: 'background-jobs', moduleName: '@miorin/dsh-activity-hub/background-jobs', meta: { title: { zh: '后台任务' } } },
      { rowId: 'approval', moduleName: '@miorin/dsh-activity-hub/approval', meta: { title: { zh: '工具审批' } } },
      { rowId: 'question', moduleName: '@miorin/dsh-activity-hub/question', meta: { title: { zh: '提问与计划' } } },
    ],
  }
  const installedFind = allResults([hubBundle], [], 'zh')
  assert.deepEqual(installedFind('dsh-approval-inbox')[0].members.map(m => m.rowId), ['approval'])
  assert.deepEqual(installedFind('提问收件箱')[0].members.map(m => m.rowId), ['question'])
  assert.deepEqual(installedFind('后台进程')[0].members.map(m => m.rowId), ['background-jobs'])
})
