import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { test } from 'node:test'
import { createElement } from 'react'
import { act, create } from 'react-test-renderer'

const load = createRequire(import.meta.url)
const id = 'dsh-plugin-search'
let registration
globalThis.IS_REACT_ACT_ENVIRONMENT = true
globalThis.window = { __ModuleLoader__: { load(entry) { registration = entry } } }
await import('../client.js')
assert.equal(registration.id, '@miorin/dsh-plugin-search')
const plugin = registration.factory(specifier => {
  if (specifier === '@deepseek-ai/dsh-client-ui-primitives') {
    return new Proxy({ Button: 'button', Input: 'input', Tag: 'span' }, { get: (obj, key) => obj[key] ?? 'svg' })
  }
  assert.ok(['react', 'react/jsx-runtime'].includes(specifier), `unexpected external module ${specifier}`)
  return load(specifier)
})

const pkg = { name: 'plugin-tools', installed: true, enabled: true, rows: [
  { rowId: 'restore-local', moduleName: 'local-reload', meta: { title: { zh: '重装本地插件', en: 'Local reload' } } },
] }
const success = (...value) => ({ ok: true, value })

function setup(t, read = () => success(pkg), readRows = async () => success()) {
  const listeners = new Map()
  const disposers = []
  const opened = []
  let tab, labels, tree, overlay
  let reads = 0
  function subscribe(key, fn) {
    assert.ok(!listeners.has(key))
    listeners.set(key, fn)
    return () => listeners.delete(key)
  }
  const ctx = {
    effect(fn) { disposers.push(fn()) }, on: subscribe,
    remote: { $on: subscribe, pluginManager: { listBundles: () => read(++reads), listPlugins: readRows } },
    pluginNavigation: { openItem(id) { opened.push(['item', id]) } },
    slots: {
      subscribe, getVersion: () => 0,
      entries: () => [{ options: { id: 'shell', label: () => '运行命令' } }],
      inject(slot, fn) { assert.ok(['plugins.tab', 'shell.overlay'].includes(slot)); return fn() },
      register(options, component) {
        if (options.name === 'shell.overlay') {
          overlay = component
          return () => { overlay = undefined }
        }
        tab = { options, component }
        return () => { tab = undefined }
      },
    },
    locale: {
      subscribe: fn => subscribe('locale', fn), getSnapshot: () => ({ revision: 0, active: 'zh' }),
      resolveText: text => text.zh ?? text,
      register(namespace, value) { assert.equal(namespace, id); labels = value; return () => { labels = undefined } },
      bind: ns => (key, params) => ns === id ? labels.zh[key].replace('{count}', params?.count) : key,
    },
  }
  plugin.apply(ctx)
  assert.equal(tab.options.label(), '搜索')
  assert.equal(tab.options.id, id)
  assert.equal(typeof overlay, 'function')
  assert.equal(Object.keys(labels).length, 8)
  for (const locale of Object.values(labels)) assert.deepEqual(Object.keys(locale).sort(), Object.keys(labels.en).sort())
  assert.equal(reads, 0)
  const render = async (allowed = true, rowsAllowed = allowed) => act(async () => {
    const view = createElement(tab.component, {
      openPackage: name => opened.push(['bundle', name]),
      useRemoteAccess: endpoint => endpoint === 'pluginManager/listPlugins' ? rowsAllowed : allowed,
    })
    if (tree) tree.update(view)
    else tree = create(view)
  })
  const input = () => tree.root.findByType('input').props
  const unmount = async () => act(async () => { tree?.unmount(); tree = undefined })
  t.after(async () => {
    await unmount()
    assert.equal(listeners.size, 0)
    for (const dispose of disposers.reverse()) dispose()
    assert.equal(tab, undefined)
    assert.equal(overlay, undefined)
    assert.equal(labels, undefined)
  })
  return {
    render, unmount, input, opened, listeners, overlay, reads: () => reads,
    find: className => tree.root.findAllByProps({ className }),
    results: () => tree.root.findAll(node => Boolean(node.props['data-plugin-search-result'])).map(node => node.props),
    status: () => tree.root.findByProps({ role: 'status' }).children.join(''),
    retry: () => act(async () => tree.root.findByProps({ variant: 'outline' }).props.onClick()),
    type: value => act(async () => input().onChange({ currentTarget: { value } })),
    key: (key, isComposing = false) => act(async () => input().onKeyDown({
      key, nativeEvent: { isComposing }, preventDefault() {}, stopPropagation() {},
    })),
  }
}

test('the tab order adjustment is active only on the Plugins panel and is disposed on unload', async t => {
  const page = setup(t)
  const document = new EventTarget()
  const add = t.mock.method(document, 'addEventListener')
  const remove = t.mock.method(document, 'removeEventListener')
  globalThis.document = document
  globalThis.CSS = { supports: () => true }
  t.after(() => { delete globalThis.document; delete globalThis.CSS })
  const view = activePanelId => createElement(page.overlay, { usePanelInfo: select => select({ activePanelId }) })
  let tree
  await act(async () => { tree = create(view('settings')) })
  assert.equal(tree.toJSON(), null)
  assert.equal(add.mock.callCount(), 0)
  await act(async () => tree.update(view('plugins')))
  assert.equal(tree.toJSON().type, 'style')
  assert.equal(add.mock.calls[0].arguments[0], 'keydown')
  await act(async () => tree.update(view(null)))
  assert.equal(tree.toJSON(), null)
  assert.deepEqual(remove.mock.calls[0].arguments, add.mock.calls[0].arguments)
  await act(async () => tree.update(view('plugins')))
  await act(async () => tree.unmount())
  assert.deepEqual(remove.mock.calls[1].arguments, add.mock.calls[1].arguments)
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
  const memberStatus = () => page.find('dps-member')[0].findAllByType('span')
    .flatMap(node => node.children.filter(child => child === 'partOff' || child === '已启用'))
  await page.render(true, false)
  await page.type('reload')
  assert.equal(requests, 0)
  assert.deepEqual(memberStatus(), [])
  await page.render(true, true)
  assert.equal(requests, 1)
  assert.deepEqual(memberStatus(), [])
  await act(async () => page.listeners.get('plugin-manager/changed')())
  assert.deepEqual(memberStatus(), ['partOff'])
  await page.render(true, false)
  assert.equal(requests, 2)
  assert.deepEqual(memberStatus(), [])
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
  await act(async () => page.listeners.get('connection/reset')())
  await act(async () => pending.resolve(success(pkg)))
  assert.equal(page.reads(), 3)
  assert.deepEqual(page.results().map(row => row['data-plugin-search-result']), ['item:shell'])
})
