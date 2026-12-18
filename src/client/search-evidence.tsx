// Shared source distributed by tools/dsh-plugin-ts/sync-template.mts.
import { useMemo, type ReactNode } from 'react'
import type { MatchReason, TextRange } from '../lib/search-match.js'

const reasonKeys = {
  title: 'matchTitle', description: 'matchDescription', alias: 'matchAlias', identifier: 'matchIdentifier',
} as const
export type ReasonLabel = (reason: MatchReason) => string

export function useReasonLabel(active: string, t: (key: typeof reasonKeys[keyof typeof reasonKeys]) => string): ReasonLabel {
  return useMemo(() => {
    const languages = new Intl.DisplayNames(active, { type: 'language' })
    return ({ kind, language }) => {
      const field = t(reasonKeys[kind])
      if (!language) return field
      // Third-party metadata may contain a locale tag unknown to Intl.
      let name = language
      try { name = languages.of(language) ?? language } catch { /* retain the literal tag */ }
      return `${name} · ${field}`
    }
  }, [active, t])
}

export function marked(text: string, ranges: readonly TextRange[] = []): ReactNode {
  if (!ranges.length) return text
  const nodes: ReactNode[] = []
  let offset = 0
  for (const { start, end } of ranges) {
    nodes.push(text.slice(offset, start), <mark className="dsh-search-mark" key={start}>{text.slice(start, end)}</mark>)
    offset = end
  }
  return [...nodes, text.slice(offset)]
}

export function MatchReasons({ reasons, label }: { reasons: MatchReason[]; label: ReasonLabel }) {
  return reasons.map((reason, i) => (
    <span className="dsh-search-reason" key={i}>
      {label(reason)} · <bdi lang={reason.language}>{marked(reason.text, reason.ranges)}</bdi>
    </span>
  ))
}
