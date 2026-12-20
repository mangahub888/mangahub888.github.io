import {
  beginSaving,
  endSaving,
  setSaveFailure,
  setLocalDataVersion,
  setServerDataVersion,
} from "@/lib/dataSync"

export const DEFAULT_GAS_URL =
  "https://script.google.com/macros/s/AKfycbzG1H1eBoTsF7Omfso8v23N6HidWXU4kS-yyf0xDunb2BoZgPiUYPIOO2vMLSvYWwHsnw/exec"

const STORAGE_PASSCODE_KEY = "mangahub_passcode"
const STORAGE_GAS_URL_KEY = "mangahub_gas_url"
const STORAGE_ACTOR_KEY = "mangahub_actor"
const STORAGE_ACTOR_ROLE_KEY = "mangahub_actor_role"

export function getSavedPasscode(): string {
  return localStorage.getItem(STORAGE_PASSCODE_KEY) || ""
}

export function setSavedPasscode(code: string) {
  if (code) {
    localStorage.setItem(STORAGE_PASSCODE_KEY, code.trim())
  } else {
    localStorage.removeItem(STORAGE_PASSCODE_KEY)
  }
}

export function getActorName(): string {
  try {
    return localStorage.getItem(STORAGE_ACTOR_KEY) || ""
  } catch {
    return ""
  }
}

export function setActorName(name: string) {
  try {
    if (name && name.trim()) {
      localStorage.setItem(STORAGE_ACTOR_KEY, name.trim())
    } else {
      localStorage.removeItem(STORAGE_ACTOR_KEY)
    }
  } catch {
    // Ignore storage errors
  }
}

export function getActorRole(): string {
  try {
    return localStorage.getItem(STORAGE_ACTOR_ROLE_KEY) || ""
  } catch {
    return ""
  }
}

export function setActorRole(role: string) {
  try {
    if (role && role.trim()) {
      localStorage.setItem(STORAGE_ACTOR_ROLE_KEY, role.trim())
    } else {
      localStorage.removeItem(STORAGE_ACTOR_ROLE_KEY)
    }
  } catch {
    // Ignore storage errors
  }
}

export function getGasUrl(): string {
  return localStorage.getItem(STORAGE_GAS_URL_KEY) || DEFAULT_GAS_URL
}

export function setGasUrl(url: string) {
  if (url && url.trim() !== DEFAULT_GAS_URL) {
    localStorage.setItem(STORAGE_GAS_URL_KEY, url.trim())
  } else {
    localStorage.removeItem(STORAGE_GAS_URL_KEY)
  }
}

function isTransientGasError(err: any): boolean {
  if (!err) return false
  const code = String(err.code || "").toUpperCase()
  if (code === "INVALID_PASSCODE" || code === "UNAUTHORIZED" || code === "VALIDATION_ERROR") {
    return false
  }
  if (err.name === "AbortError" || err.name === "TypeError") return true
  const msg = String(err.message || "").toLowerCase()
  return (
    msg.includes("failed to fetch") ||
    msg.includes("network") ||
    msg.includes("timeout") ||
    msg.includes("timed out") ||
    msg.includes("empty response") ||
    msg.includes("lock") ||
    msg.includes("busy") ||
    msg.includes("too many") ||
    msg.includes("http error: 429") ||
    msg.includes("http error: 500") ||
    msg.includes("http error: 502") ||
    msg.includes("http error: 503") ||
    msg.includes("http error: 504")
  )
}

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

const WRITE_ACTION_PATTERN = /^(ADD_|UPDATE_|DELETE_|BULK_)/
const WRITE_ACTIONS = new Set([
  "IMPORT_FROM_MANGA_LIST",
  "CLEAR_MANGA_SALES",
  "COMPLETE_RAW_TRACKER_CHAPTER",
  "SUBMIT_PAYOUT_CLAIM",
  "SYNC_AND_CALCULATE_MONTHLY_PL",
  "SYNC_PAID_CLAIMS_TO_BUDGET",
  "SAVE_CHAPLY_GROWTH_DATA",
  "SAVE_KAIREW_GROWTH_DATA",
  "SAVE_READREALM_GROWTH_DATA",
  "SAVE_PROJECT_IDEAS_DATA",
])

export function isWriteAction(action: string): boolean {
  return WRITE_ACTION_PATTERN.test(action) || WRITE_ACTIONS.has(action)
}

// Serialize writes so they never interleave
let writeChain: Promise<unknown> = Promise.resolve()

