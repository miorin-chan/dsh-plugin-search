import type { BundleInfo, PluginInfo } from '@deepseek-ai/dsh-api-remotes/client'
import type { OfficialItem } from '@deepseek-ai/dsh-client-ui-plugin-manager/client'
// Public build-time libraries, pinned to DSH 0.3.0-rc.4. See THIRD-PARTY-NOTICES.md.
// dsh-official-bundles/src/plugin-manager.ts and dsh-util-text-search/src/index.ts.
import { DESKTOP_ONLY_BUNDLES, HIDDEN_BUNDLES } from '@deepseek-ai/dsh-official-bundles'
import { TextSearchIndex, type SearchKeys } from '@deepseek-ai/dsh-util-text-search'
import { aliasesFor, canSplit, combine, fields, matchParts, searchTerms, type Match, type Source } from '@miorin/dsh-plugin-manager-ui/search-match'
import { memberState, SEARCH_FILTERS, type SearchState } from '@miorin/dsh-plugin-manager-ui/search-state'

// Local narrows by installation source. Hidden is a separate inventory view. Neither depends on activation.
export const FILTERS = [...SEARCH_FILTERS, 'local', 'hidden'] as const
export type SearchFilter = typeof FILTERS[number]
type BuiltIn = OfficialItem & Pick<BundleInfo['rows'][number], 'meta'>
export interface CatalogEntry {
  readonly name: string
  readonly title: string
  readonly description: string
  readonly keywords: readonly string[]
  /** Translations of the tag displayed beside the package title. */
  readonly tagLabels?: readonly string[]
  /** The localized purpose Universe groups its series by. */
  readonly category?: string
  readonly icon?: string
  readonly installed: boolean
}
export type Target = { kind: 'bundle' | 'hidden'; bundle: BundleInfo; state?: SearchState; catalog?: CatalogEntry }
  | { kind: 'catalog'; catalog: CatalogEntry; state?: 'notInstalled' }
  | { kind: 'item'; item: BuiltIn }
type LocalizedText = string | Readonly<Record<string, string>>
type Member = {
  readonly rowId: string
  readonly moduleName: string
  readonly title: string
  readonly description?: string
  readonly icon?: string
  readonly metaError?: string
  readonly state?: SearchState
  readonly phase?: PluginInfo['fiberPhase']
  readonly failed: boolean
}

interface Candidate {
  readonly target: Target
  readonly sources: readonly Source[]
  readonly member?: Member
}

export interface Result {
  readonly target: Target
  readonly heading: Match
  readonly members: (Member & Match)[]
}

/** Only registered settings receive a destination, even when their metadata lives in a hidden bundle. */
export function builtInItems(items: readonly OfficialItem[], bundles: readonly BundleInfo[]): BuiltIn[] {
  const metadata = new Map(bundles.flatMap(bundle => HIDDEN_BUNDLES.has(bundle.name)
    ? bundle.rows.map(row => [row.rowId, row.meta] as const) : []))
  return items.map(item => ({ ...item, meta: metadata.get(item.id) }))
}

/** Only link to packages which PluginManagerPage can open, including the More list. */
export function listedBundles(bundles: readonly BundleInfo[], enabledRows: ReadonlySet<string>): BundleInfo[] {
  return bundles.filter(bundle => {
    if (HIDDEN_BUNDLES.has(bundle.name)) return false
    if (DESKTOP_ONLY_BUNDLES.has(bundle.name) && !('dshDesktop' in globalThis)) return false
    if (!bundle.installed && !bundle.official && bundle.error === undefined) return false
    return bundle.listedByDefault !== false || bundle.installed || bundle.enabled
      || bundle.rows.some(row => row.entryId !== undefined && enabledRows.has(row.entryId))
  })
}

/** The Host reports a profile dependency on a directory or archive as an absolute `link:` or `file:` spec. */
export function isLocal(bundle: BundleInfo): boolean {
  return bundle.installed && bundle.availability !== 'installation' && /^(?:link|file):/i.test(bundle.source ?? '')
}

/** Host-supplied bundles can be switched without an explicit installation in the profile. */
function bundleState(bundle: BundleInfo): SearchState | undefined {
  if (bundle.availability === 'missing') return bundle.installed ? undefined : 'notInstalled'
  if (bundle.enabled === undefined) return
  return bundle.enabled ? 'enabled' : 'disabled'
}

