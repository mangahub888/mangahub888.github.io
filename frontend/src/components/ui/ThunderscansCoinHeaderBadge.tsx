import { Button } from "@/components/ui/button"
import { AlertTriangle, Zap } from "lucide-react"
import { useThunderscansWallet } from "@/lib/thunderscansWallet"

interface ThunderscansCoinHeaderBadgeProps {
  onClick: () => void
}

export function ThunderscansCoinHeaderBadge({ onClick }: ThunderscansCoinHeaderBadgeProps) {
  const {
    sessionData,
    coinBalance,
    cookieExpired,
    cookieRemainedDays,
    hasSec,
    username,
    hasAlert,
    isLowCoins,
    isLowCookieDays,
  } = useThunderscansWallet()

  if (!sessionData?.loggedIn) {
    return null
  }

  const formattedCoins =
    typeof coinBalance === "number" ? Number(coinBalance).toLocaleString() : null
  const daysText =
    typeof cookieRemainedDays === "number"
      ? cookieRemainedDays <= 0
        ? "Cookie หมดอายุ"
        : `Cookie ${cookieRemainedDays} วัน`
      : null

  if (hasAlert) {
    let badgeLabel = "⚠️ ThunderScans"
    if (cookieExpired) {
      badgeLabel = "⚠️ Cookie Thunder หมดอายุ"
    } else if (isLowCoins) {
      badgeLabel = "⚠️ เติมเหรียญ Thunder"
    } else if (isLowCookieDays) {
      badgeLabel = `⚠️ Cookie Thunder (${cookieRemainedDays} วัน)`
    }

    const detailParts = [
      formattedCoins !== null ? `${formattedCoins} Coins` : null,
      !cookieExpired && daysText ? daysText : null,
    ].filter(Boolean)

    return (
      <Button
        variant="destructive"
        size="sm"
        onClick={onClick}
        className="bg-gradient-to-r from-rose-600 via-orange-600 to-amber-600 hover:from-rose-700 hover:to-amber-700 text-white font-extrabold text-xs gap-1.5 shadow-lg shadow-rose-600/30 animate-pulse cursor-pointer border border-rose-400/40"
        title={`ThunderScans EN${username ? ` (${username})` : ""}: ${badgeLabel}${formattedCoins !== null ? ` • ${formattedCoins} Coins` : ""} (คลิกเพื่อจัดการ)`}
      >
        <AlertTriangle className="h-3.5 w-3.5 text-amber-200 fill-amber-300/40" />
        <span className="font-bold">{badgeLabel}</span>
        {detailParts.length > 0 && (
          <span className="hidden md:inline text-[11px] font-normal opacity-95">
            ({detailParts.join(" • ")})
          </span>
        )}
      </Button>
    )
  }

  const secWarn = hasSec === false ? " • ขาด wp_sec" : ""

  return (
    <Button
      variant="outline"
      size="sm"
      onClick={onClick}
      className="gap-1.5 text-xs font-semibold shadow-xs cursor-pointer transition-all bg-gradient-to-r from-amber-500/15 via-yellow-600/15 to-emerald-600/15 hover:from-amber-500/25 hover:to-emerald-600/25 text-amber-200 border-amber-500/40 hover:border-amber-400"
      title={`ThunderScans EN${username ? ` (${username})` : ""}: Cookie Active${daysText ? ` (${daysText})` : ""}${formattedCoins !== null ? ` • 🪙 ${formattedCoins} Coins` : ""}${secWarn} (คลิกเพื่อจัดการ)`}
    >
      <Zap className="h-3.5 w-3.5 text-amber-400 fill-amber-400/30" />
      <span className="font-bold">⚡ Thunder</span>
      {formattedCoins !== null && (
        <span className="flex items-center gap-1 text-[11px] text-amber-300/90 font-mono">
          <span>•</span>
          <span>🪙 {formattedCoins}</span>
        </span>
      )}
      {daysText && (
        <span className="hidden xl:inline text-[10px] text-emerald-300/90 font-normal">
          ({daysText})
        </span>
      )}
    </Button>
  )
}
