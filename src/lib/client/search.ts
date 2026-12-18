import type { BundleInfo, PluginInfo } from '@deepseek-ai/dsh-api-remotes/client'
import type { OfficialItem } from '@deepseek-ai/dsh-client-ui-plugin-manager/client'
import { buildMemberOutlineItems, type AggregateMemberRowItem } from '@miorin/dsh-aggregate/controller'
// Public build-time libraries, pinned to DSH 0.3.0-rc.4. See THIRD-PARTY-NOTICES.md.
// dsh-official-bundles/src/plugin-manager.ts and dsh-util-text-search/src/index.ts.
import { DESKTOP_ONLY_BUNDLES, HIDDEN_BUNDLES } from '@deepseek-ai/dsh-official-bundles'
import { TextSearchIndex, type SearchKeys } from '@deepseek-ai/dsh-util-text-search'
import { aliasesFor, canSplit, combine, fields, matchParts, searchTerms, type Match, type Source } from '../search-match.js'
import { memberState, type SearchFilter, type SearchState } from '../search-state.js'

type BuiltIn = OfficialItem & Pick<BundleInfo['rows'][number], 'meta'>
export type Target = { kind: 'bundle'; bundle: BundleInfo; state?: SearchState } | { kind: 'item'; item: BuiltIn }
type Member = Pick<AggregateMemberRowItem, 'rowId' | 'moduleName' | 'title' | 'description' | 'icon'> & {
  readonly state?: SearchState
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

/** Host-supplied bundles can be switched without an explicit installation in the profile. */
function bundleState(bundle: BundleInfo): SearchState | undefined {
  if (bundle.availability === 'missing') return bundle.installed ? undefined : 'notInstalled'
  return bundle.enabled ? 'enabled' : 'disabled'
}

function memberDetails(bundle: BundleInfo, plugins: ReadonlyMap<string, PluginInfo>, language: string) {
  const parent = bundleState(bundle)
  // A bundle can also ship a component through its own subpath. Only omit the root row.
  const rows = bundle.rows.filter(row => row.moduleName !== bundle.name)
  if (!rows.length) return new Map<string, Member>()
  const packages = new Set(rows.map(({ moduleName }) =>
    moduleName.split('/').slice(0, moduleName.startsWith('@') ? 2 : 1).join('/')))
  const entries = rows.flatMap(row => {
    const live = row.entryId && plugins.get(row.entryId)
    if (!live) return []
    // Atlas only needs the error phase here. Transient phases vary across DSH releases.
    return [{ entryId: live.entryId, enabled: live.enabled, fiberPhase: live.fiberPhase === 'failed' ? 'failed' as const : null }]
  })
  const items = buildMemberOutlineItems([{ name: bundle.name, rows }], entries, bundle.name, [...packages], [], language)
  return new Map<string, Member>(items.map(item => [item.rowId, {
    ...item,
    state: memberState(parent, item.entryId ? plugins.get(item.entryId)?.enabled : undefined),
    failed: !!(item.failed || item.metaError),
  }]))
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

/** Rank each hit independently, then show each destination once, in best-hit order. */
export function createSearch(
  bundles: readonly BundleInfo[], items: readonly BuiltIn[], language: string, plugins: readonly PluginInfo[] = [],
) {
  const live = new Map<string, PluginInfo>(plugins.map(entry => [entry.entryId, entry]))
  const candidates: Candidate[] = items.map(item => ({
    target: { kind: 'item', item },
    sources: [
      ...fields('title', item.label), ...fields('title', item.meta?.title),
      ...fields('description', item.meta?.description), ...fields('identifier', item.id),
    ],
  }))
  for (const bundle of bundles) {
    const target: Target = { kind: 'bundle', bundle, state: bundleState(bundle) }
    candidates.push({
      target,
      sources: [
        ...fields('title', bundle.meta?.title), ...fields('description', bundle.meta?.description),
        ...fields('description', bundle.description), ...aliasesFor(bundle.name), ...fields('identifier', bundle.name),
      ],
    })
    const members = memberDetails(bundle, live, language)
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
  const index = new TextSearchIndex(candidates, searchKeys)
  return (query: string, filter: SearchFilter = 'all') => {
    const showMembers = query.trim() !== '' || filter !== 'all'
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
    if (filter !== 'all' && terms.length) {
      const name = terms.join('')
      for (const { target, member, sources } of ranked) {
        if (!member && target.kind === 'bundle' && sources.some(source =>
          (source.kind === 'title' || source.kind === 'identifier') && source.key === name)) {
          scoped.set(target, { sources, terms })
        }
      }
      if (scoped.size) {
        for (const candidate of candidates) if (candidate.member && scoped.has(candidate.target)) ranked.add(candidate)
      }
    }
    let incomplete = false
    const grouped = new Map<Target, Result>()
    for (const { target, member, sources } of ranked) {
      if (filter !== 'all') {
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