function packageNameOf(specifier: string): string {
  const parts = specifier.split('/')
  return specifier.startsWith('@') ? parts.slice(0, 2).join('/') : parts[0]
}

function localizedText(text: LocalizedText | undefined, locale: string | undefined): string | undefined {
  if (typeof text === 'string') return text === '' ? undefined : text
  if (text === undefined || typeof text !== 'object') return undefined
  if (locale) {
    const exact = text[locale]
    if (typeof exact === 'string' && exact !== '') return exact
    const base = locale.split('-')[0]
    if (base && typeof text[base] === 'string' && text[base] !== '') return text[base]
  }
  return typeof text.en === 'string' && text.en !== '' ? text.en : undefined
}

function memberDetails(bundle: BundleInfo, plugins: ReadonlyMap<string, PluginInfo>, language: string, hidden: boolean) {
  const parent = bundleState(bundle)
  // Internal packages have no detail page. Include their own root entries and keep subpaths distinguishable.
  const rows = bundle.rows.filter(row => hidden || row.moduleName !== bundle.name)
    .map(row => row.moduleName?.trim() ? row : { ...row, moduleName: row.rowId })
  if (!rows.length) return new Map<string, Member>()
  const details = new Map<string, Member>()
  for (const row of rows) {
    const owner = packageNameOf(row.moduleName)
    const live = row.entryId ? plugins.get(row.entryId) : undefined
    const resolved = localizedText(row.meta?.title, language) ?? owner
    const description = localizedText(row.meta?.description, language)
    const icon = typeof row.meta?.icon === 'string' && row.meta.icon !== '' ? row.meta.icon : undefined
    details.set(row.rowId, {
      rowId: row.rowId,
      moduleName: row.moduleName,
      ...(description !== undefined ? { description } : {}),
      ...(icon !== undefined ? { icon } : {}),
      ...(row.meta?.error !== undefined ? { metaError: row.meta.error } : {}),
      title: hidden && (resolved === owner || !resolved.trim()) ? row.moduleName : resolved,
      state: memberState(parent, live?.enabled),
      phase: live?.fiberPhase,
      failed: live?.fiberPhase === 'failed',
    })
  }
  return details
}

function searchKeys({ sources }: Candidate): SearchKeys {
  const fuzzy: string[] = [], substring: string[] = []
  for (const source of sources) {
    if (source.kind === 'identifier' || source.kind === 'title') fuzzy.push(source.text)
    else substring.push(source.text)
  }
  return { fuzzy, substring }
}

/** Ask the same index which name or ID matched when no literal text explains a result. */
export function fuzzySource(sources: readonly Source[], term: string) {
  const names = sources.filter(source => source.kind === 'title' || source.kind === 'identifier')
  return new TextSearchIndex(names, source => ({ fuzzy: [source.text] })).search(term)[0]
}

function buildIndex(
  kind: 'bundle' | 'hidden', bundles: readonly BundleInfo[], items: readonly BuiltIn[],
  language: string, live: ReadonlyMap<string, PluginInfo>, catalog: readonly CatalogEntry[] = [],
) {
  const candidates: Candidate[] = items.map(item => ({
    target: { kind: 'item', item },
    sources: [
      ...fields('title', item.label), ...fields('title', item.meta?.title),
      ...fields('description', item.meta?.description), ...fields('identifier', item.id),
    ],
  }))
  const remaining = new Map(catalog.map(entry => [entry.name, entry]))
  function catalogFields(entry: CatalogEntry | undefined) {
    return entry ? [...fields('title', entry.title), ...fields('description', entry.description),
      ...entry.keywords.flatMap(keyword => fields('alias', keyword)),
      ...(entry.tagLabels ?? []).flatMap(label => fields('alias', label))] : []
  }
  for (const bundle of bundles) {
    const entry = remaining.get(bundle.name)
    remaining.delete(bundle.name)
    const target: Target = { kind, bundle, state: bundleState(bundle), catalog: entry }
    candidates.push({
      target,
      sources: [
        ...fields('title', bundle.meta?.title), ...fields('description', bundle.meta?.description),
        ...fields('description', bundle.description), ...aliasesFor(bundle.name), ...fields('identifier', bundle.name),
        ...catalogFields(entry),
      ],
    })
    const members = memberDetails(bundle, live, language, kind === 'hidden')
    for (const row of bundle.rows) {
      candidates.push({
        target,
        sources: [
          ...fields('title', row.meta?.title), ...fields('description', row.meta?.description),
          ...aliasesFor(row.moduleName), ...fields('identifier', row.moduleName), ...fields('identifier', row.rowId),
        ],
        member: members.get(row.rowId),
      })
    }
  }
  // Catalog-only entries have no native switches, row state or uninstall action.
  for (const entry of remaining.values()) {
    if (HIDDEN_BUNDLES.has(entry.name)) continue
    candidates.push({
      target: { kind: 'catalog', catalog: entry, state: entry.installed ? undefined : 'notInstalled' },
      sources: [...catalogFields(entry), ...aliasesFor(entry.name), ...fields('identifier', entry.name)],
    })
  }
  return { candidates, index: new TextSearchIndex(candidates, searchKeys) }
}

