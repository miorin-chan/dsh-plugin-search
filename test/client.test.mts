import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  assertEightLocaleParity,
  createTestContext,
  loadClientBundle,
} from '@miorin/dsh-plugin-test-kit'
import { createElement } from 'react'
import { act, create } from 'react-test-renderer'

const id = 'dsh-plugin-search'
globalThis.IS_REACT_ACT_ENVIRONMENT = true
const bundle = loadClientBundle(new URL('../client.js', import.meta.url), {
  expectedId: '@miorin/dsh-plugin-search',
  primitives: new Proxy({ Button: 'button', Input: 'input', Tag: 'span', Switch: 'switch', StateDot: 'dot', Toast: 'toast',
    Modal: 'modal', Tooltip: ({ children }) => children },
    { get: (obj, key) => obj[key] ?? 'svg' }),
})
const plugin = bundle.plugin

const pkg = { name: 'plugin-tools', installed: true, enabled: true, rows: [
  { rowId: 'restore-local', moduleName: 'local-reload', meta: { title: { zh: '重装本地插件', en: 'Local reload' } } },
] }
const success = (...value) => ({ ok: true, value })

function setup(t, read = () => success(pkg), readRows = async () => success(), writes = {}) {
  const listeners = new Map()
  const opened = []
  let tree
  let reads = 0
  function subscribeRemote(key, fn) {
    assert.ok(!listeners.has(key))
    listeners.set(key, fn)
    return () => listeners.delete(key)
  }
  const ctx = createTestContext({
    activeLocale: 'zh',
    services: {
      remote: { $on: subscribeRemote, pluginManager: { listBundles: () => read(++reads), listPlugins: readRows, ...writes } },
      pluginNavigation: { openItem(itemId) { opened.push(['item', itemId]) }, openBundle(name) { opened.push(['bundle', name]) } },
    },
  })
  const originalBind = ctx.locale.bind
  ctx.locale.bind = ns => ns === id
    ? originalBind(ns)
    : (key, params) => [key, params?.name, params?.reason].filter(Boolean).join(' ')
  const originalProvide = ctx.provide
  ctx.provide = (name, service) => {
    assert.equal(name, 'atlasPluginSearch')
    assert.deepEqual(Object.keys(service), ['Engine'])
    originalProvide(name, service)
    ctx.effect(() => () => ctx.removeService(name))
  }
  ctx.slots.register({ name: 'plugins.item', id: 'shell', label: () => '运行命令' }, () => null)
  plugin.apply(ctx)
  const detailEntry = ctx.slots.require('plugins.detail.section')
  assert.deepEqual(detailEntry.options, { name: 'plugins.detail.section', id: bundle.id })
  const detail = detailEntry.component
  const Engine = ctx.get('atlasPluginSearch')?.Engine
  assert.equal(typeof detail, 'function')
  assert.equal(typeof Engine, 'function')
  const labels = ctx.locale.getNamespace(id)
  assertEightLocaleParity(labels)
  for (const locale of Object.values(labels)) {
    for (const key of ['local', 'noLocalResults', 'uninstallChanged', 'hidden', 'hiddenHint', 'noHiddenResults', 'bundleMembers']) assert.ok(locale[key].trim())
  }
  assert.equal(reads, 0)
  const render = async (allowed = true, rowsAllowed = allowed, bundleWrite = allowed, rowWrite = rowsAllowed, remove = allowed, embed) => act(async () => {
    const view = createElement(embed ? Engine : detail, {
      ...(embed ? { ...embed, openPackage: name => opened.push(['native', name]), openDiscovery: name => opened.push(['discovery', name]) }
        : { subject: { kind: 'bundle', pkg: { name: bundle.id } } }),
      useRemoteAccess: endpoint => ({
        'pluginManager/listBundles': allowed, 'pluginManager/listPlugins': rowsAllowed,
        'pluginManager/setBundleEnabled': bundleWrite, 'pluginManager/setPluginEnabled': rowWrite,
        'pluginManager/removeBundle': remove,
      })[endpoint] ?? false,
    })
    if (tree) tree.update(view)
    else tree = create(view)
  })
  // Universe owns the field and the filters. This host does the same with the smallest possible page.
  let asked, answer
  const host = (catalog, busy, allowed) => render(allowed, allowed, allowed, allowed, allowed, {
    ...asked, catalog, busy, offer: name => createElement('i', {}, name), field: { current: null }, clear: () => { asked.query = '' },
    children(value) {
      answer = value
      return createElement('main', {}, value.results ?? createElement('p', { className: 'daily' },
        [...new Map(catalog.map(entry => [entry.name, entry])).values()].map(entry => createElement('b', { key: entry.name, id: entry.name }, value.control?.(entry.name, entry.title)))))
    },
  })
  const input = () => tree.root.findByType('input').props
  const filter = value => tree.root.findByProps({ 'data-search-filter': value }).props
  const unmount = async () => act(async () => { tree?.unmount(); tree = undefined })
  t.after(async () => {
    await unmount()
    assert.equal(listeners.size, 0)
    await ctx.dispose()
    assert.equal(ctx.slots.entries('plugins.detail.section').length, 0)
    assert.equal(ctx.get('atlasPluginSearch'), undefined)
    assert.equal(ctx.locale.getNamespace(id), undefined)
    ctx.assertClean()
  })
  const page = {
    render, unmount, input, opened, listeners, detail,
    emit: event => ctx.emit(event),
    eventListenerCount: () => ctx.eventListenerCount,
    reads: () => reads,
    async embed(catalog, busy = false, allowed = true) {
      asked ??= { query: '', lead: 'series' }
      page.ask = async patch => { Object.assign(asked, patch); await host(catalog, busy, allowed); await host(catalog, busy, allowed) }
      await host(catalog, busy, allowed)
    },
    answer: () => answer,
    press: key => act(async () => answer.onKeyDown({ key, nativeEvent: {}, preventDefault() {}, stopPropagation() {} })),
    offers: () => tree.root.findAllByProps({ className: 'dps-offer' }),
    tags: () => tree.root.findAllByType('span').map(node => node.children.join('')),
    control: name => tree.root.findByProps({ id: name }),
    find: className => tree.root.findAllByProps({ className }),
    filter, select: value => act(async () => filter(value).onClick()),
    images: () => tree.root.findAllByType('img').map(node => node.props.src),
    switches: () => tree.root.findAllByType('switch').map(node => node.props),
    trash: () => tree.root.findAll(node => node.type === 'button' && node.props['data-plugin-uninstall']).map(node => node.props),
    dialog: () => tree.root.findByType('modal').props,
    confirm: () => act(async () => { dialogAction(tree.root.findByType('modal').props, 'primary').onClick() }),
    notice: () => tree.root.findAllByType('toast')[0]?.props.text,
    results: () => tree.root.findAll(node => Boolean(node.props['data-plugin-search-result'])).map(node => node.props),
    status: () => tree.root.findByProps({ role: 'status' }).children.join(''),
    retry: () => act(async () => tree.root.findByProps({ variant: 'outline' }).props.onClick()),
    type: value => act(async () => input().onChange({ currentTarget: { value } })),
    key: (key, isComposing = false) => act(async () => input().onKeyDown({
      key, nativeEvent: { isComposing }, preventDefault() {}, stopPropagation() {},
    })),
  }
  return page
}

