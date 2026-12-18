import type { BundleInfo, PluginInfo } from '@deepseek-ai/dsh-api-remotes/client'
import type { OfficialItem } from '@deepseek-ai/dsh-client-ui-plugin-manager/client'
import { buildMemberOutlineItems, type AggregateMemberRowItem } from '@miorin/dsh-aggregate/controller'
// Public build-time libraries, pinned to DSH 0.3.0-rc.4. See THIRD-PARTY-NOTICES.md.
// dsh-official-bundles/src/plugin-manager.ts and dsh-util-text-search/src/index.ts.
import { DESKTOP_ONLY_BUNDLES, HIDDEN_BUNDLES } from '@deepseek-ai/dsh-official-bundles'
import { localizedValues, TextSearchIndex, type SearchKeys } from '@deepseek-ai/dsh-util-text-search'

type BuiltIn = OfficialItem & Pick<BundleInfo['rows'][number], 'meta'>
export type Target = { kind: 'bundle'; bundle: BundleInfo } | { kind: 'item'; item: BuiltIn }
export type Member = Pick<AggregateMemberRowItem, 'rowId' | 'moduleName' | 'title' | 'description' | 'icon'> & {
  readonly status?: 'off' | 'failed' | 'enabled'
}

interface Candidate {
  readonly target: Target
  readonly keys: SearchKeys
  readonly member?: Member
}

export interface Result {
  readonly target: Target
  readonly members: Member[]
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

/** Reuse Atlas's member projection, but never infer that a missing inventory entry was switched off. */
function memberDetails(bundle: BundleInfo, plugins: ReadonlyMap<string, PluginInfo>, language: string) {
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
    status: item.failed || item.metaError ? 'failed'
      : item.entryId && plugins.has(item.entryId) ? (item.enabled ? 'enabled' : 'off') : undefined,
  }]))
}

/** Rank each hit independently, then show each destination once, in best-hit order. */
export function createSearch(
  bundles: readonly BundleInfo[], items: readonly BuiltIn[], language: string, plugins: readonly PluginInfo[] = [],
) {
  const live = new Map<string, PluginInfo>(plugins.map(entry => [entry.entryId, entry]))
  const candidates: Candidate[] = items.map(item => ({
    target: { kind: 'item', item },
    keys: {
      fuzzy: [item.label, item.id, ...localizedValues(item.meta?.title)],
      substring: localizedValues(item.meta?.description),
    },
  }))
  for (const bundle of bundles) {
    const target: Target = { kind: 'bundle', bundle }
    candidates.push({
      target,
      keys: {
        fuzzy: [bundle.name, ...localizedValues(bundle.meta?.title)],
        substring: [bundle.description, ...localizedValues(bundle.meta?.description)],
      },
    })
    const members = memberDetails(bundle, live, language)
    for (const row of bundle.rows) {
      candidates.push({
        target,
        keys: {
          fuzzy: [row.rowId, row.moduleName, ...localizedValues(row.meta?.title)],
          substring: localizedValues(row.meta?.description),
        },
        member: members.get(row.rowId),
      })
    }
  }
  const index = new TextSearchIndex(candidates, candidate => candidate.keys)
  return (query: string): Result[] => {
    const showMembers = query.trim() !== ''
    const grouped = new Map<Target, Result>()
    for (const { target, member } of index.search(query)) {
      const result = grouped.get(target) ?? { target, members: [] }
      if (showMembers && member) result.members.push(member)
      grouped.set(target, result)
    }
    return [...grouped.values()]
  }
}