export async function callGasApi<T = any>(
  action: string,
  payload: any = {},
  customPasscode?: string
): Promise<T> {
  if (!isWriteAction(action)) {
    return rawCallGasApi<T>(action, payload, customPasscode)
  }

  beginSaving()
  const run = async (): Promise<T> => {
    // eslint-disable-next-line no-constant-condition
    while (true) {
      try {
        return await rawCallGasApi<T>(action, payload, customPasscode)
      } catch (err: any) {
        const code = String(err?.code || "").toUpperCase()
        if (code === "INVALID_PASSCODE" || code === "UNAUTHORIZED" || code === "VALIDATION_ERROR") {
          throw err
        }
        const choice = await askSaveFailure(err?.message || "บันทึกไม่สำเร็จ", action)
        if (choice === "cancel") {
          const e: any = new Error("ยกเลิกการบันทึก — ข้อมูลยังไม่ถูกบันทึกลงชีท")
          e.code = "SAVE_CANCELLED"
          throw e
        }
      }
    }
  }
  const next = writeChain.then(run, run)
  writeChain = next.catch(() => undefined)
  try {
    return await next
  } finally {
    endSaving()
  }
}

function askSaveFailure(message: string, actionName: string): Promise<"retry" | "cancel"> {
  return new Promise((resolve) => {
    setSaveFailure({ message, actionName })
    pendingFailureResolver = (c) => {
      setSaveFailure(null)
      resolve(c)
    }
  })
}

let pendingFailureResolver: ((c: "retry" | "cancel") => void) | null = null

export function resolveSaveFailure(choice: "retry" | "cancel") {
  const r = pendingFailureResolver
  pendingFailureResolver = null
  r?.(choice)
}

async function rawCallGasApi<T = any>(
  action: string,
  payload: any = {},
  customPasscode?: string
): Promise<T> {
  const url = getGasUrl()
  const passcode = customPasscode !== undefined ? customPasscode : getSavedPasscode()

  // Inject actor into object payloads when not explicitly provided
  let enrichedPayload = payload
  if (payload && typeof payload === "object" && !Array.isArray(payload)) {
    const savedActor = getActorName()
    if (!payload.actor && savedActor) {
      enrichedPayload = { ...payload, actor: savedActor }
    }
  }

  // Non-idempotent trigger/job actions must never be retried automatically,
  // otherwise a transient network/CORS glitch spawns duplicate GitHub Actions runs.
  const isNonIdempotentTrigger = action.startsWith("TRIGGER_") || action.startsWith("RUN_")
  const maxRetries = isNonIdempotentTrigger ? 0 : 2
  let lastError: any = null

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    const controller = new AbortController()
    // GAS cold-start + sheet I/O can easily take 30-50s; use 55s to stay under GAS's 60s limit
    const timeoutId = window.setTimeout(() => controller.abort(), 55000)

    try {
      const response = await fetch(url, {
        method: "POST",
        // text/plain prevents CORS preflight OPTIONS request which GAS doesn't handle
        headers: {
          "Content-Type": "text/plain;charset=utf-8",
        },
        body: JSON.stringify({
          action,
          payload: enrichedPayload,
          passcode,
        }),
        signal: controller.signal,
        // Explicitly omit credentials so the GAS redirect carries CORS headers correctly
        credentials: "omit",
      })

      if (!response.ok) {
        throw new Error(`HTTP Error: ${response.status}`)
      }

      const text = await response.text()
      if (!text || !text.trim()) {
        throw new Error("Empty response received from GAS server")
      }

      // GAS occasionally returns an HTML error/timeout page instead of JSON
      // (e.g. when the script exceeds its own 30s execution limit).
      // Treat it as a transient network error so the write-chain can retry.
      if (text.trimStart().startsWith("<")) {
        throw new Error("เซิร์ฟเวอร์ GAS ตอบกลับเป็น HTML (อาจ timeout หรือ cold-start) กรุณาลองใหม่")
      }

      let result: any
      try {
        result = JSON.parse(text)
      } catch {
        throw new Error(`Failed to parse GAS response as JSON: ${text.slice(0, 150)}`)
      }

      if (result.status === "error" || (result.status && result.status !== "success" && result.status !== "ok")) {
        const err: any = new Error(result.message || "เกิดข้อผิดพลาดจากเซิร์ฟเวอร์ GAS")
        err.code = result.code
        throw err
      }

      const dv = result.dataVersion ?? result.data?.dataVersion
      if (dv) {
        if (isWriteAction(action) || action === "GET_DASHBOARD_DATA") {
          setLocalDataVersion(dv)
        } else {
          setServerDataVersion(dv)
        }
      }

      return (result.data !== undefined ? result.data : result) as T
    } catch (err: any) {
      lastError =
        err?.name === "AbortError"
          ? new Error("การเชื่อมต่อเซิร์ฟเวอร์หมดเวลา (Timeout) กรุณาลองใหม่อีกครั้ง")
          : err

      if (attempt < maxRetries && isTransientGasError(err)) {
        await sleep(700 * Math.pow(2, attempt))
        continue
      }
      throw lastError
    } finally {
      window.clearTimeout(timeoutId)
    }
  }

  throw lastError || new Error("เกิดข้อผิดพลาดในการเชื่อมต่อเซิร์ฟเวอร์ GAS")
}