const dialogAction = ({ footer }, variant) => footer.props.children.find(node => node.props.variant === variant).props

const catalog = [
  { name: pkg.name, title: '插件工具', description: '工具说明', keywords: ['工作流'], installed: true },
  { name: 'new-plugin', title: '新功能', description: '功能介绍', keywords: ['工作流', '跨窗口'], installed: false },
]

const found = page => page.results().map(row => row['data-plugin-search-result'])

test('only the search bundle detail hosts standalone search, and it remembers its own question', async t => {
  const page = setup(t)
  for (const subject of [{ kind: 'row', pkg: { name: bundle.id } }, { kind: 'item' }, { kind: 'bundle', pkg }]) {
    assert.equal(page.detail({ subject }), null)
  }
  await page.render()
  assert.equal(page.find('dsh-plugin-search')[0].props['data-mode'], 'standalone')
  assert.equal(page.input().placeholder, '搜索插件或包内成员')
  await page.type('reload')
  await page.select('enabled')
  await page.unmount()
  await page.embed(catalog)
  assert.equal(page.answer().results, undefined, 'Universe asks on its own behalf')
  await page.ask({ query: '跨窗口' })
  await page.unmount()
  await page.render()
  assert.equal(page.input().value, 'reload')
  assert.equal(page.filter('enabled')['aria-pressed'], true)
  assert.equal(page.find('dps-group').length, 0)
})

test('Universe keeps its list, with inline switches, until a query or a status applies', async t => {
  const page = setup(t)
  await page.embed(catalog)
  assert.equal(page.find('dsh-plugin-search').length, 0, 'no second field or results')
  assert.deepEqual(page.answer().states.map(item => item.id), ['all', 'enabled', 'disabled', 'notInstalled', 'local', 'hidden'])
  assert.equal(page.answer().states[1].label, '已启用')
  assert.equal(page.switches().length, 1)
  assert.equal(page.control(pkg.name).findAllByType('switch').length, 1)
  assert.equal(page.control('new-plugin').children.length, 0, 'nothing to switch before it is installed')
  await page.ask({ query: '   ' })
  assert.equal(page.answer().results, undefined)
  await page.ask({ state: 'notInstalled' })
  assert.equal(page.find('dsh-plugin-search')[0].props['data-mode'], 'universe')
  assert.deepEqual(found(page), ['new-plugin'])
  await page.ask({ state: 'no-such-status' })
  assert.equal(page.answer().results, undefined, 'an unknown status filters nothing')
  await page.ask({ query: '工作流', state: undefined })
  assert.equal(page.offers().length, 1, 'only the missing entry can be installed')
  assert.ok(!page.tags().includes('未安装'), 'the action already says it')
  assert.equal(page.reads(), 1, 'asking again needs no second inventory')
  await page.embed(catalog, false, false)
  assert.deepEqual(page.answer(), {}, 'without access Universe falls back to its own list')
})

test('a switch keeps its place while the inventory loads and disappears when it cannot be read', async t => {
  const pending = Promise.withResolvers()
  const page = setup(t, () => pending.promise)
  await page.embed(catalog)
  assert.equal(page.answer().control(pkg.name, '插件工具'), null)
  await act(async () => pending.resolve({ ok: false, error: 'failed' }))
  assert.equal(page.answer().control(pkg.name, '插件工具'), undefined)
})

test('a disabled local package offers the same removal in the list as in results', async t => {
  const page = setup(t, () => success(local))
  await page.embed([{ ...catalog[0], name: local.name }])
  assert.equal(page.trash().length, 1)
  await act(async () => page.trash()[0].onClick())
  assert.equal(page.dialog().open, true)
  await act(async () => page.dialog().onClose())
  await page.ask({ state: 'local' })
  assert.equal(page.trash().length, 1)
})

test('catalog keywords augment native packages and group unique results in keyboard order', async t => {
  const other = { ...pkg, name: 'external', description: '工作流' }
  const officialPkg = { ...pkg, name: '@deepseek-ai/dsh-timeline', official: true, description: '官方工作流' }
  const page = setup(t, () => success(other, pkg, officialPkg))
  await page.embed(catalog.map(entry => ({ ...entry, category: entry.installed ? '工具' : '窗口' })))
  await page.ask({ query: '工作流' })
  assert.deepEqual(page.find('dps-group').map(node => node.children[0]), ['模块化改良计划', 'DSH 官方插件', '其他插件'])
  assert.deepEqual(page.find('dps-groups')[0].props['data-columns'], '3')
  assert.deepEqual(found(page), [pkg.name, 'new-plugin', officialPkg.name, other.name])
  assert.equal(page.status(), '共 4 项')
  assert.equal(page.switches().length, 3)
  await page.press('Enter')
  await act(async () => page.results()[1].onClick())
  assert.deepEqual(page.opened.splice(0), [['native', pkg.name], ['discovery', 'new-plugin']])
  await page.ask({ lead: 'official' })
  assert.deepEqual(page.find('dps-group').map(node => node.children[0]), ['DSH 官方插件', '模块化改良计划', '其他插件'])
  assert.deepEqual(found(page), [officialPkg.name, pkg.name, 'new-plugin', other.name])
  await page.press('Enter')
  assert.deepEqual(page.opened.splice(0), [['native', officialPkg.name]])
  await page.ask({ lead: 'others' })
  assert.deepEqual(page.find('dps-group').map(node => node.children[0]), ['其他插件', '模块化改良计划', 'DSH 官方插件'])
  assert.deepEqual(found(page), [other.name, pkg.name, 'new-plugin', officialPkg.name], 'the group of the current view comes first')
  await page.press('Enter')
  assert.deepEqual(page.opened.splice(0), [['native', other.name]])
  await page.ask({ topic: '窗口' })
  assert.deepEqual(page.find('dps-groups')[0].props['data-columns'], undefined)
  assert.deepEqual(found(page), ['new-plugin'], 'other plugins have no category')
  await page.ask({ lead: 'series', topic: undefined, state: 'enabled' })
  assert.deepEqual(found(page), [pkg.name, officialPkg.name, other.name])
  await page.ask({ state: 'notInstalled' })
  assert.deepEqual(found(page), ['new-plugin'])
  assert.deepEqual(page.find('dps-group').map(node => node.children[0]), ['模块化改良计划', 'DSH 官方插件', '其他插件'])
  assert.equal(page.find('dps-col-empty').length, 2)
  assert.equal(page.find('dps-key').length, 1)
  assert.equal(page.find('dps-key')[0].parent.children[0], '模块化改良计划')
  await page.press('Enter')
  assert.deepEqual(page.opened.splice(0), [['discovery', 'new-plugin']])
  await page.ask({ lead: 'others', state: 'notInstalled' })
  assert.equal(page.find('dps-key').length, 1)
  assert.equal(page.find('dps-key')[0].parent.children[0], '模块化改良计划', 'empty leading column does not steal the Enter hint')
  await page.ask({ lead: 'series', state: undefined, query: '运行命令' })
  assert.deepEqual(found(page), ['item:shell'])
  assert.equal(page.find('dps-group')[1].findByProps({ className: 'dps-count' }).children[0], '1', 'built-in items belong to Official DSH plugins')
  assert.equal(page.find('dps-key').length, 1)
  assert.equal(page.find('dps-key')[0].parent.children[0], 'DSH 官方插件')
  for (const state of ['local', 'hidden']) {
    await page.ask({ query: '工作流', state })
    assert.deepEqual(found(page), [])
  }
})

