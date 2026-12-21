import type { BundleInfo, ClientRemote, PluginInfo } from '@deepseek-ai/dsh-api-remotes/client'
import type { TranslateNS } from '@deepseek-ai/dsh-client-locale/client'
import { StateDot, Switch, Toast, type StateDotState } from '@deepseek-ai/dsh-client-ui-primitives'
import type { ChangeResult, ManagementError } from '@deepseek-ai/dsh-plugin-manager/types'
import { useId, useLayoutEffect, useMemo, useRef, useState } from 'react'

type Translate = TranslateNS<'pluginManager'>
type Target = { kind: 'bundle'; id: string } | { kind: 'row'; id: PluginInfo['entryId']; rowId: string }
type Phase = { dot: StateDotState; label: string }

interface Options {
  manager: ClientRemote['pluginManager']
  t: Translate
  enabledLabel: string
  deniedLabel: string
  plugins: readonly PluginInfo[]
  canSetBundles: boolean
  canSetPlugins: boolean
  busy: boolean
  refresh: () => void | Promise<void>
}

export type PluginSwitches = ReturnType<typeof usePluginSwitches>

function componentPhase(entry: PluginInfo, t: Translate): Phase {
  if (!entry.enabled) return { dot: 'idle', label: t('partOff') }
  switch (entry.fiberPhase) {
    case 'active': return { dot: 'done', label: t('rowPhaseActive') }
    case 'pending': return { dot: 'idle', label: t('rowPhasePending') }
    case 'failed': return { dot: 'error', label: t('rowPhaseFailed') }
    case 'loading': return { dot: 'ongoing', label: t('rowPhaseLoading') }
    case 'unloading': return { dot: 'ongoing', label: t('rowPhaseUnloading') }
    default: return { dot: 'idle', label: t('rowStateIdle') }
  }
}

function reason(error: ManagementError | undefined, t: Translate): string {
  switch (error?.code) {
    case 'management-required': return t('reasonManagementRequired')
    case 'unaddressable': return t('reasonUnaddressable')
    case 'unknown-plugin': return t('reasonUnknownPlugin')
    case 'incompatible-version': return t('reasonIncompatibleVersionUnnamed')
    case 'unsupported-platform': return t('reasonUnsupportedPlatform')
    case 'bundle-in-use': return t('reasonBundleInUse')
    case 'not-removable': return t('reasonNotRemovable')
    case 'stop-profile': return t('reasonStopProfile')
    default: return error?.diagnostic || t('reasonOperationError')
  }
}

/** Word a manager result for a toast. An applied change needs no notice. */
export function changeNotice(result: ChangeResult, name: string, t: Translate, failure: (detail: string) => string) {
  switch (result.application) {
    case 'applied': return undefined
    case 'overridden': return t('overriddenNotice', { name })
    case 'cancelled': return t('installCancelledShort')
    case 'failed': return failure(reason(result.error, t))
    case 'restart-required': {
      const keys = {
        'no-hmr': 'restartReasonNoHmr', 'package-moved': 'restartReasonPackageMoved',
        'host-module': 'restartReasonHostModule', 'unmanaged-plugin': 'restartReasonUnmanagedPlugin',
        'module-comparison': 'restartReasonModuleComparison',
      } as const
      return t('restartNotice', { reason: result.restartReason ? t(keys[result.restartReason]) : '' })
    }
  }
}

function Control({ target, phase, checked, label, pending, disabled, hint, diagnostic, onChange }: {
  target: Target; phase: Phase; checked: boolean; label: string
  pending: boolean; disabled: boolean; hint?: string; diagnostic?: string; onChange: (next: boolean) => void
}) {
  const stateId = useId()
  const group = useRef<HTMLSpanElement>(null)
  // Disabled buttons lose keyboard focus. Keep it here only until the user moves on or the switch is ready.
  function change(next: boolean) {
    if (disabled || next === checked) return
    if (group.current?.querySelector('[role="switch"]:focus-visible')) group.current.focus({ preventScroll: true })
    onChange(next)
  }
  useLayoutEffect(() => {
    const node = group.current
    if (!disabled && node && node.ownerDocument.activeElement === node) {
      node.querySelector<HTMLButtonElement>('[role="switch"]')?.focus({ preventScroll: true })
    }
  }, [disabled])
  return <span className="dsh-plugin-switches" ref={group} tabIndex={-1} aria-busy={pending}
    data-plugin-toggle-bundle={target.kind === 'bundle' ? target.id : undefined}
    data-plugin-toggle-row={target.kind === 'row' ? target.rowId : undefined}>
    <span className="dsh-plugin-phase" id={stateId} data-phase={phase.dot} title={diagnostic}>
      <StateDot state={pending ? 'ongoing' : phase.dot} />{phase.label}
    </span>
    <Switch label={label} describedBy={stateId} checked={checked} title={hint} disabled={disabled} onChange={change} />
  </span>
}

