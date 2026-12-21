import type { Context } from '@deepseek-ai/cordis'
import type {} from '@deepseek-ai/dsh-api-remote-access/client'
import type { BundleInfo, PluginInfo } from '@deepseek-ai/dsh-api-remotes/client'
import type {} from '@deepseek-ai/dsh-client-connection/client'
import type {} from '@deepseek-ai/dsh-client-ui-layout/client'
import type {} from '@deepseek-ai/dsh-client-ui-plugin-manager/client'
import type {} from '@deepseek-ai/dsh-client-ui-renderer/client'
import type { PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots'
import type {} from '@deepseek-ai/dsh-plugin-manager/remote'
import type {} from '@deepseek-ai/dsh-plugin-manager/types'
import { Button, IconCloseFillRegular, IconSearchOutlineRegular, Input } from '@deepseek-ai/dsh-client-ui-primitives'
import { useEffect, useId, useMemo, useRef, useState, useSyncExternalStore, type KeyboardEvent, type ReactNode } from 'react'
import { LABELS } from './labels.js'
import { usePluginSwitches } from './plugin-switches.js'
import { ResultRow } from './results.js'
import { useReasonLabel } from './search-evidence.js'
import { builtInItems, createSearch, FILTERS, type CatalogEntry, type Result, type SearchFilter } from '../lib/client/search.js'
import { CSS } from './styles.js'
import { useUninstall } from './uninstall.js'

const NS = 'dsh-plugin-search'
const PACKAGE = '@miorin/dsh-plugin-search'
export const inject = ['locale', 'slots', 'remote', 'remote.pluginManager', 'pluginNavigation']

declare module '@deepseek-ai/dsh-client-ui-slots' {
  interface LocaleNamespaceMap {
    'dsh-plugin-search': keyof typeof LABELS.en
  }
}

type SearchProps = Pick<PropsRuntime<'plugins.tab'>, 'openPackage' | 'useRemoteAccess'>
type PanelProps = SearchProps & {
  catalog: readonly CatalogEntry[]
  openDiscovery: (name: string) => void
  busy: boolean
  children: ReactNode
}
type Inventory = { status: 'loading' | 'error' }
  | { status: 'ready'; bundles: readonly BundleInfo[]; plugins: readonly PluginInfo[]; rowsFailed: boolean }

async function readBundles(ctx: Context, canReadRows: boolean): Promise<Inventory> {
  const manager = ctx.remote.pluginManager
  // Missing optional runtime information should not prevent searching the manifest.
  const [bundles, rows] = await Promise.all([
    manager.listBundles({}),
    canReadRows ? manager.listPlugins().catch(() => undefined) : undefined,
  ])
  if (!bundles.ok) return { status: 'error' }
  const plugins = rows?.ok ? rows.value : []
  return { status: 'ready', bundles: bundles.value, plugins, rowsFailed: canReadRows && !rows?.ok }
}

function useInventory(ctx: Context, useRemoteAccess: SearchProps['useRemoteAccess'], active: boolean) {
  const canRead = useRemoteAccess('pluginManager/listBundles')
  const canReadRows = useRemoteAccess('pluginManager/listPlugins')
  const [inventory, setInventory] = useState<Inventory>({ status: 'loading' })
  const [attempt, setAttempt] = useState(0)
  const reload = useRef<() => Promise<void>>(undefined)
  useEffect(() => {
    setInventory({ status: 'loading' })
    if (!canRead || !active) return
    let generation = 0
    const refresh = async () => {
      const request = ++generation
      const next = await readBundles(ctx, canReadRows).catch(() => ({ status: 'error' } as const))
      if (request === generation) setInventory(next)
    }
    const changed = ctx.remote.$on('plugin-manager/changed', refresh)
    const reset = ctx.on('connection/reset', refresh)
    reload.current = refresh
    void refresh()
    return () => {
      generation++
      reload.current = undefined
      changed()
      reset()
    }
  }, [ctx, canRead, canReadRows, attempt, active])
  return { canRead, inventory, refresh: () => reload.current?.(), retry: () => setAttempt(value => value + 1) }
}

export function apply(ctx: Context): void {
  ctx.effect(() => ctx.locale.register(NS, LABELS), `${NS}: labels`)
  const t = ctx.locale.bind(NS)
  const manager = ctx.locale.bind('pluginManager')
  const subscribeItems = (notify: () => void) => ctx.slots.subscribe('plugins.item', notify)
  const subscribeLocale = (notify: () => void) => ctx.locale.subscribe(notify)
  // Native detail navigation unmounts the panel. Each entry has its own return state.
  const initial = () => ({ query: '', filter: 'all' as SearchFilter })
  const history = { universe: initial(), standalone: initial() }

  function Panel(props: PanelProps | SearchProps) {
    const { openPackage, useRemoteAccess } = props
    const embedded = 'catalog' in props ? props : undefined
    const mode = embedded ? 'universe' : 'standalone'
    const saved = history[mode]
    const [query, setQuery] = useState(saved.query)
    const [filter, setFilter] = useState(saved.filter)
    const filtering = query.trim() !== '' || filter !== 'all'
    const active = !embedded || filtering
    const { canRead, inventory, refresh, retry } = useInventory(ctx, useRemoteAccess, active)
    const canSetBundles = useRemoteAccess('pluginManager/setBundleEnabled')
    const canSetPlugins = useRemoteAccess('pluginManager/setPluginEnabled')
    const version = useSyncExternalStore(subscribeItems, () => ctx.slots.getVersion('plugins.item'))
    const language = useSyncExternalStore(subscribeLocale, () => ctx.locale.getSnapshot().revision)
    const field = useRef<HTMLInputElement>(null)
    const list = useRef<HTMLDivElement>(null)
    const listId = useId()
    const removal = useUninstall({
      manager: ctx.remote.pluginManager, t: manager, changedLabel: t('uninstallChanged'),
      canRemove: useRemoteAccess('pluginManager/removeBundle') && canRead, busy: !!embedded?.busy, refresh,
    })
    const switches = usePluginSwitches({
      manager: ctx.remote.pluginManager, t: manager, enabledLabel: t('enabled'), deniedLabel: t('readOnly'),
      plugins: inventory.status === 'ready' ? inventory.plugins : [], canSetBundles, canSetPlugins,
      busy: inventory.status !== 'ready' || removal.busy || !!embedded?.busy, refresh,
    })
    const search = useMemo(() => {
      if (!active || !canRead || inventory.status !== 'ready') return
      const items = ctx.slots.entries('plugins.item').flatMap(({ options: { id, label } }) =>
        id ? [{ id, label: (typeof label === 'function' ? label() : label) || id }] : [])
      const { bundles, plugins } = inventory
      return createSearch(bundles, builtInItems(items, bundles), ctx.locale.getSnapshot().active, plugins, embedded?.catalog)
    }, [active, canRead, inventory, version, language, embedded?.catalog])
    const { groups, first, count, incomplete, unknownMembers } = useMemo(() => {
      const { results, incomplete } = search?.(query, filter) ?? { results: [], incomplete: false }
      const series: Result[] = [], other: Result[] = []
      for (const hit of results) {
        if (hit.target.kind !== 'item' && hit.target.catalog) series.push(hit)
        else other.push(hit)
      }
      const groups = [
        { key: 'series', rows: series, offset: 0 },
        { key: 'other', rows: other, offset: series.length },
      ] as const
      const unknownMembers = results.some(({ target, members }) =>
        target.kind !== 'item' && target.state === 'enabled' && members.length > 0)
      return { groups, first: series[0] ?? other[0], count: results.length, incomplete, unknownMembers }
    }, [search, query, filter])
    const reasonLabel = useReasonLabel(ctx.locale.getSnapshot().active, t)
    const hidden = filter === 'hidden'
    const canOpenFirst = !hidden && filtering && count > 0

    function select(value: SearchFilter) {
      saved.filter = value
      setFilter(value)
    }
    function change(value: string) {
      saved.query = value
      setQuery(value)
    }
    function clear() {
      change('')
      field.current?.focus()
    }
    function open({ target }: Result) {
      if (target.kind === 'item') ctx.pluginNavigation.openItem(target.item.id)
      else if (target.catalog && target.state === 'notInstalled') embedded?.openDiscovery(target.catalog.name)
      else if (target.kind === 'catalog') openPackage(target.catalog.name)
      else if (target.kind === 'bundle') openPackage(target.bundle.name)
    }
    function onKey(event: KeyboardEvent<HTMLElement>, position: number) {
      if (event.nativeEvent.isComposing || event.keyCode === 229) return
      if (event.ctrlKey || event.altKey || event.metaKey || event.shiftKey) return
      if (event.key === 'Escape' && query) {
        event.preventDefault()
        event.stopPropagation()
        clear()
      } else if (event.key === 'Enter' && position === -1 && canOpenFirst) {
        event.preventDefault()
        open(first)
      } else if (!hidden && count && (event.key === 'ArrowDown' || (event.key === 'ArrowUp' && position >= 0))) {
        const next = position + (event.key === 'ArrowDown' ? 1 : -1)
        const button = list.current?.querySelectorAll<HTMLButtonElement>('[data-plugin-search-result]')[next]
        event.preventDefault()
        if (next === -1) field.current?.focus()
        else button?.focus()
      }
    }

    const retryRows = inventory.status === 'ready' && inventory.rowsFailed && (incomplete || unknownMembers)
    const hint = hidden && count > 0 ? t('hiddenHint') : ''
    const warning = incomplete ? t('stateUnavailable') : retryRows ? manager('refreshError') : ''
    const status = inventory.status !== 'ready' ? manager(inventory.status)
      : count ? t('count', { count: String(count) })
      : incomplete ? ''
      : hidden ? t('noHiddenResults')
      : filter === 'local' ? t('noLocalResults')
      : filter !== 'all' ? t('noFilteredResults')
      : filtering ? t('empty') : manager('empty')
    const placeholder = t(embedded ? 'features' : 'placeholder')
    const controls = !canRead ? <p role="status">{t('denied')}</p>
      : <section className="dsh-plugin-search" data-mode={mode} aria-label={t('search')}>
      <style>{CSS}</style>
      {switches.notice}
      {removal.dialog}
      <div className="dps-field" role="search">
        <Input type="search" ref={field}
          icon={<IconSearchOutlineRegular size={14} />} className="dps-input" autoComplete="off" spellCheck={false}
          aria-label={placeholder} placeholder={placeholder} aria-controls={listId} value={query}
          onChange={event => change(event.currentTarget.value)} onKeyDown={event => onKey(event, -1)} />
        {query && <Button size="sm" className="dps-clear" aria-label={t('clear')} onClick={clear}
          icon={<IconCloseFillRegular size={16} />} />}
      </div>
      <div className="dps-meta">
        <div className="dsh-search-filters" role="group" aria-label={t('stateFilter')}>
          {FILTERS.map(value => <Button key={value} variant="ghost" size="sm" data-search-filter={value}
            aria-pressed={filter === value} onClick={() => select(value)}>{t(value)}</Button>)}
        </div>
        {active && <span role="status" aria-atomic="true">{[status, hint, warning].filter(Boolean).join(' · ')}</span>}
        {(inventory.status === 'error' || retryRows) && <Button size="sm" variant="outline" onClick={retry}>{manager('retry')}</Button>}
        {canOpenFirst && <span className="dps-key">{t('enter')}</span>}
      </div>
      <div id={listId} ref={list}>
        {groups.map(group => group.rows.length > 0 && <div key={group.key} data-search-group={embedded ? group.key : undefined}>
          {embedded && <h3 className="dps-group">{t(group.key)}</h3>}
          <ul className="dps-list">
            {group.rows.map((result, index) => {
              const { target } = result
              const key = target.kind === 'item' ? `item:${target.item.id}`
                : target.kind === 'catalog' ? target.catalog.name : target.bundle.name
              return <ResultRow key={key} id={key} result={result} query={query} filter={filter} switches={switches}
                removal={removal} reasonLabel={reasonLabel} t={t} manager={manager} resolveText={text => ctx.locale.resolveText(text)}
                onOpen={() => open(result)} onKey={event => onKey(event, group.offset + index)} />
            })}
          </ul>
        </div>)}
      </div>
    </section>
    return <>{controls}{embedded && <div hidden={active && canRead}>{embedded.children}</div>}</>
  }

  ctx.provide('atlasPluginSearch', { Panel })
  ctx.effect(() => ctx.slots.inject('plugins.detail.section', () => ctx.slots.register(
    { name: 'plugins.detail.section', id: PACKAGE },
    function Detail({ subject, useRemoteAccess }: PropsRuntime<'plugins.detail.section'>) {
      if (subject.kind !== 'bundle' || subject.pkg.name !== PACKAGE) return null
      return <Panel useRemoteAccess={useRemoteAccess} openPackage={name => ctx.pluginNavigation.openBundle(name)} />
    },
  )), `${NS}: detail`)
}