/** Rank each hit independently, then show each package or setting once, in best-hit order. */
export function createSearch(
  bundles: readonly BundleInfo[], items: readonly BuiltIn[], language: string, plugins: readonly PluginInfo[] = [],
  catalog: readonly CatalogEntry[] = [],
) {
  const live = new Map<string, PluginInfo>(plugins.map(entry => [entry.entryId, entry]))
  const enabled = new Set(plugins.filter(row => row.enabled).map(row => row.entryId))
  const listed = buildIndex('bundle', listedBundles(bundles, enabled), items, language, live, catalog)
  // Keep large internal manifests out of ordinary searches, including exact names and split-phrase matches.
  let hidden: ReturnType<typeof buildIndex> | undefined
  return (query: string, filter: SearchFilter = 'all') => {
    const { candidates, index } = filter === 'hidden'
      ? hidden ??= buildIndex('hidden', bundles.filter(bundle => HIDDEN_BUNDLES.has(bundle.name)), [], language, live)
      : listed
    // All and Local list packages. The other views also break down what each package contains.
    const byPackage = filter === 'all' || filter === 'local'
    const showMembers = query.trim() !== '' || !byPackage
    const terms = searchTerms(query)
    const hits = index.search(query)
    // Add joined Chinese phrases after native hits. Never pool words across sibling rows.
    const ranked = new Set(hits)
    if (terms.some(canSplit)) {
      for (const candidate of candidates) {
        if (ranked.has(candidate)) continue
        const text = combine(candidate.sources)
        if (terms.every(term => matchParts(text, term))) ranked.add(candidate)
      }
    }
    // An exact package name can scope a filter, even if the package and member switches differ.
    const scoped = new Map<Target, Match>()
    if (!byPackage && terms.length) {
      const name = terms.join('')
      // A hidden package has no detail page to visit when only its heading matches.
      const memberHits = filter === 'hidden' ? new Set([...ranked].filter(hit => hit.member).map(hit => hit.target)) : undefined
      for (const { target, member, sources } of ranked) {
        if (member || target.kind === 'item') continue
        const exact = sources.some(source => (source.kind === 'title' || source.kind === 'identifier') && source.key === name)
        if (exact || (memberHits && !memberHits.has(target))) scoped.set(target, { sources, terms })
      }
      if (scoped.size) {
        for (const candidate of candidates) if (candidate.member && scoped.has(candidate.target)) ranked.add(candidate)
      }
    }
    let incomplete = false
    const grouped = new Map<Target, Result>()
    for (const { target, member, sources } of ranked) {
      if (filter === 'local') {
        if (target.kind !== 'bundle' || !isLocal(target.bundle)) continue
      } else if (filter !== 'all' && filter !== 'hidden') {
        if (target.kind === 'item') continue
        if (member && !member.state && target.state === 'enabled' && filter !== 'notInstalled') incomplete = true
        if ((member ? member.state : target.state) !== filter) continue
      }
      let result = grouped.get(target)
      if (!result) {
        result = { target, heading: scoped.get(target) ?? { sources: [], terms: [] }, members: [] }
        grouped.set(target, result)
      }
      if (!showMembers) continue
      if (member) result.members.push({ ...member, sources, terms: scoped.has(target) ? [] : terms })
      else if (!result.heading.sources.length) grouped.set(target, { ...result, heading: { sources, terms } })
    }
    return { results: [...grouped.values()], incomplete }
  }
}
