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
  let tabs = [id, 'dsh-local-plugin-reload']
  let revision = 0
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
      subscribe, getVersion: slot => slot === 'plugins.tab' ? revision : 0,
      entries: slot => slot === 'plugins.tab' ? tabs.map(id => ({ options: { id } }))
        : [{ options: { id: 'shell', label: () => '运行命令' } }],
      inject(slot, fn) { assert.ok(['plugins.tab', 'shell.overlay'].includes(slot)); return fn() },
      register(options, component) {
        if (options.name === 'shell.overlay') {
          assert.equal(options.id, 'miorin.plugin-tab-order')
          assert.equal(options.priority, -1000)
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
  assert.equal(tab.options.order, -1000)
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
  const filter = value => tree.root.findByProps({ 'data-search-filter': value }).props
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
    replaceTabs: next => act(async () => { tabs = next; revision++; listeners.get('plugins.tab')() }),
    find: className => tree.root.findAllByProps({ className }),
    filter, select: value => act(async () => filter(value).onClick()),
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
  const document = Object.assign(new EventTarget(), { querySelector: () => null })
  const add = t.mock.method(document, 'addEventListener')
  const remove = t.mock.method(document, 'removeEventListener')
  globalThis.document = document
  globalThis.CSS = { supports: () => true, escape: text => text }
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

test('tab changes share one visual and keyboard order and unfamiliar layouts retain native navigation', async t => {
  const page = setup(t)
  let keydown
  globalThis.document = {
    querySelector: () => null,
    addEventListener(type, listener) { assert.equal(type, 'keydown'); assert.equal(keydown, undefined); keydown = listener },
    removeEventListener(type, listener) { assert.equal(listener, keydown); keydown = undefined },
  }
  globalThis.CSS = { supports: () => true, escape: text => text }
  globalThis.HTMLButtonElement = class { matches(selector) { return selector === 'button[role="tab"]' } }
  t.after(() => { delete globalThis.document; delete globalThis.CSS; delete globalThis.HTMLButtonElement })
  let tree
  await act(async () => { tree = create(createElement(page.overlay, { usePanelInfo: select => select({ activePanelId: 'plugins' }) })) })
  try {
    const group = [id, 'dsh-atlas-atlas', 'dsh-atlas-dev']
    for (let mask = 1; mask < 8; mask++) {
      const leading = group.filter((_, i) => mask & (1 << i))
      const rest = ['dsh-local-plugin-reload', 'discover', 'connectors']
      const native = ['installed', 'extra', ...leading, ...rest]
      const shown = [...leading, 'installed', 'extra', ...rest]
      await page.replaceTabs(native.slice(1))
      const css = tree.toJSON().children.join('')
      const calls = []
      const tabs = native.map(name => Object.assign(new HTMLButtonElement(), {
        focus: () => calls.push(`focus ${name}`), click: () => calls.push(`click ${name}`),
      }))
      const list = { matches: selector => css.includes(selector), querySelectorAll: () => tabs }
      for (const tab of tabs) tab.parentElement = list
      function press(name, key, extra = {}) {
        keydown({ target: tabs[native.indexOf(name)], key, preventDefault: () => calls.push('prevent'),
          stopPropagation: () => calls.push('stop'), ...extra })
        return calls.splice(0)
      }
      for (const [i, name] of shown.entries()) {
        const selector = `button[role="tab"]:nth-child(${native.indexOf(name) + 2})`
        assert.ok(css.includes(`${selector} { order: ${i};`))
        assert.ok(css.includes(`${selector}[aria-selected="true"]) > span[aria-hidden="true"]:first-child { transform: translateX(${i * 100}%)`))
        for (const [key, next] of [['ArrowRight', shown[(i + 1) % shown.length]], ['ArrowLeft', shown.at(i - 1)],
          ['Home', shown[0]], ['End', shown.at(-1)]]) {
          assert.deepEqual(press(name, key), ['prevent', 'stop', `focus ${next}`, `click ${next}`])
        }
      }
      for (const flag of ['defaultPrevented', 'isComposing', 'ctrlKey', 'altKey', 'metaKey', 'shiftKey']) {
        assert.deepEqual(press('installed', 'ArrowLeft', { [flag]: true }), [])
      }
      assert.deepEqual(press('installed', 'Enter'), [])
      list.matches = () => false
      assert.deepEqual(press('installed', 'Home'), [])
    }
    for (const invalid of [['discover'], [id, id], [id, ''], ['installed', id]]) {
      await page.replaceTabs(invalid)
      assert.equal(tree.toJSON(), null)
      assert.equal(keydown, undefined)
    }
  } finally { await act(async () => tree.unmount()) }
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
  const memberStatus = () => page.find('dps-member')[0].findAllByType('span')
    .flatMap(node => node.children.filter(child => child === '已停用' || child === '已启用'))
  await page.render(true, false)
  await page.type('reload')
  assert.equal(requests, 0)
  assert.deepEqual(memberStatus(), [])
  await page.render(true, true)
  assert.equal(requests, 1)
  assert.deepEqual(memberStatus(), [])
  await act(async () => page.listeners.get('plugin-manager/changed')())
  assert.deepEqual(memberStatus(), ['已停用'])
  await page.render(true, false)
  assert.equal(requests, 2)
  assert.deepEqual(memberStatus(), [])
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
  await act(async () => page.listeners.get('connection/reset')())
  await act(async () => pending.resolve(success(pkg)))
  assert.equal(page.reads(), 3)
  assert.deepEqual(page.results().map(row => row['data-plugin-search-result']), ['item:shell'])
})