test('Universe can flag both catalog and other packages independently of the row and its actions', async t => {
  const other = { ...pkg, name: '@miorin/dsh-file-based-context-continuation', meta: { title: { zh: '工作流记录' } } }
  const page = setup(t, () => success(pkg, other, { ...pkg, name: '@deepseek-ai/dsh-base' }))
  await page.embed(catalog)
  const workflowBadge = (name, title) => name === pkg.name ? null : createElement('button', { title }, name)
  const packageTag = name => name === other.name ? null : createElement('span', { className: 'status-tag' }, name)
  await page.ask({ query: '工作流', workflowBadge, packageTag })
  assert.deepEqual(page.find('status-tag').map(tag => {
    assert.equal(tag.parent.props.className, 'dps-heading')
    return tag.children[0]
  }), [pkg.name, 'new-plugin'])
  const badges = page.find('dps-workflow')
  assert.deepEqual(badges.map(badge => {
    const button = badge.findByType('button')
    assert.equal(badge.parent.props.className, 'dps-parent')
    assert.ok(badge.parent.children[1] === badge, 'after the open button and before install or switch')
    return [button.children[0], button.props.title]
  }), [['new-plugin', '新功能'], [other.name, '工作流记录']])
  await page.ask({ query: '运行命令' })
  assert.deepEqual(found(page), ['item:shell'])
  assert.equal(page.find('dps-workflow').length, 0)
  assert.equal(page.find('status-tag').length, 0)
  await page.ask({ query: '', state: 'hidden' })
  assert.ok(page.find('dps-static').length > 0)
  assert.equal(page.find('dps-workflow').length, 0)
  assert.equal(page.find('status-tag').length, 0)
})

test('matching a visible package tag in any language leaves only actual aliases as evidence', async t => {
  const page = setup(t, () => success())
  await page.embed([{ ...catalog[1], tagLabels: ['实验性', 'Experimental'] }])
  const packageTag = () => createElement('span', { className: 'status-tag' }, '实验性')
  await page.ask({ query: '实验性', packageTag })
  assert.deepEqual(found(page), ['new-plugin'])
  assert.equal(page.find('status-tag').length, 1)
  assert.equal(page.find('dsh-search-reason').length, 0)
  await page.ask({ query: 'Experimental 跨窗口' })
  assert.deepEqual(found(page), ['new-plugin'])
  assert.deepEqual(page.find('dsh-search-reason').map(note => note.findByType('mark').children.join('')), ['跨窗口'])
})

test('a package unfolds beneath its result where Universe can show it, and its components still open the details', async t => {
  const other = { ...pkg, name: 'external', description: '工作流', rows: [{ rowId: 'one', moduleName: 'one', meta: { title: { zh: '工作流组件' } } }] }
  const page = setup(t, () => success(pkg, other))
  const toggled = [], open = new Set([other.name])
  const unfold = name => name === pkg.name ? undefined : {
    expanded: open.has(name), toggle: () => toggled.push(name), body: createElement('section', { id: `body-${name}` }),
  }
  await page.embed(catalog)
  await page.ask({ query: '工作流', unfold })
  const row = name => page.results().find(item => item['data-plugin-search-result'] === name)
  assert.deepEqual([pkg.name, 'new-plugin', other.name].map(name => row(name)['aria-expanded']), [undefined, undefined, true])
  assert.equal(page.find('dps-inside').length, 1, 'neither a package without settings here nor a missing one')
  assert.equal(page.find('dps-inside')[0].findAllByProps({ id: `body-${other.name}` }).length, 1)
  await act(async () => row(other.name).onClick())
  await act(async () => page.find('dps-member')[0].findByType('button').props.onClick())
  assert.deepEqual([toggled.splice(0), page.opened.splice(0)], [[other.name], [['native', other.name]]])

  await page.ask({ lead: 'others' })
  await page.press('Enter')
  assert.deepEqual([toggled.splice(0), page.opened], [[other.name], []])
  await page.ask({ lead: 'series' })
  await page.press('Enter')
  assert.deepEqual([toggled, page.opened.splice(0)], [[], [['native', pkg.name]]], 'the details stand in')
  await page.ask({ query: '', state: 'hidden' })
  assert.equal(page.find('dps-inside').length, 0)
})

test('repeated catalog entries still produce unique results', async t => {
  const page = setup(t)
  await page.embed([...catalog, ...catalog])
  await page.ask({ query: '工作流' })
  assert.deepEqual(found(page), [pkg.name, 'new-plugin'])
})

test('the embedded search includes localized categories and suggestions, even with a native package', async t => {
  const page = setup(t)
  await page.embed(catalog.map(entry => ({ ...entry, keywords: [...entry.keywords, '侧栏工具', '找回昨天的对话'] })))
  await page.ask({ query: '侧栏工具' })
  assert.deepEqual(found(page), [pkg.name, 'new-plugin'])
  await page.ask({ query: '昨天的对话 工作流' })
  assert.deepEqual(found(page), [pkg.name, 'new-plugin'])
  await page.ask({ state: 'notInstalled' })
  assert.deepEqual(found(page), ['new-plugin'])
  await page.ask({ query: '其他分类' })
  assert.deepEqual(found(page), [])
})