/** One panel can list the same entry under several parents. Always read checked state from the Host. */
export function usePluginSwitches({ manager, t, plugins, enabledLabel, deniedLabel, canSetBundles, canSetPlugins, busy, refresh }: Options) {
  const entries = useMemo(() => new Map(plugins.map(entry => [entry.entryId, entry])), [plugins])
  const [pending, setPending] = useState<Target>()
  const [notice, setNotice] = useState<string>()
  const writing = useRef(false)

  async function write(target: Target, name: string, enabled: boolean) {
    if (writing.current) return
    writing.current = true
    setPending(target)
    setNotice(undefined)
    const key = target.kind === 'row' ? enabled ? 'failedRowEnable' : 'failedRowDisable' : enabled ? 'failedEnable' : 'failedDisable'
    const failure = (detail: string) => `${name} · ${t(key, { reason: detail || t('reasonOperationError') })}`
    try {
      const answer = target.kind === 'row'
        ? await manager.setPluginEnabled(target.id, enabled)
        : await manager.setBundleEnabled(target.id, enabled)
      setNotice(answer.ok ? changeNotice(answer.value, name, t, failure) : failure(answer.error.message))
    } catch (error) {
      setNotice(failure(error instanceof Error ? error.message : ''))
    } finally {
      // A lost reply can still have changed the profile. Reconcile even without a change event.
      try { await refresh() } catch { setNotice(t('refreshError')) }
      writing.current = false
      setPending(undefined)
    }
  }

  function control(target: Target, name: string, checked: boolean, phase: Phase, locked?: string, diagnostic?: string) {
    const allowed = target.kind === 'row' ? canSetPlugins : canSetBundles
    const disabled = busy || pending !== undefined || !allowed || locked !== undefined
    return <Control target={target} phase={phase} checked={checked}
      label={t(target.kind === 'row' ? 'partToggle' : 'enableToggle', { name })}
      pending={pending?.kind === target.kind && pending.id === target.id} disabled={disabled}
      hint={locked ?? (allowed ? undefined : deniedLabel)} diagnostic={diagnostic}
      onChange={next => { void write(target, name, next) }} />
  }

  return {
    busy: pending !== undefined,
    notice: notice ? <Toast text={notice} holdMs={Math.min(8000, Math.max(3000, notice.length * 80))} onDone={() => setNotice(undefined)} /> : null,
    bundle(bundle: BundleInfo | undefined, title: string) {
      // Catalog installs and repairs belong to the manager's own confirmation flow.
      if (!bundle || bundle.availability === 'missing') return null
      const locked = bundle.readOnlyReason ? reason({ code: bundle.readOnlyReason }, t)
        : !bundle.enabled && bundle.error ? reason(bundle.error, t) : undefined
      const phase: Phase = bundle.error ? { dot: 'error', label: t('statusProblem') }
        : bundle.enabled ? { dot: 'done', label: enabledLabel } : { dot: 'idle', label: t('partOff') }
      return control({ kind: 'bundle', id: bundle.name }, title, bundle.enabled, phase, locked, bundle.error?.diagnostic)
    },
    row(bundle: BundleInfo | undefined, rowId: string, title: string) {
      if (!bundle || bundle.availability === 'missing') return null
      const rows = bundle.rows.filter(row => row.rowId === rowId)
      if (rows.length !== 1) return null
      if (!bundle.enabled) return <span className="dsh-plugin-phase" data-plugin-toggle-row={rowId}>
        <StateDot state="idle" />{t('partOff')}
      </span>
      const id = rows[0].entryId
      const entry = id && entries.get(id)
      if (!entry) return null
      const locked = entry.readOnlyReason ? reason({ code: entry.readOnlyReason }, t) : undefined
      return control({ kind: 'row', id: entry.entryId, rowId }, title, entry.enabled, componentPhase(entry, t), locked, entry.diagnostic)
    },
  }
}

export const PLUGIN_SWITCH_CSS = `
.dsh-plugin-switches, .dsh-plugin-phase {
  display: inline-flex; align-items: center; min-width: 0; max-width: 100%; gap: 16px;
}
.dsh-plugin-phase {
  gap: 6px; font-size: 12.5px; line-height: 18px; font-weight: 400;
  color: var(--dsw-alias-label-secondary); overflow-wrap: anywhere;
}
.dsh-plugin-phase[data-phase="error"] { color: var(--dsw-alias-state-error-primary); }
.dsh-plugin-phase > *, .dsh-plugin-switches > [role="switch"] { flex: none; }
@media (pointer: coarse) {
  .dsh-plugin-switches { min-height: 36px; }
  .dsh-plugin-switches > [role="switch"]::before { content: ''; position: absolute; inset: -8px 0; }
}
`
