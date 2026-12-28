import type { LocaleRuntime, TranslateNS } from '@deepseek-ai/dsh-client-locale/client'
import {
  Button, IconChevronRightOutlineRegular, PluginArtworkDefault, PluginArtworkLoop,
  PluginArtworkSearch, PluginArtworkSubagent, PluginArtworkTerminal, StateDot, Tag, type StateDotState,
} from '@deepseek-ai/dsh-client-ui-primitives'
import { useId, useState, type FocusEvent, type KeyboardEventHandler, type ReactNode } from 'react'
import { fuzzySource, isLocal, type Result, type SearchFilter } from '../lib/client/search.js'
import { describeMatch, type Match } from '@miorin/dsh-plugin-manager-ui/search-match'
import type { PluginSwitches } from '@miorin/dsh-plugin-manager-ui/plugin-switches'
import { marked, MatchReasons, type ReasonLabel } from '@miorin/dsh-plugin-manager-ui/search-evidence'
import type { Uninstall } from './uninstall.js'

const PREVIEW_COUNT = 3

/** What a package row holds beneath itself. `expanded` is missing while a click means something else. */
export interface Unfolding { expanded?: boolean; toggle: () => void; body: ReactNode }
/** Universe decides which packages need a notice, including those outside its catalog. */
export type WorkflowBadge = (name: string, title: string) => ReactNode