test('a catalog icon fills in only where the native list has none', async t => {
  const offline = 'data:image/svg+xml,catalog'
  const native = { ...pkg, meta: { icon: 'native.svg' } }
  const shown = async (item, icon) => {
    const page = setup(t, () => success(item))
    await page.embed(catalog.map(entry => ({ ...entry, icon })))
    await page.ask({ query: '工作流' })
    return page.images()
  }
  assert.deepEqual(await shown(native, offline), ['native.svg', offline])
  assert.deepEqual(await shown(pkg, offline), [offline, offline])
  assert.deepEqual(await shown(pkg), [])
})

test('a native missing package and a catalog hit use one discovery action until installed', async t => {
  const missing = { name: 'new-plugin', official: true, installed: false, enabled: false, availability: 'missing', rows: [] }
  let current = missing
  const page = setup(t, () => success(current))
  await page.embed(catalog)
  await page.ask({ query: '跨窗口' })
  assert.equal(page.results().length, 1)
  assert.equal(page.switches().length, 0)
  await page.press('Enter')
  current = { ...missing, installed: true, enabled: true, availability: 'profile' }
  await act(async () => page.listeners.get('plugin-manager/changed')())
  assert.equal(page.results().length, 1)
  assert.equal(page.switches().length, 1)
  await page.press('Enter')
  assert.deepEqual(page.opened, [['discovery', 'new-plugin'], ['native', 'new-plugin']])
})

test('Universe maintenance blocks switches, removals, open confirmations and an in-flight uninstall precheck', async t => {
  const preflight = Promise.withResolvers()
  const calls = []
  const page = setup(t, n => n === 2 ? preflight.promise : success(local), async () => success(), {
    setBundleEnabled() { calls.push('toggle') }, removeBundle() { calls.push('remove') },
  })
  await page.embed(catalog, true)
  await page.ask({ state: 'local' })
  assert.equal(page.trash()[0].disabled, true)
  assert.equal(page.switches()[0].disabled, true)
  page.switches()[0].onChange(true)
  await act(async () => page.trash()[0].onClick())
  assert.equal(page.dialog().open, false)
  await page.embed(catalog)
  await act(async () => page.trash()[0].onClick())
  assert.equal(page.dialog().open, true)
  await page.embed(catalog, true)
  assert.equal(page.dialog().open, false)
  await page.embed(catalog)
  await act(async () => page.trash()[0].onClick())
  await page.confirm()
  await page.embed(catalog, true)
  await act(async () => preflight.resolve(success(local)))
  assert.match(page.notice(), /安装状态已变化/)
  assert.deepEqual(calls, [])
})

test('search stays local, opens native pages, preserves a query and ignores IME confirmation', async t => {
  const page = setup(t)
  await page.render()
  assert.equal(page.results().length, 2)
  await page.type('重装')
  assert.equal(page.results().length, 1)
  await page.key('Enter', true)
  assert.deepEqual(page.opened, [])
  await page.key('Enter')
  assert.deepEqual(page.opened, [['bundle', pkg.name]])
  assert.equal(page.reads(), 1)
  await page.unmount()
  assert.equal(page.listeners.size, 0)
  assert.equal(page.eventListenerCount(), 0)
  await page.render()
  assert.equal(page.input().value, '重装')
  await page.type('absent-entry')
  assert.match(page.status(), /没有找到/)
  await page.key('Enter')
  assert.equal(page.opened.length, 1)
  await page.key('Escape')
  assert.equal(page.input().value, '')
  await page.type('运行命令')
  page.results()[0].onClick()
  assert.deepEqual(page.opened[1], ['item', 'shell'])
})

test('top-level cards keep only artwork in the detail button and place switches beside it', async t => {
  const missing = { name: 'missing', official: true, installed: false, enabled: false, availability: 'missing', rows: [] }
  const page = setup(t, () => success(pkg, missing))
  await page.render()
  const cards = page.find('dps-parent')
  assert.equal(cards.length, 3)
  for (const card of cards) {
    const open = card.findByType('button')
    const art = open.findByProps({ className: 'dps-art' })
    assert.equal(open.findAllByType('svg').length, art.findAllByType('svg').length, open.props['data-plugin-search-result'])
    assert.equal(open.findAllByType('switch').length, 0)
    assert.equal(card.findAllByType('switch').length, open.props['data-plugin-search-result'] === pkg.name ? 1 : 0)
    open.props.onClick()
  }
  assert.deepEqual(page.opened, [['item', 'shell'], ['bundle', pkg.name], ['bundle', missing.name]])
})

test('keyboard focus reveals the whole card including a wrapped switch without moving it on pointer focus', async t => {
  const page = setup(t)
  await page.render()
  const result = page.results().find(button => button['data-plugin-search-result'] === pkg.name)
  const scrolls = []
  const card = { scrollIntoView: options => scrolls.push(options) }
  const focus = visible => result.onFocus({ currentTarget: {
    matches: selector => visible && selector === ':focus-visible', parentElement: card,
  } })
  focus(false)
  assert.deepEqual(scrolls, [])
  focus(true)
  assert.deepEqual(scrolls, [{ block: 'nearest' }])
  assert.deepEqual(page.opened, [])
})

test('identifies translations, aliases and IDs under the correct summary and clears stale evidence', async t => {
  const row = { moduleName: '@miorin/dsh-session-rewind', rowId: 'undo-old', meta: {
    title: { zh: '君子未言', en: 'Left Unsaid' },
    description: { zh: '退回消息，修改消息', en: 'Restore previous versions of a conversation' },
  } }
  const page = setup(t, () => success({ ...pkg, meta: { title: { zh: '会话', en: 'Conversations' } }, rows: [row] }))
  await page.render()
  const notes = () => page.find('dsh-search-reason')
  const marks = () => page.find('dsh-search-mark').map(node => node.children.join(''))
  await page.type('撤回消息')
  assert.ok(notes()[0].children.includes('别称'))
  assert.deepEqual(marks(), ['撤回消息'])
  await page.type('Unsaid 消息')
  assert.deepEqual(marks(), ['消息', '消息', 'Unsaid'])
  assert.ok(notes()[0].children.includes('英语 · 名称'))
  assert.equal(notes()[0].findByType('bdi').props.lang, 'en')
  await page.type('previous')
  assert.ok(notes()[0].children.includes('英语 · 功能说明'))
  assert.deepEqual(marks(), ['previous'])
  await page.type('undo-old')
  assert.ok(notes()[0].children.includes('标识'))
  assert.deepEqual(marks(), ['undo-old'])
  await page.type('Conversations')
  assert.deepEqual(marks(), ['Conversations'])
  assert.equal(page.find('dps-member').length, 0)
  await page.key('Escape')
  assert.deepEqual(marks(), [])
  assert.deepEqual(notes(), [])
  assert.equal(page.reads(), 1)
})

