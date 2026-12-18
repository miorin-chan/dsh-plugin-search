import type { LocaleRuntime, TranslateNS } from '@deepseek-ai/dsh-client-locale/client'
import {
  Button, IconChevronRightOutlineRegular, PluginArtworkDefault, PluginArtworkLoop,
  PluginArtworkSearch, PluginArtworkSubagent, PluginArtworkTerminal, Tag,
} from '@deepseek-ai/dsh-client-ui-primitives'
import { useId, useState, type KeyboardEventHandler, type ReactNode } from 'react'
import type { Member, Result, Target } from './search.js'

const PREVIEW_COUNT = 3

interface RowProps {
  id: string
  result: Result
  query: string
  terms: RegExp | undefined
  t: TranslateNS<'dsh-plugin-search'>
  manager: TranslateNS<'pluginManager'>
  resolveText: LocaleRuntime['resolveText']
  onOpen: () => void
  onKey: KeyboardEventHandler<HTMLButtonElement>
}

/** Highlight literal occurrences only. The index also accepts fuzzy and translated hits. */
export function highlightTerms(query: string): RegExp | undefined {
  const words = query.normalize('NFKC').trim().split(/\s+/u).filter(Boolean)
  if (!words.length || query.length > 512) return
  const literals = words.sort((a, b) => b.length - a.length).map(word => word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
  return new RegExp(`(${literals.join('|')})`, 'iu')
}

function highlighted(text: string, terms?: RegExp): ReactNode {
  return terms ? text.split(terms).map((part, i) => i % 2 ? <mark key={i}>{part}</mark> : part) : text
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

function Summary({ title, description, identifier, terms, badge, version }: {
  title: string; description?: string; identifier: string; terms?: RegExp; badge?: ReactNode; version?: string
}) {
  const showId = terms?.test(identifier) && identifier !== title && !terms.test(title)
  return <span className="dps-copy">
    <span className="dps-heading">
      <span className="dps-title">{highlighted(title, terms)}</span>
      {version && <span className="dps-version">{version}</span>}
      {badge}
    </span>
    {description && <span className="dps-description">{highlighted(description, terms)}</span>}
    {showId && <span className="dps-id">{highlighted(identifier, terms)}</span>}
  </span>
}

function badgeFor(status: Member['status'], { t, manager }: Pick<RowProps, 't' | 'manager'>) {
  if (status === 'failed') return <Tag tone="warning">{manager('statusProblem')}</Tag>
  if (status === 'off') return <Tag>{manager('partOff')}</Tag>
  if (status === 'enabled') return <Tag tone="success">{t('enabled')}</Tag>
}

function packageBadge(target: Target, props: RowProps) {
  if (target.kind !== 'bundle') return
  const pkg = target.bundle
  if (pkg.availability === 'missing') {
    return <Tag>{props.manager(pkg.installed ? 'statusMissingFiles' : 'statusNotInstalled')}</Tag>
  }
  if (pkg.error) return badgeFor('failed', props)
  if (!pkg.enabled) return badgeFor('off', props)
  if (props.terms) return badgeFor('enabled', props)
}

export function ResultRow(props: RowProps) {
  const { result: { target, members }, terms, id, t, manager, resolveText, onOpen, onKey } = props
  const [expandedFor, setExpandedFor] = useState<string>()
  const expanded = expandedFor === props.query
  const memberList = useId()
  const pkg = target.kind === 'bundle' ? target.bundle : undefined
  const item = target.kind === 'item' ? target.item : undefined
  const title = item?.label || (pkg?.meta?.title && resolveText(pkg.meta.title)) || id
  const meta = item?.meta ?? pkg?.meta
  const description = (meta?.description && resolveText(meta.description)) || (item ? manager('basicTitle') : pkg?.description)
  const visible = expanded ? members : members.slice(0, PREVIEW_COUNT)
  return <li>
    <button type="button" data-plugin-search-result={id} className="dps-result" onClick={onOpen} onKeyDown={onKey}>
      <span className="dps-parent">
        <span className="dps-art" aria-hidden="true"><Artwork src={meta?.icon} item={item?.id} size={36} /></span>
        <Summary title={title} description={description} identifier={item?.id ?? id} terms={terms}
          version={pkg?.version && terms ? manager('versionTag', { version: pkg.version }) : undefined}
          badge={packageBadge(target, props)} />
        <IconChevronRightOutlineRegular size={14} aria-hidden="true" />
      </span>
      {visible.length > 0 && <span className="dps-members" id={memberList}>
        <span className="dps-match-count">{t('members', { count: String(members.length) })}</span>
        {visible.map(member => <span className="dps-member" key={member.rowId}>
          <span className="dps-art" aria-hidden="true"><Artwork src={member.icon} size={15} /></span>
          <Summary title={member.title} description={member.description} terms={terms}
            identifier={terms?.test(member.moduleName) ? member.moduleName : member.rowId}
            badge={badgeFor(member.status, props)} />
        </span>)}
      </span>}
    </button>
    {members.length > PREVIEW_COUNT && <Button size="sm" className="dps-more" aria-controls={memberList}
      aria-expanded={expanded} onKeyDown={onKey} onClick={() => setExpandedFor(expanded ? undefined : props.query)}>
      {expanded ? manager('versionsCollapse') : t('more', { count: String(members.length - PREVIEW_COUNT) })}
    </Button>}
  </li>
}
