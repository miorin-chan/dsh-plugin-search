// Shared source distributed by tools/dsh-plugin-ts/sync-template.mts.
import { Button } from '@deepseek-ai/dsh-client-ui-primitives'
import { SEARCH_FILTERS, type SearchFilter } from '../lib/search-state.js'

export function SearchFilters({ value, onChange, t }: {
  value: SearchFilter
  onChange: (filter: SearchFilter) => void
  t: (key: 'stateFilter' | SearchFilter) => string
}) {
  return (
    <div className="dsh-search-filters" role="group" aria-label={t('stateFilter')}>
      {SEARCH_FILTERS.map(filter => (
        <Button key={filter} variant="ghost" size="sm" data-search-filter={filter}
          aria-pressed={value === filter} onClick={() => onChange(filter)}>{t(filter)}</Button>
      ))}
    </div>
  )
}

export const SEARCH_FILTER_CSS = `
.dsh-search-filters { display: flex; flex-wrap: wrap; align-items: center; gap: 4px; }
.dsh-search-filters button[data-search-filter] {
  padding-inline: 9px;
  color: var(--dsw-alias-label-secondary);
}
.dsh-search-filters button[data-search-filter][aria-pressed=true] {
  color: var(--dsw-alias-label-primary);
  font-weight: 600;
  background: var(--dsw-alias-interactive-bg-active);
  box-shadow: inset 0 0 0 1px var(--dsw-alias-border-l2);
}
@media (pointer: coarse) {
  .dsh-search-filters button[data-search-filter] { min-height: 36px; }
}
`