test('a denied list is never queried or retained after access is revoked', async t => {
  const page = setup(t)
  await page.render(false)
  assert.equal(page.reads(), 0)
  assert.match(page.status(), /无权查看/)
  await page.render()
  assert.equal(page.results().length, 2)
  await page.render(false)
  assert.equal(page.results().length, 0)
  assert.match(page.status(), /无权查看/)
  assert.equal(page.listeners.has('plugin-manager/changed'), false)
})

test('a denied or unavailable inventory never reports a guessed member status', async t => {
  const row = { ...pkg.rows[0], entryId: 'live' }
  let requests = 0
  const page = setup(t, () => success({ ...pkg, rows: [row] }), async () => {
    if (++requests === 1) throw new Error('offline')
    return success({ entryId: 'live', enabled: false })
  })
  const memberStatus = () => page.find('dps-member')[0].findAllByProps({ className: 'dsh-plugin-phase' })
    .map(node => node.children.at(-1))
  await page.render(true, false)
  await page.type('reload')
  assert.equal(requests, 0)
  assert.deepEqual(memberStatus(), [])
  assert.doesNotMatch(page.status(), /refreshError/)
  await page.render(true, true)
  assert.equal(requests, 1)
  assert.deepEqual(memberStatus(), [])
  assert.match(page.status(), /共 1 项 · refreshError/)
  await page.retry()
  assert.doesNotMatch(page.status(), /refreshError/)
  assert.equal(page.input().value, 'reload')
  assert.deepEqual(memberStatus(), ['partOff'])
  await page.render(true, false)
  assert.equal(requests, 2)
  assert.deepEqual(memberStatus(), [])
})

const managed = { ...pkg, availability: 'profile', rows: [{ ...pkg.rows[0], entryId: 'inventory-entry' }] }
const applied = { ok: true, value: { application: 'applied' } }

test('writes the live entry and the bundle separately, then refreshes the active search even without an event', async t => {
  let enabled = true, selected = true
  const calls = []
  const page = setup(t, () => success({ ...managed, enabled: selected }),
    async () => success({ entryId: 'inventory-entry', enabled, fiberPhase: 'active' }), {
      async setPluginEnabled(id, next) { calls.push(['row', id, next]); enabled = next; return applied },
      async setBundleEnabled(name, next) { calls.push(['bundle', name, next]); selected = next; return applied },
    })
  await page.render()
  await page.type('reload')
  await page.select('enabled')
  const [bundle, member] = page.switches()
  assert.equal(bundle.label, 'enableToggle plugin-tools')
  assert.equal(member.label, 'partToggle 重装本地插件')
  assert.equal(member.checked, true)
  assert.equal(page.find('dps-open').some(button => button.findAllByType('switch').length), false)
  await act(async () => member.onChange(false))
  assert.deepEqual(calls, [['row', 'inventory-entry', false]])
  assert.deepEqual(page.results(), [])
  assert.equal(page.input().value, 'reload')
  await page.select('disabled')
  assert.deepEqual(page.switches().map(toggle => toggle.checked), [true, false])
  await act(async () => page.switches()[0].onChange(false))
  assert.deepEqual(calls[1], ['bundle', managed.name, false])
  assert.deepEqual(page.switches().map(toggle => toggle.checked), [false])
  assert.equal(page.find('dsh-plugin-phase')[1].children.at(-1), 'partOff')
  assert.deepEqual(page.opened, [])
  page.find('dps-member')[0].findByType('button').props.onClick()
  assert.deepEqual(page.opened, [['bundle', managed.name]])
})

test('shows native fiber phases independently of the saved switch setting', async t => {
  let phase = 'active'
  const page = setup(t, () => success(managed), async () => success({
    entryId: 'inventory-entry', enabled: true, fiberPhase: phase, diagnostic: phase === 'failed' ? 'bad module' : undefined,
  }))
  await page.render()
  await page.type('reload')
  for (const [fiber, dot, text] of [
    ['active', 'done', 'rowPhaseActive'], ['pending', 'idle', 'rowPhasePending'], ['loading', 'ongoing', 'rowPhaseLoading'],
    ['failed', 'error', 'rowPhaseFailed'], ['unloading', 'ongoing', 'rowPhaseUnloading'], [null, 'idle', 'rowStateIdle'],
  ]) {
    phase = fiber
    await act(async () => page.listeners.get('plugin-manager/changed')())
    const state = page.find('dsh-plugin-phase')[1]
    assert.equal(state.findByType('dot').props.state, dot)
    assert.equal(state.children.at(-1), text)
    assert.equal(page.switches()[1].describedBy, state.props.id)
    assert.equal(page.switches()[1].checked, true)
    if (fiber === 'failed') assert.equal(state.props.title, 'bad module')
  }
})

test('independent endpoint permissions, Host locks and missing files prevent writes', async t => {
  const calls = []
  let bundle = managed
  let entry = { entryId: 'inventory-entry', enabled: true }
  const page = setup(t, () => success(bundle), async () => success(entry), {
    setBundleEnabled: (...args) => calls.push(args), setPluginEnabled: (...args) => calls.push(args),
  })
  await page.render(true, true, false, true)
  await page.type('reload')
  assert.deepEqual(page.switches().map(toggle => toggle.disabled), [true, false])
  assert.match(page.switches()[0].title, /无权/)
  page.switches()[0].onChange(false)
  await page.render(true, true, true, false)
  assert.deepEqual(page.switches().map(toggle => toggle.disabled), [false, true])
  page.switches()[1].onChange(false)
  bundle = { ...managed, readOnlyReason: 'management-required' }
  entry = { ...entry, readOnlyReason: 'unaddressable' }
  await page.render()
  await act(async () => page.emit('connection/reset'))
  assert.deepEqual(page.switches().map(toggle => toggle.title), ['reasonManagementRequired', 'reasonUnaddressable'])
  for (const toggle of page.switches()) { assert.ok(toggle.disabled); toggle.onChange(false) }
  bundle = { ...managed, error: { code: 'unsupported-platform' }, enabled: false }
  await act(async () => page.listeners.get('plugin-manager/changed')())
  assert.equal(page.switches()[0].title, 'reasonUnsupportedPlatform')
  page.switches()[0].onChange(true)
  await page.type('')
  for (const installed of [true, false]) {
    bundle = { ...managed, installed, official: true, availability: 'missing', installTarget: { spec: 'x' } }
    await act(async () => page.listeners.get('plugin-manager/changed')())
    assert.deepEqual(page.switches(), [])
  }
  assert.deepEqual(calls, [])
})