interface RowProps {
  id: string
  result: Result
  query: string
  filter: SearchFilter
  switches: PluginSwitches
  removal: Uninstall
  offer?: (name: string) => ReactNode
  packageTag?: (name: string) => ReactNode
  workflowBadge?: WorkflowBadge
  reasonLabel: ReasonLabel
  t: TranslateNS<'dsh-plugin-search'>
  manager: TranslateNS<'pluginManager'>
  resolveText: LocaleRuntime['resolveText']
  /** Takes the place of `onOpen` for the package itself. Its components still open the details. */
  unfolding?: Unfolding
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

function Summary({ title, expanded, description, hit, reasonLabel, badge, version, identifiers, tagLabels }: {
  title: string; expanded?: boolean; description?: string; hit: Match; reasonLabel: ReasonLabel; badge?: ReactNode; version?: string
  identifiers?: string[]
  tagLabels?: readonly string[]
}) {
  const match = describeMatch(hit, title, description, hit.sources.length ? fuzzySource : undefined)
  const reasons = tagLabels ? match.reasons.filter(r => r.kind !== 'alias' || !tagLabels.includes(r.text)) : match.reasons
  const ids = identifiers?.filter(id => id !== title && !reasons.some(reason => reason.text === id))
  return <span className="dps-copy">
    <span className="dps-heading">
      <span className="dps-title">{marked(title, match.title)}</span>
      {expanded !== undefined && <span className="dps-chevron" aria-hidden="true">
        <IconChevronRightOutlineRegular size={12} className={expanded ? 'dps-lowered' : undefined} /></span>}
      {version && <span className="dps-version">{version}</span>}
      {badge}
    </span>
    {description && <span className="dps-description">{marked(description, match.description)}</span>}
    {ids?.length ? <span className="dps-identifier">{ids.join(' · ')}</span> : null}
    <MatchReasons reasons={reasons} label={reasonLabel} />
  </span>
}

function phase(dot: StateDotState, label: string) {
  return <span className="dsh-plugin-phase" data-phase={dot}><StateDot state={dot} />{label}</span>
}

function memberPhase(member: Result['members'][number], manager: RowProps['manager']) {
  if (member.state === 'disabled') return phase('idle', manager('partOff'))
  if (member.state !== 'enabled') return null
  switch (member.phase) {
    case 'active': return phase('done', manager('rowPhaseActive'))
    case 'pending': return phase('idle', manager('rowPhasePending'))
    case 'failed': return phase('error', manager('rowPhaseFailed'))
    case 'loading': return phase('ongoing', manager('rowPhaseLoading'))
    case 'unloading': return phase('ongoing', manager('rowPhaseUnloading'))
    default: return phase('idle', manager('rowStateIdle'))
  }
}

// The focus ring also surrounds the switch, which can wrap below the button on narrow screens.
function revealCard({ currentTarget }: FocusEvent<HTMLButtonElement>) {
  if (currentTarget.matches(':focus-visible')) currentTarget.parentElement?.scrollIntoView({ block: 'nearest' })
}

export function ResultRow(props: RowProps) {
  const { result: { target, members, heading }, switches, removal, offer, reasonLabel, id, t, manager, resolveText, unfolding, onOpen, onKey } = props
  const [expandedFor, setExpandedFor] = useState<string>()
  const selection = `${props.filter}/${props.query}`
  const expanded = expandedFor === selection
  const memberList = useId()
  const hidden = target.kind === 'hidden'
  const pkg = target.kind === 'bundle' || hidden ? target.bundle : undefined
  const catalog = target.kind !== 'item' ? target.catalog : undefined
  const item = target.kind === 'item' ? target.item : undefined
  const title = item?.label || (pkg?.meta?.title && resolveText(pkg.meta.title).trim()) || catalog?.title || id
  const tag = !item && !hidden && props.packageTag?.(id)
  const workflow = !item && !hidden && props.workflowBadge?.(id, title)
  const meta = item?.meta ?? pkg?.meta
  const description = (meta?.description && resolveText(meta.description)) || (item ? manager('basicTitle') : pkg?.description || catalog?.description)
  const visible = expanded ? members : members.slice(0, PREVIEW_COUNT)
  const memberLabel = hidden && !members.some(member => member.terms.length) ? 'bundleMembers' : 'members'
  const moreLabel = members.length <= PREVIEW_COUNT ? undefined
    : expanded ? manager('versionsCollapse') : t('more', { count: String(members.length - PREVIEW_COUNT) })
  const missing = pkg?.availability === 'missing'
  const absent = target.kind !== 'item' && target.state === 'notInstalled'
  const offered = absent && catalog ? offer?.(catalog.name) : undefined
  function content(children: ReactNode, resultId?: string) {
    if (hidden) return <div className="dps-static">{children}</div>
    return <button type="button" data-plugin-search-result={resultId} className="dps-open"
      aria-expanded={resultId ? unfolding?.expanded : undefined}
      onFocus={resultId ? revealCard : undefined} onClick={resultId && unfolding ? unfolding.toggle : onOpen} onKeyDown={onKey}>{children}</button>
  }
  const bundleStatus = !hidden ? switches.bundle(pkg, title)
    : missing ? null
    : target.bundle.error ? phase('error', manager('statusProblem'))
    : target.state === 'enabled' ? phase('done', t('enabled'))
    : target.state === 'disabled' ? phase('idle', manager('partOff')) : null
  return <li className="dps-result">
    <div className="dps-parent">
      {content(<>
        <span className="dps-art" aria-hidden="true"><Artwork src={meta?.icon || catalog?.icon} item={item?.id} size={36} /></span>
        <Summary title={title} expanded={unfolding?.expanded} description={description} hit={heading} reasonLabel={reasonLabel}
          identifiers={hidden ? [id] : undefined}
          tagLabels={tag ? catalog?.tagLabels : undefined}
          version={pkg?.version && props.query.trim() ? manager('versionTag', { version: pkg.version }) : undefined}
          badge={<>
            {tag}
            {pkg && !hidden && isLocal(pkg) && <Tag tone="info">{t('local')}</Tag>}
            {missing && pkg.installed && <Tag>{manager('statusMissingFiles')}</Tag>}
            {absent && !offered && <Tag>{t('notInstalled')}</Tag>}
          </>} />
      </>, id)}
      {workflow && <span className="dps-workflow">{workflow}</span>}
      {pkg && !hidden && removal.button(pkg, title, switches.busy)}
      {offered ? <span className="dps-offer">{offered}</span> : bundleStatus}
    </div>
    {unfolding && <div className="dps-inside">{unfolding.body}</div>}
    {visible.length > 0 && <div className="dps-members" id={memberList}>
      <span className="dps-match-count">{t(memberLabel, { count: String(members.length) })}</span>
      {visible.map(member => {
        const status = hidden ? memberPhase(member, manager) : switches.row(pkg, member.rowId, member.title)
        return <div className="dps-member" key={member.rowId}>
          {content(<>
            <span className="dps-art" aria-hidden="true"><Artwork src={member.icon} size={15} /></span>
            <Summary title={member.title} description={member.description} hit={member} reasonLabel={reasonLabel}
              identifiers={hidden ? [...new Set([member.moduleName, member.rowId])] : undefined}
              badge={(member.metaError || (!status && member.failed)) && <Tag tone="warning">{manager('statusProblem')}</Tag>} />
          </>)}
          {status}
        </div>
      })}
    </div>}
    {moreLabel && <Button size="sm" className="dps-more" aria-controls={memberList}
      aria-label={hidden ? `${moreLabel} · ${title}` : undefined}
      aria-expanded={expanded} onKeyDown={onKey} onClick={() => setExpandedFor(expanded ? undefined : selection)}>
      {moreLabel}
    </Button>}
  </li>
}
