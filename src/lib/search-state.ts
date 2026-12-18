// Shared source distributed by tools/dsh-plugin-ts/sync-template.mts.
export const SEARCH_FILTERS = ['all', 'enabled', 'disabled', 'notInstalled'] as const
export type SearchFilter = typeof SEARCH_FILTERS[number]
export type SearchState = Exclude<SearchFilter, 'all'>

/** A saved switch only takes effect in an enabled package. An unread switch is unknown. */
export function memberState(parent: SearchState | undefined, enabled?: boolean): SearchState | undefined {
  if (parent !== 'enabled') return parent
  if (enabled === undefined) return undefined
  return enabled ? 'enabled' : 'disabled'
}