test('pending writes cannot repeat or change siblings, and refresh waits for the Host', async t => {
  const mutation = Promise.withResolvers(), readBack = Promise.withResolvers()
  let calls = 0
  const page = setup(t, n => n === 1 ? success(managed) : readBack.promise,
    async () => success({ entryId: 'inventory-entry', enabled: true }), {
      setPluginEnabled() { calls++; return mutation.promise }, setBundleEnabled() { calls++; return applied },
    })
  await page.render()
  await page.type('reload')
  await act(async () => {
    const [parent, member] = page.switches()
    member.onChange(false)
    member.onChange(false)
    parent.onChange(false)
  })
  assert.equal(calls, 1)
  assert.deepEqual(page.switches().map(toggle => toggle.disabled), [true, true])
  assert.equal(page.find('dsh-plugin-phase')[1].findByType('dot').props.state, 'ongoing')
  await act(async () => mutation.resolve(applied))
  assert.ok(page.switches()[1].disabled)
  await act(async () => readBack.resolve(success(managed)))
  assert.equal(page.switches()[1].disabled, false)
  assert.ok(page.switches()[1].checked)
})

test('refusals, lost replies, failures, overrides and restart notices keep the confirmed switch state', async t => {
  let response
  const page = setup(t, () => success(managed), async () => success({ entryId: 'inventory-entry', enabled: true }), {
    async setPluginEnabled() { if (response instanceof Error) throw response; return response },
  })
  await page.render()
  await page.type('reload')
  for (const [answer, message] of [
    [{ ok: false, error: { message: 'denied' } }, /failedRowDisable denied/],
    [new Error('offline'), /failedRowDisable offline/],
    [{ ok: true, value: { application: 'failed', error: { diagnostic: 'store unavailable' } } }, /failedRowDisable store unavailable/],
    [{ ok: true, value: { application: 'overridden' } }, /overriddenNotice 重装本地插件/],
    [{ ok: true, value: { application: 'restart-required', restartReason: 'no-hmr' } }, /restartNotice restartReasonNoHmr/],
    [{ ok: true, value: { application: 'cancelled' } }, /installCancelledShort/],
  ]) {
    response = answer
    await act(async () => page.switches()[1].onChange(false))
    assert.match(page.notice(), message)
    assert.equal(page.switches()[1].disabled, false)
    assert.ok(page.switches()[1].checked)
  }
  response = applied
  await act(async () => page.switches()[1].onChange(false))
  assert.equal(page.notice(), undefined)
})

test('filters without extra requests, remembers state through navigation and updates live switches', async t => {
  const optional = { name: 'on-demand', availability: 'missing', installed: false, official: true, enabled: false, rows: [] }
  let enabled = false
  let rowRequests = 0
  const page = setup(t, () => success({ ...pkg, rows: [{ ...pkg.rows[0], entryId: 'live' }] }, optional), async () => {
    rowRequests++
    return success({ entryId: 'live', enabled })
  })
  const pressed = () => ['all', 'enabled', 'disabled', 'notInstalled'].filter(value => page.filter(value)['aria-pressed'])
  const names = () => page.results().map(item => item['data-plugin-search-result'])
  await page.render()
  assert.deepEqual(pressed(), ['all'])
  assert.equal(page.find('dsh-search-filters')[0].props['aria-label'], '按插件状态筛选')
  await page.select('notInstalled')
  assert.deepEqual(names(), [optional.name])
  await page.key('Enter')
  assert.deepEqual(page.opened, [['bundle', optional.name]])
  await page.select('enabled')
  assert.deepEqual(names(), [pkg.name])
  assert.equal(page.find('dps-member').length, 0)
  await page.type('reload')
  assert.match(page.status(), /当前状态/)
  assert.deepEqual(names(), [])
  await page.select('disabled')
  assert.deepEqual(pressed(), ['disabled'])
  assert.equal(page.input().value, 'reload')
  assert.equal(page.find('dps-member').length, 1)
  assert.equal(page.find('dsh-search-mark')[0].children.join(''), 'reload')
  await page.key('Enter', true)
  assert.equal(page.opened.length, 1)
  await page.key('Enter')
  assert.deepEqual(page.opened[1], ['bundle', pkg.name])
  assert.equal(rowRequests, 1)
  assert.equal(page.reads(), 1)
  await page.unmount()
  await page.render()
  assert.deepEqual(pressed(), ['disabled'])
  assert.equal(page.input().value, 'reload')
  assert.deepEqual(names(), [pkg.name])
  enabled = true
  await act(async () => page.listeners.get('plugin-manager/changed')())
  assert.deepEqual(names(), [])
  await page.select('enabled')
  assert.deepEqual(names(), [pkg.name])
  await page.key('Escape')
  assert.equal(page.input().value, '')
  assert.deepEqual(pressed(), ['enabled'])
  assert.equal(page.find('dps-member').length, 1)
  await page.select('all')
  assert.deepEqual(names(), ['item:shell', pkg.name, optional.name])
  assert.equal(page.find('dps-member').length, 0)
})

test('partial inventory distinguishes denied access and retryable failure without losing known hits', async t => {
  const parent = { ...pkg, rows: [{ ...pkg.rows[0], entryId: 'live' }] }
  const off = { ...parent, name: 'off', enabled: false }
  let requests = 0
  const page = setup(t, () => success(parent, off), async () => {
    if (++requests === 1) throw new Error('connection lost')
    if (requests === 2) return { ok: false }
    return success({ entryId: 'live', enabled: false })
  })
  await page.render(true, false)
  await page.select('disabled')
  await page.type('reload')
  assert.equal(requests, 0)
  assert.match(page.status(), /共 1 项.*无法读取/)
  assert.equal(page.results()[0]['data-plugin-search-result'], 'off')
  await page.select('enabled')
  assert.match(page.status(), /^已隐藏.*无法读取.*「全部」可查看/)
  await page.select('all')
  assert.equal(page.find('dps-member').length, 2)
  assert.equal(page.input().value, 'reload')
  await page.select('notInstalled')
  assert.doesNotMatch(page.status(), /无法读取/)
  await page.select('disabled')
  await page.render(true, true)
  assert.match(page.status(), /无法读取/)
  await page.retry()
  assert.match(page.status(), /无法读取/)
  await page.retry()
  assert.equal(page.status(), '共 2 项')
  assert.equal(page.input().value, 'reload')
  assert.equal(page.filter('disabled')['aria-pressed'], true)
  await page.render(true, false)
  assert.match(page.status(), /共 1 项.*无法读取/)
  assert.equal(requests, 3)
})

