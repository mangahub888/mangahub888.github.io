import * as React from "react"

export interface DataVersionInfo {
  version: number
  updatedAt?: string
  actor?: string
  action?: string
}

export interface SaveFailure {
  message: string
  actionName: string
}

interface SyncState {
  savingCount: number
  failure: SaveFailure | null
  localVersion: DataVersionInfo | null
  serverVersion: DataVersionInfo | null
  dismissedVersion: number
}

let state: SyncState = {
  savingCount: 0,
  failure: null,
  localVersion: null,
  serverVersion: null,
  dismissedVersion: 0,
}

const listeners = new Set<() => void>()

function setState(patch: Partial<SyncState>) {
  state = { ...state, ...patch }
  listeners.forEach((l) => l())
}

export function subscribeSync(l: () => void) {
  listeners.add(l)
  return () => {
    listeners.delete(l)
  }
}

export function getSyncState() {
  return state
}

export function useSyncState(): SyncState {
  return React.useSyncExternalStore(subscribeSync, getSyncState, getSyncState)
}

export function normalizeDataVersion(raw: any): DataVersionInfo | null {
  if (!raw || typeof raw !== "object") return null
  const v = Number(raw.version)
  if (!Number.isFinite(v)) return null
  return { version: v, updatedAt: raw.updatedAt, actor: raw.actor, action: raw.action }
}

/** Version of the data currently displayed (after load/refresh/own save). */
export function setLocalDataVersion(raw: any) {
  const info = normalizeDataVersion(raw)
  if (!info) return
  const patch: Partial<SyncState> = { localVersion: info }
  if (!state.serverVersion || info.version >= state.serverVersion.version) {
    patch.serverVersion = info
  }
  setState(patch)
}

export function setServerDataVersion(raw: any) {
  const info = normalizeDataVersion(raw)
  if (!info) return
  if (!state.serverVersion || info.version >= state.serverVersion.version) {
    setState({ serverVersion: info })
  }
}

export function dismissDataUpdate(version: number) {
  setState({ dismissedVersion: version })
}

export function beginSaving() {
  setState({ savingCount: state.savingCount + 1 })
}

export function endSaving() {
  setState({ savingCount: Math.max(0, state.savingCount - 1) })
}

export function setSaveFailure(f: SaveFailure | null) {
  setState({ failure: f })
}

export function isSaving() {
  return state.savingCount > 0
}

/** Format as Buddhist-era dd/mm/yyyy HH:mm */
export function formatThaiDateTime(iso?: string): string {
  if (!iso) return "-"
  const d = new Date(iso)
  if (isNaN(d.getTime())) return "-"
  const p = (n: number) => String(n).padStart(2, "0")
  return `${p(d.getDate())}/${p(d.getMonth() + 1)}/${d.getFullYear() + 543} ${p(d.getHours())}:${p(d.getMinutes())}`
}

// beforeunload warning while saving
if (typeof window !== "undefined") {
  window.addEventListener("beforeunload", (e) => {
    if (state.savingCount > 0 || state.failure) {
      e.preventDefault()
      e.returnValue = ""
    }
  })
}
