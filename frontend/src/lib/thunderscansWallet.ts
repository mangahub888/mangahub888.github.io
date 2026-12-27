import * as React from "react"
import { useQuery, useQueryClient } from "@tanstack/react-query"
import { callGasApi, getSavedPasscode } from "@/api/gasClient"
import { toast } from "sonner"

export interface ThunderscansWalletSyncStatus {
  ok: boolean
  checkedAt?: string
  httpStatus?: number | null
  error?: string
}

export interface ThunderscansSessionStatus {
  loggedIn: boolean
  isGoogleLoggedIn?: boolean
  hasLoggedIn?: boolean
  hasSec?: boolean
  username?: string
  cookieExpiresAt?: string
  cookieRemainedDays?: number | null
  cookieValid?: boolean
  cookieExpired?: boolean
  coinBalance?: number | null
  walletSync?: ThunderscansWalletSyncStatus | null
  updatedAt?: string
  cookiePreview?: string
  lastChapterUrl?: string
  message?: string
}

export const THUNDERSCANS_LOW_COIN_THRESHOLD = 200
export const THUNDERSCANS_LOW_COOKIE_DAYS_THRESHOLD = 2
const AUTO_SYNC_INTERVAL_MS = 5 * 60 * 1000
let lastAutoThunderSyncAt = 0

export interface ThunderscansAlertState {
  isCookieExpired: boolean
  isMissingSec: boolean
  isLowCookieDays: boolean
  isLowCoins: boolean
  hasAlert: boolean
}

export function computeThunderscansAlertState(
  session?: ThunderscansSessionStatus | null
): ThunderscansAlertState {
  if (!session || !session.loggedIn) {
    return {
      isCookieExpired: false,
      isMissingSec: false,
      isLowCookieDays: false,
      isLowCoins: false,
      hasAlert: false,
    }
  }

  const isCookieExpired = Boolean(
    session.cookieExpired === true ||
      session.cookieValid === false ||
      session.hasLoggedIn === false ||
      (typeof session.cookieRemainedDays === "number" && session.cookieRemainedDays <= 0)
  )
  const isMissingSec = Boolean(session.hasLoggedIn && session.hasSec === false)
  const isLowCookieDays = Boolean(
    !isCookieExpired &&
      typeof session.cookieRemainedDays === "number" &&
      session.cookieRemainedDays > 0 &&
      session.cookieRemainedDays <= THUNDERSCANS_LOW_COOKIE_DAYS_THRESHOLD
  )
  const isLowCoins = Boolean(
    typeof session.coinBalance === "number" &&
      session.coinBalance < THUNDERSCANS_LOW_COIN_THRESHOLD
  )

  return {
    isCookieExpired,
    isMissingSec,
    isLowCookieDays,
    isLowCoins,
    hasAlert: isCookieExpired || isLowCoins || isLowCookieDays,
  }
}

export function useThunderscansWallet() {
  const queryClient = useQueryClient()
  const [isChecking, setIsChecking] = React.useState(false)

  const { data: sessionData, isLoading, refetch } = useQuery<ThunderscansSessionStatus | null>({
    queryKey: ["thunderscansSessionAuth"],
    queryFn: async () => {
      if (!getSavedPasscode()) return null
      try {
        const now = Date.now()
        const shouldAutoSync = now - lastAutoThunderSyncAt >= AUTO_SYNC_INTERVAL_MS
        if (shouldAutoSync) {
          lastAutoThunderSyncAt = now
          try {
            const liveRes = await callGasApi<ThunderscansSessionStatus>("CHECK_THUNDERSCANS_WALLET")
            if (liveRes && typeof liveRes.loggedIn === "boolean") {
              return liveRes
            }
          } catch {
            // Fallback to GET_THUNDERSCANS_AUTH if GAS has not been deployed with CHECK_THUNDERSCANS_WALLET yet
          }
        }
        return await callGasApi<ThunderscansSessionStatus>("GET_THUNDERSCANS_AUTH")
      } catch {
        return null
      }
    },
    staleTime: 60 * 1000,
    refetchInterval: 90 * 1000,
    retry: 1,
  })

  const checkWallet = React.useCallback(async () => {
    setIsChecking(true)
    try {
      lastAutoThunderSyncAt = Date.now()
      const res = await callGasApi<ThunderscansSessionStatus>("CHECK_THUNDERSCANS_WALLET")
      if (res) {
        queryClient.setQueryData(["thunderscansSessionAuth"], res)
        if (res.walletSync && res.walletSync.ok === false) {
          toast.error(`ซิงก์ยอด ThunderScans ไม่สำเร็จ: ${res.walletSync.error || "Unknown error"}`)
        } else if (res.cookieExpired || res.cookieValid === false) {
          toast.warning("⚠️ Cookie ThunderScans หมดอายุแล้ว กรุณาซิงก์ใหม่ผ่าน Extension")
        } else {
          const coins = typeof res.coinBalance === "number" ? res.coinBalance.toLocaleString() : "-"
          toast.success(`อัปเดต ThunderScans แล้ว: Cookie Active • 🪙 ${coins} Coins`)
        }
      }
      return res
    } catch (err: any) {
      toast.error("ตรวจสถานะ ThunderScans ไม่สำเร็จ: " + (err?.message || ""))
      return null
    } finally {
      setIsChecking(false)
    }
  }, [queryClient])

  const alertState = computeThunderscansAlertState(sessionData)

  return {
    sessionData,
    coinBalance: sessionData?.coinBalance ?? null,
    cookieValid: sessionData?.cookieValid ?? null,
    cookieExpired: alertState.isCookieExpired,
    cookieRemainedDays: sessionData?.cookieRemainedDays ?? null,
    cookieExpiresAt: sessionData?.cookieExpiresAt || "",
    hasSec: sessionData?.hasSec ?? null,
    username: sessionData?.username || "",
    walletSync: sessionData?.walletSync ?? null,
    isLoading,
    isChecking,
    ...alertState,
    checkWallet,
    refetch,
  }
}