test('previewing more matches keeps a single destination and highlights literal punctuation', async t => {
  const rows = Array.from({ length: 5 }, (_, i) => ({
    moduleName: `part-${i}`, rowId: String(i), meta: { title: `Tool [${i}]` },
  }))
  const page = setup(t, () => success({ ...pkg, rows }))
  await page.render()
  await page.type('Tool')
  assert.equal(page.results().length, 1)
  assert.equal(page.find('dps-member').length, 3)
  const more = () => page.find('dps-more')[0].props
  assert.equal(more()['aria-expanded'], false)
  await act(async () => more().onClick())
  assert.equal(page.find('dps-member').length, 5)
  assert.equal(more()['aria-expanded'], true)
  await page.type('Tool [')
  assert.equal(page.find('dps-member').length, 3)
  await page.type('Tool')
  assert.equal(more()['aria-expanded'], true)
  await act(async () => more().onClick())
  assert.equal(page.find('dps-member').length, 3)
  assert.deepEqual(page.opened, [])
  await page.type('[2]')
  assert.equal(page.find('dps-member').length, 1)
  assert.equal(page.find('dps-member')[0].findByType('mark').children.join(''), '[2]')
  assert.equal(page.find('dps-more').length, 0)
})

test('a refused or failed list can be retried without losing the query', async t => {
  const page = setup(t, i => i === 1 ? { ok: false } : i === 2 ? Promise.reject(new Error('offline')) : success(pkg))
  await page.render()
  assert.equal(page.status(), 'error')
  await page.type('reload')
  await page.retry()
  assert.equal(page.status(), 'error')
  await page.retry()
  assert.equal(page.results().length, 1)
  assert.equal(page.input().value, 'reload')
})

test('an old list never overwrites newer results after reconnection', async t => {
  const pending = Promise.withResolvers()
  const page = setup(t, i => i === 2 ? pending.promise : i === 3 ? success() : success(pkg))
  await page.render()
  await act(async () => { void page.listeners.get('plugin-manager/changed')() })
  await act(async () => page.emit('connection/reset'))
  await act(async () => pending.resolve(success(pkg)))
  assert.equal(page.reads(), 3)
  assert.deepEqual(page.results().map(row => row['data-plugin-search-result']), ['item:shell'])
})

test('Hidden is a searchable, expandable, read-only list even with full write access', async t => {
  const rows = [
    { rowId: 'shell', moduleName: 'internal-shell', entryId: 'shell-live', meta: { title: { zh: '终端', en: 'Terminal' } } },
    { rowId: 'tools', moduleName: '@internal/manager/tools', entryId: 'tools-live' },
    { rowId: 'other', moduleName: '@internal/manager/tools', entryId: 'other-live' },
    { rowId: 'plain', moduleName: 'plain', meta: { title: '' } },
    { rowId: 'last', moduleName: 'last', meta: { error: 'bad manifest' } },
  ]
  const hidden = { name: '@deepseek-ai/dsh-base', enabled: true, rows }
  const write = t.mock.fn()
  const page = setup(t, () => success(hidden, managed), async () => success(
    { entryId: 'shell-live', enabled: true, fiberPhase: 'active' },
    { entryId: 'tools-live', enabled: false },
    { entryId: 'other-live', enabled: true, fiberPhase: 'failed' },
  ), { setPluginEnabled: write, setBundleEnabled: write })
  await page.render()
  const filters = page.find('dsh-search-filters')[0].findAllByType('button')
  assert.deepEqual(filters.map(button => button.props['data-search-filter']), ['all', 'enabled', 'disabled', 'notInstalled', 'local', 'hidden'])
  assert.equal(page.filter('hidden').children, '已隐藏')
  assert.deepEqual(page.results().map(result => result['data-plugin-search-result']), ['item:shell', managed.name])
  await page.select('hidden')
  assert.equal(page.filter('hidden')['aria-pressed'], true)
  assert.match(page.status(), /共 1 项.*内部包仅供查看/)
  assert.deepEqual(page.find('dps-title').map(node => node.children.join('')), [hidden.name, '终端', rows[1].moduleName, rows[2].moduleName])
  assert.deepEqual(page.find('dps-identifier').map(node => node.children.join('')), ['internal-shell · shell', 'tools', 'other'])
  assert.deepEqual(page.find('dsh-plugin-phase').map(node => [node.props['data-phase'], node.children.at(-1)]), [
    ['done', '已启用'], ['done', 'rowPhaseActive'], ['idle', 'partOff'], ['error', 'rowPhaseFailed'],
  ])
  const checkStatic = () => {
    assert.deepEqual(page.results(), [])
    assert.deepEqual(page.switches(), [])
    assert.deepEqual(page.find('dps-open'), [])
    assert.deepEqual(page.find('dps-key'), [])
    for (const row of [...page.find('dps-parent'), ...page.find('dps-member')]) {
      assert.deepEqual(row.findAll(node => node.type === 'button' || node.type === 'a' || node.props.onClick
        || node.props.onKeyDown || node.props.tabIndex !== undefined || node.props.role === 'button'), [])
    }
  }
  checkStatic()
  const more = () => page.find('dps-more')[0].props
  assert.equal(more()['aria-label'], `再显示 2 个成员 · ${hidden.name}`)
  assert.equal(page.find('dps-match-count')[0].children.join(''), '包内成员 · 5')
  await act(async () => more().onClick())
  assert.equal(more()['aria-expanded'], true)
  assert.equal(more()['aria-label'], `versionsCollapse · ${hidden.name}`)
  assert.equal(page.find('dps-member').length, 5)
  checkStatic()
  await act(async () => more().onClick())
  assert.equal(page.find('dps-member').length, 3)
  await page.key('Enter')
  await page.type('Terminal')
  assert.deepEqual(page.find('dsh-search-mark').map(node => node.children.join('')), ['Terminal'])
  assert.equal(page.find('dps-member').length, 1)
  assert.equal(page.find('dps-match-count')[0].children.join(''), '匹配到 1 个成员')
  checkStatic()
  for (const key of ['ArrowDown', 'ArrowUp', 'Enter']) {
    page.input().onKeyDown({ key, nativeEvent: {}, preventDefault: () => assert.fail(`intercepted ${key}`) })
  }
  assert.deepEqual(page.opened, [])
  assert.equal(write.mock.callCount(), 0)
  await page.select('all')
  assert.equal(page.input().value, 'Terminal')
  await page.key('Enter')
  assert.deepEqual(page.opened, [['item', 'shell']])
  assert.equal(page.reads(), 1)
})

test('Hidden keeps unknown members during retries and never suggests All for an absent internal package', async t => {
  const hidden = { ...managed, name: '@deepseek-ai/dsh-web-app', listedByDefault: false, installed: false }
  let attempts = 0
  const page = setup(t, () => success(hidden), async () => ++attempts === 1 ? { ok: false }
    : success({ entryId: 'inventory-entry', enabled: true, fiberPhase: 'pending' }))
  await page.render(true, false)
  await page.type('reload')
  await page.select('hidden')
  assert.equal(page.find('dps-member').length, 1)
  assert.equal(page.find('dsh-plugin-phase').length, 1)
  assert.doesNotMatch(page.status(), /refreshError|无法读取/)
  await page.render(true, true)
  assert.match(page.status(), /refreshError/)
  await page.retry()
  assert.equal(page.input().value, 'reload')
  assert.equal(page.find('dsh-plugin-phase')[1].children.at(-1), 'rowPhasePending')
  assert.deepEqual(page.switches(), [])
  await page.type('absent-entry')
  assert.equal(page.status(), '没有匹配的隐藏包。')
  assert.deepEqual(page.find('dps-result'), [])
  await page.key('Escape')
  assert.equal(page.filter('hidden')['aria-pressed'], true)
  assert.equal(page.find('dps-member').length, 1)
  await page.render(false)
  assert.deepEqual(page.find('dps-result'), [])
  assert.match(page.status(), /无权查看/)
})

