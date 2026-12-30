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
import { CONNECTOR_BUNDLES, ON_DEMAND_BUNDLES, OPTIONAL_BUNDLES } from '@deepseek-ai/dsh-official-bundles'
import { useEffect, useId, useMemo, useRef, useState, useSyncExternalStore, type KeyboardEvent, type ReactNode, type RefObject } from 'react'
import { LABELS } from './labels.js'
import { usePluginSwitches } from '@miorin/dsh-plugin-manager-ui/plugin-switches'
import { ResultRow, type Unfolding, type WorkflowBadge } from './results.js'
import { useReasonLabel } from '@miorin/dsh-plugin-manager-ui/search-evidence'
import { builtInItems, createSearch, FILTERS, type CatalogEntry, type Result, type SearchFilter } from '../lib/client/search.js'
import { CSS } from './styles.js'
import { useUninstall } from './uninstall.js'

const NS = 'dsh-plugin-search'
const PACKAGE = '@miorin/dsh-plugin-search'
export const inject = ['locale', 'slots', 'remote', 'remote:pluginManager', 'pluginNavigation'] satisfies
  (keyof Context | 'remote:pluginManager')[]
type PluginContext = Pick<Context, Extract<(typeof inject)[number], keyof Context> | 'effect' | 'on' | 'provide'>

declare module '@deepseek-ai/dsh-client-ui-slots' {
  interface LocaleNamespaceMap {
    'dsh-plugin-search': keyof typeof LABELS.en
  }
}

const SEARCH_GROUPS = ['series', 'official', 'others'] as const
type SearchGroup = typeof SEARCH_GROUPS[number]
const KNOWN_OFFICIAL: ReadonlySet<string> = new Set([...OPTIONAL_BUNDLES, ...ON_DEMAND_BUNDLES, ...CONNECTOR_BUNDLES])
const isOfficialBundle = (bundle: Pick<BundleInfo, 'name' | 'official'>) => Boolean(bundle.official) || KNOWN_OFFICIAL.has(bundle.name)

type SearchProps = Pick<PropsRuntime<'plugins.tab'>, 'openPackage' | 'useRemoteAccess'>
/** Universe owns the field, the filters and their state. The engine answers them and supplies inline switches. */
interface EngineProps extends SearchProps {
  query: string
  /** One of the answered `states`. Leaving it out shows every status. */
  state?: string
  /** Limit the answer to catalog entries of this category. */
  topic?: string
  field: RefObject<HTMLInputElement | null>
  clear: () => void
  catalog: readonly CatalogEntry[]
  /** Restrict the native inventory to the packages available on the embedding page. */
  includeBundle?: (bundle: BundleInfo) => boolean
  /** What a package unfolds beneath its row. Without it, or for a package that has nothing here, the row opens the native details. */
  unfold?: (name: string) => Unfolding | undefined
  openDiscovery: (name: string) => void
  /** The end of a row for a catalog entry that is not installed. */
  offer: (name: string) => ReactNode
  packageTag?: (name: string) => ReactNode
  workflowBadge?: WorkflowBadge
  busy: boolean
  children: (answer: Answer) => ReactNode
}
interface Answer {
  /** Present while a query or a status applies. */
  results?: ReactNode
  /** Jump destinations in the order they appear in the results. */
  groups?: readonly SearchGroup[]
  /** The first status shows everything. */
  states?: readonly { id: string; label: string }[]
  onKeyDown?: (event: KeyboardEvent<HTMLInputElement>) => void
  /** `null` while the inventory is being read, and nothing for a package without a switch. */
  control?: (name: string, title: string) => ReactNode
}
interface CoreProps extends SearchProps {
  query: string
  filter: SearchFilter
  field: RefObject<HTMLInputElement | null>
  clear: () => void
  embedded?: EngineProps
  /** The standalone page brings its own field and filters. */
  controls?: (onKeyDown: (event: KeyboardEvent<HTMLInputElement>) => void, listId: string) => { field: ReactNode; filters: ReactNode }
}
type Inventory = { status: 'loading' | 'error' }
  | { status: 'ready'; bundles: readonly BundleInfo[]; plugins: readonly PluginInfo[]; rowsFailed: boolean }

