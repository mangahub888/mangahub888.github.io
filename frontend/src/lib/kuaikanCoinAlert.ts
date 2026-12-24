import * as React from "react"
import { useQuery, useQueryClient } from "@tanstack/react-query"
import { callGasApi, getSavedPasscode } from "@/api/gasClient"
import { toast } from "sonner"

export interface KuaikanCoinAlertInfo {
  hasAlert: boolean
  message?: string
  comicTitle?: string
  chapterTitle?: string
  comicId?: string
  requiredCoins?: number | null
  currentBalance?: number | null
  timestamp?: string
  dismissed?: boolean
  vipRequired?: boolean
}

export interface KuaikanVipInfo {
  isVip: boolean
  vipType?: number
  remainedDays?: number
  expireDate?: string
  raw?: any
}

export interface KuaikanWalletDetails {
  nonIosBalance: number
  presentBalance: number
  iosBalance: number
  totalAvailable?: number
}

export interface KuaikanWalletSyncStatus {
  ok: boolean
  checkedAt?: string
  httpStatus?: number | null
  apiCode?: number | string | null
  error?: string
  accountKeys?: string[]
  source?: string
}

export interface KuaikanSessionAuthResponse {
  loggedIn: boolean
  isVip?: boolean
  vipInfo?: KuaikanVipInfo | null
  updatedAt?: string
  cookiePreview?: string
  coinBalance?: number | null
  insufficientCoins?: boolean
  vipRequired?: boolean
  coinAlert?: KuaikanCoinAlertInfo | null
  message?: string
  user?: any
  walletDetails?: KuaikanWalletDetails | null
  walletSync?: KuaikanWalletSyncStatus | null
}

const STORAGE_COIN_ALERT_KEY = "mangahub_kuaikan_coin_alert"
const COIN_ALERT_EVENT = "kuaikan-coin-alert-change"

export function getCachedCoinAlert(): KuaikanCoinAlertInfo | null {
  try {
    const raw = localStorage.getItem(STORAGE_COIN_ALERT_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw)
    return parsed
  } catch {
    return null
  }
}

export function setCachedCoinAlert(alert: KuaikanCoinAlertInfo | null) {
  try {
    if (alert) {
      localStorage.setItem(STORAGE_COIN_ALERT_KEY, JSON.stringify(alert))
    } else {
      localStorage.removeItem(STORAGE_COIN_ALERT_KEY)
    }
  } catch {}
}

export function notifyCoinAlertChange(alert: KuaikanCoinAlertInfo | null) {
  setCachedCoinAlert(alert)
  if (typeof window !== "undefined") {
    window.dispatchEvent(
      new CustomEvent(COIN_ALERT_EVENT, { detail: alert })
    )
  }
}

/**
 * Hook สำหรับจัดการและติดตามสถานะแจ้งเตือนเหรียญ KuaiKan หมด
 */
export const KUAIKAN_LOW_COIN_THRESHOLD = 3000
export const KUAIKAN_LOW_VIP_DAYS_THRESHOLD = 7
const AUTO_WALLET_SYNC_INTERVAL_MS = 5 * 60 * 1000
let lastAutoWalletSyncAt = 0

export function computeVipRemainingDays(vipInfo?: KuaikanVipInfo | null, isVip?: boolean): number | null {
  const rawExpiredAt = (vipInfo as any)?.raw?.vip_expired_at
  if (typeof rawExpiredAt === "number" && rawExpiredAt > 0) {
    return Math.ceil((rawExpiredAt - Date.now()) / (24 * 60 * 60 * 1000))
  }
  if (vipInfo?.expireDate) {
    const parts = String(vipInfo.expireDate).trim().split("/")
    if (parts.length === 3) {
      const [dd, mm, yyyy] = parts.map(Number)
      if (dd && mm && yyyy) {
        const expMs = new Date(yyyy, mm - 1, dd, 23, 59, 59).getTime()
        return Math.ceil((expMs - Date.now()) / (24 * 60 * 60 * 1000))
      }
    }
  }
  if (typeof vipInfo?.remainedDays === "number") {
    return vipInfo.remainedDays
  }
  if (isVip === false) {
    return 0
  }
  return null
}

export function isSessionWalletHealthy(session?: KuaikanSessionAuthResponse | null): boolean {
  if (!session?.loggedIn) return false
  if (session.insufficientCoins) return false
  if (session.coinAlert && session.coinAlert.hasAlert && !session.coinAlert.dismissed) return false
  const bal = typeof session.coinBalance === "number" ? session.coinBalance : null
  const vipDays = computeVipRemainingDays(session.vipInfo, session.isVip)
  return (
    bal !== null &&
    bal >= KUAIKAN_LOW_COIN_THRESHOLD &&
    vipDays !== null &&
    vipDays >= KUAIKAN_LOW_VIP_DAYS_THRESHOLD
  )
}