const local = { ...managed, name: 'linked', source: 'link:/work/linked', version: '1.0.0', removable: true, enabled: false }

test('Local lists linked bundles with a badge, keeps the query and survives a trip to the detail page', async t => {
  const registry = { ...managed, name: 'from-npm', source: 'from-npm@1.0.0' }
  const page = setup(t, () => success(local, registry))
  const names = () => page.results().map(item => item['data-plugin-search-result'])
  const badges = () => page.find('dps-heading').flatMap(node => node.findAll(child => child.props.tone === 'info'))
    .map(node => node.props.children)
  await page.render()
  assert.deepEqual(names(), ['item:shell', local.name, registry.name])
  assert.deepEqual(badges(), ['本地'])
  await page.select('local')
  assert.deepEqual(names(), [local.name])
  assert.equal(page.find('dps-member').length, 0)
  await page.type('reload')
  assert.equal(page.find('dps-member').length, 1)
  await page.key('Enter')
  assert.deepEqual(page.opened, [['bundle', local.name]])
  await page.unmount()
  await page.render()
  assert.equal(page.filter('local')['aria-pressed'], true)
  assert.deepEqual(names(), [local.name])
  await page.type('from-npm')
  assert.equal(page.status(), '没有匹配的本地插件。')
  assert.equal(page.reads(), 2)
})

test('only a disabled removable third-party bundle offers uninstall, and only with access', async t => {
  let bundles = []
  const page = setup(t, () => success(...bundles))
  const names = () => page.trash().map(button => button['data-plugin-uninstall'])
  bundles = [
    local, { ...local, name: 'from-npm', source: 'from-npm@1.0.0' }, { ...local, name: 'broken', error: { code: 'operation-error' } },
    { ...local, name: 'running', enabled: true }, { ...local, name: 'kept', removable: false },
    { ...local, name: 'locked', readOnlyReason: 'management-required' }, { ...local, name: 'shipped', official: true },
    { ...local, name: '@deepseek-ai/dsh-base' },
  ]
  await page.render()
  assert.deepEqual(names(), [local.name, 'from-npm', 'broken'])
  assert.equal(page.trash()[0]['aria-label'], 'uninstallLabel linked')
  await page.select('hidden')
  assert.deepEqual(names(), [])
  await page.select('disabled')
  assert.deepEqual(names(), [local.name, 'from-npm', 'broken'])
  await page.render(true, true, true, true, false)
  assert.deepEqual(names(), [])
  assert.equal(page.dialog().open, false)
})

test('uninstall waits for confirmation, locks other writes and keeps the query and filter', async t => {
  let bundles = [local, { ...local, name: 'sibling' }]
  const removal = Promise.withResolvers()
  const calls = []
  const page = setup(t, () => success(...bundles), async () => success(), {
    removeBundle(...args) { calls.push(args); return removal.promise },
    setBundleEnabled() { assert.fail('a switch wrote during removal') },
  })
  await page.render()
  await page.select('local')
  await page.type('reload')
  await act(async () => page.trash()[0].onClick())
  assert.equal(page.dialog().open, true)
  assert.equal(page.dialog().title, 'confirmUninstallTitle linked')
  await act(async () => dialogAction(page.dialog(), 'outline').onClick())
  assert.equal(page.dialog().open, false)
  assert.deepEqual(calls, [])
  await act(async () => page.trash()[0].onClick())
  const { onClick } = dialogAction(page.dialog(), 'primary')
  await act(async () => { onClick(); onClick() })
  assert.deepEqual(calls, [[local.name]])
  assert.equal(page.dialog().open, false)
  assert.deepEqual(page.trash().map(button => [button.disabled, button['aria-busy']]), [[true, true], [true, false]])
  assert.ok(page.switches().every(toggle => toggle.disabled))
  page.switches()[0].onChange(true)
  bundles = bundles.slice(1)
  await act(async () => removal.resolve(applied))
  assert.deepEqual(page.results().map(item => item['data-plugin-search-result']), ['sibling'])
  assert.deepEqual(page.trash().map(button => button.disabled), [false])
  assert.equal(page.notice(), undefined)
  assert.equal(page.input().value, 'reload')
  assert.equal(page.filter('local')['aria-pressed'], true)
  assert.deepEqual(page.opened, [])
})

test('a bundle enabled, relinked, updated or removed behind the dialog is left alone', async t => {
  for (const next of [{ enabled: true }, { source: 'link:/work/other' }, { version: '2.0.0' }, undefined]) {
    let bundles = [local]
    const page = setup(t, () => success(...bundles), async () => success(), { removeBundle: () => assert.fail('removed') })
    await page.render()
    await act(async () => page.trash()[0].onClick())
    bundles = next ? [{ ...local, ...next }] : []
    await page.confirm()
    assert.equal(page.notice(), 'linked · 安装状态已变化，请核对列表后重试。')
    assert.equal(page.results().length, next ? 2 : 1)
    await page.unmount()
  }
})

test('refused, failed, lost and pending-restart removals say so and keep the listed state', async t => {
  let response
  const page = setup(t, () => success(local), async () => success(), {
    async removeBundle() { if (response instanceof Error) throw response; return response },
  })
  await page.render()
  for (const [answer, message] of [
    [{ ok: false, error: { message: 'denied' } }, 'linked · failedUninstall denied'],
    [new Error('offline'), 'linked · failedUninstall offline'],
    [{ ok: true, value: { application: 'failed', error: { code: 'not-removable' } } }, 'linked · failedUninstall reasonNotRemovable'],
    [{ ok: true, value: { application: 'failed', error: { code: 'stop-profile' } } }, 'linked · failedUninstall reasonStopProfile'],
    [{ ok: true, value: { application: 'overridden' } }, 'overriddenNotice linked'],
    [{ ok: true, value: { application: 'restart-required', restartReason: 'no-hmr' } }, 'restartNotice restartReasonNoHmr'],
  ]) {
    response = answer
    await act(async () => page.trash()[0].onClick())
    await page.confirm()
    assert.equal(page.notice(), message)
    assert.equal(page.trash()[0].disabled, false)
  }
})