async function readBundles(ctx: PluginContext, canReadRows: boolean): Promise<Inventory> {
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

function useInventory(ctx: PluginContext, useRemoteAccess: SearchProps['useRemoteAccess']) {
  const canRead = useRemoteAccess('pluginManager/listBundles')
  const canReadRows = useRemoteAccess('pluginManager/listPlugins')
  const [inventory, setInventory] = useState<Inventory>({ status: 'loading' })
  const [attempt, setAttempt] = useState(0)
  const reload = useRef<() => Promise<void>>(undefined)
  useEffect(() => {
    setInventory({ status: 'loading' })
    if (!canRead) return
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
  }, [ctx, canRead, canReadRows, attempt])
  return { canRead, inventory, refresh: () => reload.current?.(), retry: () => setAttempt(value => value + 1) }
}

export function apply(ctx: PluginContext): void {
  ctx.effect(() => ctx.locale.register(NS, LABELS), `${NS}: labels`)
  const t = ctx.locale.bind(NS)
  const manager = ctx.locale.bind('pluginManager')
  const subscribeItems = (notify: () => void) => ctx.slots.subscribe('plugins.item', notify)
  const subscribeLocale = (notify: () => void) => ctx.locale.subscribe(notify)

  function Search({ query, filter, field, clear, embedded, controls, openPackage, useRemoteAccess }: CoreProps) {
    const filtering = query.trim() !== '' || filter !== 'all'
    const active = !embedded || filtering
    const { canRead, inventory: native, refresh, retry } = useInventory(ctx, useRemoteAccess)
    const include = embedded?.includeBundle
    const inventory = useMemo(() => native.status === 'ready' && include
      ? { ...native, bundles: native.bundles.filter(include) } : native, [native, include])
    const canSetBundles = useRemoteAccess('pluginManager/setBundleEnabled')
    const canSetPlugins = useRemoteAccess('pluginManager/setPluginEnabled')
    const version = useSyncExternalStore(subscribeItems, () => ctx.slots.getVersion('plugins.item'))
    const language = useSyncExternalStore(subscribeLocale, () => ctx.locale.getSnapshot().revision)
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
    const topic = embedded?.topic
    const { groups, first, count, incomplete, unknownMembers } = useMemo(() => {
      const { results, incomplete } = search?.(query, filter) ?? { results: [], incomplete: false }
      const unknownMembers = results.some(({ target, members }) =>
        target.kind !== 'item' && target.state === 'enabled' && members.length > 0)
      if (!embedded) {
        return {
          groups: [{ key: 'others' as SearchGroup, rows: results, offset: 0 }],
          first: results[0],
          count: results.length,
          incomplete,
          unknownMembers,
        }
      }
      const found: Record<SearchGroup, Result[]> = { series: [], official: [], others: [] }
      for (const hit of results) {
        const { target } = hit
        if (target.kind === 'catalog') {
          if (topic !== undefined && target.catalog.category !== topic) continue
          found.series.push(hit)
        } else if (target.kind === 'item' || target.kind === 'hidden') {
          if (topic !== undefined) continue
          found.official.push(hit)
        } else if (target.catalog) {
          if (topic !== undefined && target.catalog.category !== topic) continue
          found.series.push(hit)
        } else {
          if (topic !== undefined) continue
          found[isOfficialBundle(target.bundle) ? 'official' : 'others'].push(hit)
        }
      }
      let running = 0
      const groups = SEARCH_GROUPS.filter(key => found[key].length).map(key => {
        const rows = found[key]
        const offset = running
        running += rows.length
        return { key, rows, offset }
      })
      return { groups, first: groups[0]?.rows[0], count: running, incomplete, unknownMembers }
    }, [search, query, filter, topic, embedded])
    const reasonLabel = useReasonLabel(ctx.locale.getSnapshot().active, t)
    const hidden = filter === 'hidden'
    const canOpenFirst = !hidden && filtering && count > 0

    const unfold = ({ target }: Result) => target.kind === 'bundle' ? embedded?.unfold?.(target.bundle.name)
      : target.kind === 'catalog' && target.state !== 'notInstalled' ? embedded?.unfold?.(target.catalog.name) : undefined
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
      } else if (event.key === 'Enter' && position === -1 && canOpenFirst && first) {
        event.preventDefault()
        const unfolding = unfold(first)
        if (unfolding) unfolding.toggle()
        else open(first)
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
    const own = controls?.(event => onKey(event, -1), listId)
    // The group headings count the hits. Spell them out only when there is more to say.
    const quiet = embedded && count > 0 && !hint && !warning
    const results = <section className="dsh-plugin-search" data-mode={embedded ? 'universe' : 'standalone'} aria-label={t('search')}>
      {own?.field}
      <div className="dps-meta" data-quiet={quiet ? '' : undefined}>
        {own?.filters}
        {active && <span role="status" aria-atomic="true">{[status, hint, warning].filter(Boolean).join(' · ')}</span>}
        {(inventory.status === 'error' || retryRows) && <Button size="sm" variant="outline" onClick={retry}>{manager('retry')}</Button>}
        {!embedded && canOpenFirst && <span className="dps-key">{t('enter')}</span>}
      </div>
      <div id={listId} ref={list} className={embedded ? 'dps-groups' : undefined}>
        {groups.map(group => group.rows.length > 0 && <div key={group.key} data-search-group={embedded ? group.key : undefined}>
          {embedded && <h3 className="dps-group">{t(group.key)}<span className="dps-count">{group.rows.length}</span>
            {canOpenFirst && group.offset === 0 && <span className="dps-key">{t('enter')}</span>}</h3>}
          <ul className="dps-list">
            {group.rows.map((result, index) => {
              const { target } = result
              const key = target.kind === 'item' ? `item:${target.item.id}`
                : target.kind === 'catalog' ? target.catalog.name : target.bundle.name
              return <ResultRow key={key} id={key} result={result} query={query} filter={filter} switches={switches}
                packageTag={embedded?.packageTag} workflowBadge={embedded?.workflowBadge}
                removal={removal} offer={embedded?.offer} reasonLabel={reasonLabel} t={t} manager={manager} resolveText={text => ctx.locale.resolveText(text)}
                unfolding={unfold(result)} onOpen={() => open(result)} onKey={event => onKey(event, group.offset + index)} />
            })}
          </ul>
        </div>)}
      </div>
    </section>
    if (!canRead) return embedded ? embedded.children({}) : <p role="status">{t('denied')}</p>
    return <>
      <style>{CSS}</style>
      {switches.notice}
      {removal.dialog}
      {embedded ? embedded.children({
        states: FILTERS.map(id => ({ id, label: t(id) })), control, onKeyDown: event => onKey(event, -1),
        ...filtering && { results, groups: groups.map(group => group.key) },
      }) : results}
    </>
    /** The same switch and uninstall button that a result row has. */
    function control(name: string, title: string) {
      if (inventory.status !== 'ready') return inventory.status === 'loading' ? null : undefined
      const bundle = inventory.bundles.find(item => item.name === name)
      const toggle = switches.bundle(bundle, title)
      return bundle && toggle ? <>{removal.button(bundle, title, switches.busy)}{toggle}</> : undefined
    }
  }

  // Native detail navigation unmounts the page. Keep what was asked for the way back.
  const saved = { query: '', filter: 'all' as SearchFilter }
  function Standalone(props: SearchProps) {
    const [query, setQuery] = useState(saved.query)
    const [filter, setFilter] = useState(saved.filter)
    const field = useRef<HTMLInputElement>(null)
    const change = (value: string) => { saved.query = value; setQuery(value) }
    const select = (value: SearchFilter) => { saved.filter = value; setFilter(value) }
    const clear = () => { change(''); field.current?.focus() }
    return <Search {...props} query={query} filter={filter} field={field} clear={clear} controls={(onKeyDown, listId) => ({
      field: <div className="dps-field" role="search">
        <Input type="search" ref={field}
          icon={<IconSearchOutlineRegular size={14} />} className="dps-input" autoComplete="off" spellCheck={false}
          aria-label={t('placeholder')} placeholder={t('placeholder')} aria-controls={listId} value={query}
          onChange={event => change(event.currentTarget.value)} onKeyDown={onKeyDown} />
        {query && <Button size="sm" className="dps-clear" aria-label={t('clear')} onClick={clear}
          icon={<IconCloseFillRegular size={16} />} />}
      </div>,
      filters: <div className="dsh-search-filters" role="group" aria-label={t('stateFilter')}>
        {FILTERS.map(value => <Button key={value} variant="ghost" size="sm" data-search-filter={value}
          aria-pressed={filter === value} onClick={() => select(value)}>{t(value)}</Button>)}
      </div>,
    })} />
  }
  function Engine(props: EngineProps) {
    return <Search {...props} filter={FILTERS.find(value => value === props.state) ?? 'all'} embedded={props} />
  }

  ctx.provide('atlasPluginSearch', { Engine, supportsBundleFilter: true })
  ctx.effect(() => ctx.slots.inject('plugins.detail.section', () => ctx.slots.register(
    { name: 'plugins.detail.section', id: PACKAGE },
    function Detail({ subject, useRemoteAccess }: PropsRuntime<'plugins.detail.section'>) {
      if (subject.kind !== 'bundle' || subject.pkg.name !== PACKAGE) return null
      return <Standalone useRemoteAccess={useRemoteAccess} openPackage={name => ctx.pluginNavigation.openBundle(name)} />
    },
  )), `${NS}: detail`)
}
