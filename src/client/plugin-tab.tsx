// Shared source distributed by tools/dsh-plugin-ts/sync-template.mts.
import type { Context } from '@deepseek-ai/cordis'
import type { LocaleRuntime } from '@deepseek-ai/dsh-client-locale/client'
import type {} from '@deepseek-ai/dsh-client-ui-plugin-manager/client'
import type { SlotRegistry } from '@deepseek-ai/dsh-client-ui-renderer/client'
import type { PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots'
import { useSyncExternalStore, type FC, type ReactNode } from 'react'
import { beforeInstalled, registerTabOrder } from './tab-order.js'

type TabContext = Pick<Context, 'effect'> & { slots: SlotRegistry; locale: LocaleRuntime }
type TabProps = PropsRuntime<'plugins.tab'>
export interface PluginTabOptions {
  readonly id: string
  readonly label: () => string
  /** Optional full localized heading. Omit it for panels with their own header. */
  readonly title?: () => string
  /** Native order for tabs outside the shared group before Installed. */
  readonly order?: number
  readonly Panel: FC<TabProps>
}

const headingStyle = {
  margin: '0 0 16px', overflowWrap: 'anywhere', fontSize: 16, lineHeight: '24px',
  fontWeight: 600, color: 'var(--dsw-alias-label-primary)',
} as const

/** Keep the localized heading separate from the controls reused on a bundle's detail page. */
export function PluginTabPanel({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div style={{ minWidth: 0 }}>
      <h2 style={headingStyle}>{title}</h2>
      {children}
    </div>
  )
}

/** Register a native tab. The panel keeps all host props, including openPackage for the return trip. */
export function registerPluginTab(ctx: TabContext, { id, label, title, order = 0, Panel }: PluginTabOptions): void {
  const priority = beforeInstalled.get(id)
  const subscribe = (notify: () => void) => ctx.locale.subscribe(notify)
  const Tab = title ? function TitledTab(props: TabProps) {
    const heading = useSyncExternalStore(subscribe, title)
    return <PluginTabPanel title={heading}><Panel {...props} /></PluginTabPanel>
  } : Panel

  ctx.effect(() => ctx.slots.inject('plugins.tab', () => ctx.slots.register(
    { name: 'plugins.tab', id, label, order: priority ?? order }, Tab,
  )), `${id}: tab`)
  if (priority !== undefined) ctx.effect(() => registerTabOrder(ctx.slots, priority), `${id}: tab order`)
}