export function useKuaikanCoinAlert() {
  const queryClient = useQueryClient()
  const passcode = getSavedPasscode()
  const [localAlert, setLocalAlert] = React.useState<KuaikanCoinAlertInfo | null>(getCachedCoinAlert)
  const [checkingWallet, setCheckingWallet] = React.useState(false)
  const [dismissing, setDismissing] = React.useState(false)

  // Listen to custom cross-component events
  React.useEffect(() => {
    const handleAlertEvent = (e: any) => {
      setLocalAlert(e.detail || null)
    }
    window.addEventListener(COIN_ALERT_EVENT, handleAlertEvent)
    return () => window.removeEventListener(COIN_ALERT_EVENT, handleAlertEvent)
  }, [])

  // Query KuaiKan Session & Wallet from GAS backend
  const {
    data: sessionData,
    isLoading: loadingSession,
    isFetching: fetchingSession,
    refetch: refetchSession,
  } = useQuery<KuaikanSessionAuthResponse>({
    queryKey: ["kuaikanSessionAuth", passcode],
    queryFn: async () => {
      try {
        let res: KuaikanSessionAuthResponse | undefined
        if (Date.now() - lastAutoWalletSyncAt >= AUTO_WALLET_SYNC_INTERVAL_MS) {
          lastAutoWalletSyncAt = Date.now()
          try {
            res = await callGasApi<KuaikanSessionAuthResponse>("CHECK_KUAIKAN_WALLET")
          } catch (err) {
            console.warn("auto sync kuaikan wallet error:", err)
          }
        }
        if (!res) {
          res = await callGasApi<KuaikanSessionAuthResponse>("GET_KUAIKAN_SESSION")
        }
        if (res) {
          // If backend has active coin alert
          if (res.coinAlert && res.coinAlert.hasAlert && !res.coinAlert.dismissed) {
            notifyCoinAlertChange(res.coinAlert)
          } else if (res.insufficientCoins) {
            const fallbackAlert: KuaikanCoinAlertInfo = {
              hasAlert: true,
              message: "เหรียญ KuaiKan หมด หรือไม่เพียงพอสำหรับการปลดล็อคตอน VIP กรุณาเติมเหรียญ",
              currentBalance: res.coinBalance !== undefined ? res.coinBalance : 0,
              timestamp: res.updatedAt || new Date().toISOString(),
              dismissed: false,
            }
            notifyCoinAlertChange(fallbackAlert)
          } else if (isSessionWalletHealthy(res)) {
            notifyCoinAlertChange(null)
          } else if (res.coinAlert && res.coinAlert.dismissed) {
            // Respect dismissed status
            setCachedCoinAlert(res.coinAlert)
          }
        }
        return res
      } catch (err) {
        console.warn("fetch kuaikan session error:", err)
        return { loggedIn: false, message: "เชื่อมต่อไม่สำเร็จ" }
      }
    },
    enabled: Boolean(passcode),
    staleTime: 60 * 1000, // 1 minute
    refetchInterval: 90 * 1000, // Check every 90 seconds
  })

  // Computed alert state
  const effectiveAlert: KuaikanCoinAlertInfo | null = React.useMemo(() => {
    const backendHealthy = isSessionWalletHealthy(sessionData)
    if (!backendHealthy && localAlert && localAlert.hasAlert && !localAlert.dismissed) {
      return localAlert
    }
    if (sessionData?.coinAlert && sessionData.coinAlert.hasAlert && !sessionData.coinAlert.dismissed) {
      return sessionData.coinAlert
    }
    if (sessionData?.insufficientCoins) {
      return {
        hasAlert: true,
        message: "เหรียญ KuaiKan หมด หรือไม่เพียงพอสำหรับการปลดล็อคตอน VIP กรุณาเติมเหรียญ",
        currentBalance: sessionData.coinBalance !== undefined ? sessionData.coinBalance : 0,
        timestamp: sessionData.updatedAt || new Date().toISOString(),
      }
    }
    if (backendHealthy) {
      return null
    }
    // Always warn when coins < 3000 or VIP remaining days < 7 (do not let stale dismissed flags hide it)
    if (sessionData?.loggedIn) {
      const bal = typeof sessionData.coinBalance === "number" ? sessionData.coinBalance : null
      const vipDays = computeVipRemainingDays(sessionData.vipInfo, sessionData.isVip)
      const isLowCoins = bal !== null && bal < KUAIKAN_LOW_COIN_THRESHOLD
      const isLowVip = vipDays !== null && vipDays < KUAIKAN_LOW_VIP_DAYS_THRESHOLD
      if (isLowCoins || isLowVip) {
        const vipText = vipDays !== null && vipDays <= 0
          ? "VIP หมดอายุแล้ว"
          : `VIP เหลือ ${vipDays} วัน (น้อยกว่า ${KUAIKAN_LOW_VIP_DAYS_THRESHOLD} วัน)`
        const coinText = `เหรียญ KuaiKan เหลือ ${bal?.toLocaleString()} KK币 (ต่ำกว่า ${KUAIKAN_LOW_COIN_THRESHOLD.toLocaleString()})`
        let msg = ""
        if (isLowCoins && isLowVip) {
          msg = `${coinText} และ ${vipText} กรุณาเติมเงินและต่ออายุสมาชิก KuaiKan VIP`
        } else if (isLowCoins) {
          msg = `${coinText} กรุณาเติมเหรียญ KuaiKan`
        } else {
          msg = `สมาชิก KuaiKan VIP: ${vipText} กรุณาต่ออายุ VIP`
        }
        return {
          hasAlert: true,
          message: msg,
          currentBalance: bal ?? 0,
          requiredCoins: KUAIKAN_LOW_COIN_THRESHOLD,
          vipRequired: isLowVip,
          timestamp: sessionData.updatedAt || new Date().toISOString(),
        }
      }
    }
    return null
  }, [localAlert, sessionData])

  const hasAlert = Boolean(effectiveAlert && effectiveAlert.hasAlert && !effectiveAlert.dismissed)

  // Dismiss notification
  const dismissAlert = React.useCallback(async () => {
    setDismissing(true)
    const updated: KuaikanCoinAlertInfo = {
      ...(effectiveAlert || { hasAlert: false }),
      hasAlert: false,
      dismissed: true,
    }
    notifyCoinAlertChange(updated)
    try {
      await callGasApi("DISMISS_KUAIKAN_COIN_ALERT")
      queryClient.setQueryData(["kuaikanSessionAuth", passcode], (old: any) => ({
        ...(old || {}),
        insufficientCoins: false,
        coinAlert: { ...(old?.coinAlert || {}), hasAlert: false, dismissed: true },
      }))
      toast.info("ปิดการแจ้งเตือนเหรียญเรียบร้อยแล้ว")
    } catch (e: any) {
      console.warn("dismiss alert error:", e)
    } finally {
      setDismissing(false)
    }
  }, [effectiveAlert, passcode, queryClient])

  // Refresh wallet and check coins
  const checkWallet = React.useCallback(async () => {
    setCheckingWallet(true)
    try {
      const res = await callGasApi<KuaikanSessionAuthResponse>("CHECK_KUAIKAN_WALLET")
      if (res) {
        lastAutoWalletSyncAt = Date.now()
        queryClient.setQueryData(["kuaikanSessionAuth", passcode], res)
        if (res.walletSync && res.walletSync.ok === false) {
          toast.error(`ซิงค์ยอด KuaiKan ไม่สำเร็จ (แสดงยอดแคชเดิม): ${res.walletSync.error || "ไม่ทราบสาเหตุ"}`)
        } else if (isSessionWalletHealthy(res)) {
          await dismissAlert()
          toast.success(`ตรวจสอบสำเร็จ: ยอดเหรียญ KuaiKan คงเหลือ ${res.coinBalance} KK币`)
        } else if (res.insufficientCoins || (res.coinAlert && res.coinAlert.hasAlert && !res.coinAlert.dismissed)) {
          toast.warning("ยอดเหรียญ KuaiKan ยังคงไม่เพียงพอ กรุณาเติมเหรียญ")
        } else {
          toast.info("อัปเดตสถานะบัญชี KuaiKan เรียบร้อยแล้ว")
        }
      }
    } catch (err: any) {
      toast.error("ตรวจสอบยอดเหรียญไม่สำเร็จ: " + (err.message || ""))
    } finally {
      setCheckingWallet(false)
    }
  }, [queryClient, dismissAlert, passcode])

  // Trigger alert programmatically (e.g. from chapter fetch failure)
  const triggerAlert = React.useCallback(
    async (info: Partial<KuaikanCoinAlertInfo>) => {
      const newAlert: KuaikanCoinAlertInfo = {
        hasAlert: true,
        message: info.message || "เหรียญ KuaiKan ไม่เพียงพอสำหรับการปลดล็อคตอน VIP กรุณาเติมเหรียญ",
        comicTitle: info.comicTitle || "",
        chapterTitle: info.chapterTitle || "",
        comicId: info.comicId || "",
        requiredCoins: info.requiredCoins !== undefined ? info.requiredCoins : 58,
        currentBalance: info.currentBalance !== undefined ? info.currentBalance : (sessionData?.coinBalance ?? 0),
        timestamp: new Date().toISOString(),
        dismissed: false,
      }
      notifyCoinAlertChange(newAlert)
      try {
        await callGasApi("SET_KUAIKAN_COIN_ALERT", newAlert)
        queryClient.invalidateQueries({ queryKey: ["kuaikanSessionAuth"] })
      } catch (e) {
        console.warn("triggerAlert error:", e)
      }
    },
    [queryClient, sessionData?.coinBalance]
  )

  return {
    hasAlert,
    alertInfo: effectiveAlert,
    sessionData,
    vipInfo: sessionData?.vipInfo || null,
    isVip: Boolean(sessionData?.isVip || sessionData?.vipInfo?.isVip),
    coinBalance: sessionData?.coinBalance ?? effectiveAlert?.currentBalance ?? null,
    walletDetails: sessionData?.walletDetails ?? null,
    isLoading: loadingSession || fetchingSession,
    checkingWallet,
    dismissing,
    dismissAlert,
    checkWallet,
    triggerAlert,
    refetchSession,
  }
}
