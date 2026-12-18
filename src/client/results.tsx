import type { LocaleRuntime, TranslateNS } from '@deepseek-ai/dsh-client-locale/client'
import {
  Button, PluginArtworkDefault, PluginArtworkLoop,
  PluginArtworkSearch, PluginArtworkSubagent, PluginArtworkTerminal, Tag,
} from '@deepseek-ai/dsh-client-ui-primitives'
import { useId, useState, type FocusEvent, type KeyboardEventHandler, type ReactNode } from 'react'
import { fuzzySource, type Result } from '../lib/client/search.js'
import { describeMatch, type Match } from '../lib/search-match.js'
import type { SearchFilter } from '../lib/search-state.js'
import type { PluginSwitches } from './plugin-switches.js'
import { marked, MatchReasons, type ReasonLabel } from './search-evidence.js'

const PREVIEW_COUNT = 3

interface RowProps {
  id: string
  result: Result
  query: string
  filter: SearchFilter
  switches: PluginSwitches
  reasonLabel: ReasonLabel
  t: TranslateNS<'dsh-plugin-search'>
  manager: TranslateNS<'pluginManager'>
  resolveText: LocaleRuntime['resolveText']
  onOpen: () => void
  onKey: KeyboardEventHandler<HTMLButtonElement>
}

function Artwork({ src, item, size }: { src?: string; item?: string; size: number }) {
  const [failed, setFailed] = useState<string>()
  switch (item) {
    case 'shell': return <PluginArtworkTerminal size={size} />
    case 'subagent': return <PluginArtworkSubagent size={size} />
    case 'web-search': return <PluginArtworkSearch size={size} />
    case 'agent-loop': return <PluginArtworkLoop size={size} />
  }
  if (src && src !== failed) return <img src={src} alt="" width={size} height={size} onError={() => setFailed(src)} />
  return size === 15 ? <PluginArtworkSubagent size={size} /> : <PluginArtworkDefault size={size} />
}

function Summary({ title, description, hit, reasonLabel, badge, version }: {
  title: string; description?: string; hit: Match; reasonLabel: ReasonLabel; badge?: ReactNode; version?: string
}) {
  const match = describeMatch(hit, title, description, hit.sources.length ? fuzzySource : undefined)
  return <span className="dps-copy">
    <span className="dps-heading">
      <span className="dps-title">{marked(title, match.title)}</span>
      {version && <span className="dps-version">{version}</span>}
      {badge}
    </span>
    {description && <span className="dps-description">{marked(description, match.description)}</span>}
    <MatchReasons reasons={match.reasons} label={reasonLabel} />
  </span>
}

// The focus ring also surrounds the switch, which can wrap below the button on narrow screens.
function revealCard({ currentTarget }: FocusEvent<HTMLButtonElement>) {
  if (currentTarget.matches(':focus-visible')) currentTarget.parentElement?.scrollIntoView({ block: 'nearest' })
}

export function ResultRow(props: RowProps) {
  const { result: { target, members, heading }, switches, reasonLabel, id, t, manager, resolveText, onOpen, onKey } = props
  const [expandedFor, setExpandedFor] = useState<string>()
  const selection = `${props.filter}/${props.query}`
  const expanded = expandedFor === selection
  const memberList = useId()
  const pkg = target.kind === 'bundle' ? target.bundle : undefined
  const item = target.kind === 'item' ? target.item : undefined
  const title = item?.label || (pkg?.meta?.title && resolveText(pkg.meta.title)) || id
  const meta = item?.meta ?? pkg?.meta
  const description = (meta?.description && resolveText(meta.description)) || (item ? manager('basicTitle') : pkg?.description)
  const visible = expanded ? members : members.slice(0, PREVIEW_COUNT)
  const missing = pkg?.availability === 'missing'
  return <li className="dps-result">
    <div className="dps-parent">
      <button type="button" data-plugin-search-result={id} className="dps-open"
        onFocus={revealCard} onClick={onOpen} onKeyDown={onKey}>
        <span className="dps-art" aria-hidden="true"><Artwork src={meta?.icon} item={item?.id} size={36} /></span>
        <Summary title={title} description={description} hit={heading} reasonLabel={reasonLabel}
          version={pkg?.version && props.query.trim() ? manager('versionTag', { version: pkg.version }) : undefined}
          badge={missing && <Tag>{pkg.installed ? manager('statusMissingFiles') : t('notInstalled')}</Tag>} />
      </button>
      {switches.bundle(pkg, title)}
    </div>
    {visible.length > 0 && <div className="dps-members" id={memberList}>
      <span className="dps-match-count">{t('members', { count: String(members.length) })}</span>
      {visible.map(member => {
        const toggle = switches.row(pkg, member.rowId, member.title)
        return <div className="dps-member" key={member.rowId}>
          <button type="button" className="dps-open" onClick={onOpen} onKeyDown={onKey}>
            <span className="dps-art" aria-hidden="true"><Artwork src={member.icon} size={15} /></span>
            <Summary title={member.title} description={member.description} hit={member} reasonLabel={reasonLabel}
              badge={(member.metaError || (!toggle && member.failed)) && <Tag tone="warning">{manager('statusProblem')}</Tag>} />
          </button>
          {toggle}
        </div>
      })}
    </div>}
    {members.length > PREVIEW_COUNT && <Button size="sm" className="dps-more" aria-controls={memberList}
      aria-expanded={expanded} onKeyDown={onKey} onClick={() => setExpandedFor(expanded ? undefined : selection)}>
      {expanded ? manager('versionsCollapse') : t('more', { count: String(members.length - PREVIEW_COUNT) })}
    </Button>}
  </li>
}
