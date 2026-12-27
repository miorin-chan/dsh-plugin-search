import type { BundleInfo, ClientRemote } from '@deepseek-ai/dsh-api-remotes/client'
import type { TranslateNS } from '@deepseek-ai/dsh-client-locale/client'
import { Button, IconTrashOutlineRegular, Modal, StateDot, Toast, Tooltip } from '@deepseek-ai/dsh-client-ui-primitives'
import { useLayoutEffect, useRef, useState } from 'react'
import { changeNotice } from '@miorin/dsh-plugin-manager-ui/plugin-switches'

type Manager = Pick<ClientRemote['pluginManager'], 'listBundles' | 'removeBundle'>
type Translate = TranslateNS<'pluginManager'>
type Target = { bundle: BundleInfo; title: string }

/** A running bundle has to be switched off first. Official and Host-managed bundles keep to their own pages. */
export function canUninstall(bundle: BundleInfo): boolean {
  return bundle.installed && !bundle.enabled && !bundle.official && bundle.removable && bundle.readOnlyReason === undefined
}

/** Compare with the live inventory first: another window can enable or replace the bundle behind an open dialog. */
async function uninstall(manager: Manager, { bundle, title }: Target, t: Translate, changed: string, allowed: () => boolean): Promise<string | undefined> {
  const failure = (reason: string) => `${title} · ${t('failedUninstall', { reason: reason || t('reasonOperationError') })}`
  try {
    const inventory = await manager.listBundles({})
    if (!inventory.ok) return failure(inventory.error.message)
    const current = inventory.value.find(item => item.name === bundle.name)
    if (!allowed() || !current || !canUninstall(current) || current.source !== bundle.source || current.version !== bundle.version) {
      return `${title} · ${changed}`
    }
    const answer = await manager.removeBundle(bundle.name)
    return answer.ok ? changeNotice(answer.value, title, t, failure) : failure(answer.error.message)
  } catch (error) {
    return failure(error instanceof Error ? error.message : '')
  }
}

/** The native detail page's trash button and confirmation, sized for a list row. */
export function useUninstall({ manager, t, changedLabel, canRemove, busy, refresh }: {
  manager: Manager
  t: Translate
  changedLabel: string
  canRemove: boolean
  busy: boolean
  refresh: () => void | Promise<void>
}) {
  const [target, setTarget] = useState<Target>()
  const [pending, setPending] = useState<string>()
  const [notice, setNotice] = useState<string>()
  const removing = useRef(false)
  const allowed = useRef(false)
  useLayoutEffect(() => {
    allowed.current = canRemove && !busy
    if (!allowed.current) setTarget(undefined)
    return () => { allowed.current = false }
  }, [canRemove, busy])
  const close = () => setTarget(undefined)

  async function confirm() {
    if (!target || removing.current || !allowed.current) return
    removing.current = true
    close()
    setPending(target.bundle.name)
    setNotice(undefined)
    setNotice(await uninstall(manager, target, t, changedLabel, () => allowed.current))
    // A lost reply can still have removed the bundle. Reconcile even without a change event.
    try { await refresh() } catch { setNotice(t('refreshError')) }
    removing.current = false
    setPending(undefined)
  }

  return {
    busy: pending !== undefined,
    button(bundle: BundleInfo, title: string, disabled: boolean) {
      if (!canRemove || !canUninstall(bundle)) return null
      const label = t('uninstallLabel', { name: title })
      const active = pending === bundle.name
      return <Tooltip label={label} side="top" portal delayMs={200}>
        <Button variant="outline" size="sm" className="dps-uninstall" data-plugin-uninstall={bundle.name}
          aria-haspopup="dialog" aria-label={label} aria-busy={active} disabled={busy || disabled || pending !== undefined}
          icon={active ? <StateDot state="ongoing" /> : <IconTrashOutlineRegular size={13} aria-hidden />}
          onClick={() => { if (allowed.current && !disabled && !removing.current) setTarget({ bundle, title }) }} />
      </Tooltip>
    },
    /** Kept outside the rows, so a refresh behind the dialog cannot unmount it. */
    dialog: <>
      <Modal open={canRemove && target !== undefined} onClose={close} closeLabel={t('close')}
        title={t('confirmUninstallTitle', { name: target?.title ?? '' })} description={t('confirmUninstallDescription')}
        footer={<>
          <Button variant="outline" onClick={close}>{t('cancel')}</Button>
          <Button variant="primary" className="dps-uninstall-confirm" onClick={() => { void confirm() }}>{t('confirmUninstall')}</Button>
        </>} />
      {notice && <Toast text={notice} holdMs={Math.min(8000, Math.max(3000, notice.length * 80))} onDone={() => setNotice(undefined)} />}
    </>,
  }
}

export type Uninstall = ReturnType<typeof useUninstall>

// Danger colors follow .danger and .dangerButton in @deepseek-ai/dsh-client-ui-plugin-manager@0.3.0-rc.4,
// src/client/PluginManagerPage.module.css. The confirmation is portaled out of the search panel.
export const UNINSTALL_CSS = `
.dps-uninstall.dps-uninstall {
  position: relative; z-index: 1; flex: none; width: 28px; padding: 0; color: var(--dsw-alias-state-error-primary);
  --dsh-button-outline-color: color-mix(in srgb, var(--dsw-alias-state-error-primary) 30%, transparent);
  --dsw-alias-interactive-bg-hover: color-mix(in srgb, var(--dsw-alias-state-error-primary) 8%, transparent);
}
.dps-uninstall-confirm.dps-uninstall-confirm {
  --dsw-alias-button-primary-fill: var(--dsw-alias-state-error-primary);
  --dsw-alias-button-primary-hover: var(--dsw-alias-state-error-primary);
}
@media (pointer: coarse) {
  .dps-uninstall.dps-uninstall { width: 36px; height: 36px; }
}
`
