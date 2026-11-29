import * as React from "react"
import { Loader2, RefreshCw, AlertTriangle } from "lucide-react"
import { callGasApi, resolveSaveFailure } from "@/api/gasClient"
import {
  useSyncState,
  setServerDataVersion,
  dismissDataUpdate,
  formatThaiDateTime,
  isSaving,
} from "@/lib/dataSync"

const POLL_MS = 12000

interface Props {
  enabled: boolean
  onRefresh: () => Promise<void> | void
}

/** Global: blocking save overlay, save-failure dialog, and "new data available" prompt. */
export function DataSyncLayer({ enabled, onRefresh }: Props) {
  const s = useSyncState()
  const [refreshing, setRefreshing] = React.useState(false)

  // Poll GET_DATA_VERSION
  React.useEffect(() => {
    if (!enabled) return
    let stopped = false
    let inFlight = false
    const check = async () => {
      if (stopped || inFlight || isSaving() || document.hidden) return
      inFlight = true
      try {
        const res: any = await callGasApi("GET_DATA_VERSION", {})
        if (!stopped && res) {
          setServerDataVersion(res.version !== undefined ? res : res.dataVersion)
        }
      } catch {
        // silent: polling is best-effort
      } finally {
        inFlight = false
      }
    }
    const id = window.setInterval(check, POLL_MS)
    const onVis = () => {
      if (!document.hidden) check()
    }
    const onFocus = () => check()
    document.addEventListener("visibilitychange", onVis)
    window.addEventListener("focus", onFocus)
    check()
    return () => {
      stopped = true
      window.clearInterval(id)
      document.removeEventListener("visibilitychange", onVis)
      window.removeEventListener("focus", onFocus)
    }
  }, [enabled])

  const server = s.serverVersion
  const local = s.localVersion
  const hasNewer =
    enabled &&
    !!server &&
    !!local &&
    server.version > local.version &&
    server.version > s.dismissedVersion &&
    s.savingCount === 0

  const doRefresh = async () => {
    setRefreshing(true)
    try {
      await onRefresh()
    } finally {
      setRefreshing(false)
    }
  }

  return (
    <>
      {hasNewer && server && local && (
        <div className="fixed bottom-4 right-4 z-[9000] w-[min(92vw,26rem)] rounded-xl border border-amber-500/50 bg-[#151d2f] p-4 text-sm text-slate-200 shadow-2xl">
          <div className="mb-1 flex items-center gap-2 font-bold text-amber-300">
            <RefreshCw className="h-4 w-4" /> มีข้อมูลใหม่
          </div>
          <p className="text-xs leading-relaxed text-slate-300">
            {server.actor && server.actor !== "Unknown" ? server.actor : "ผู้ใช้อื่น"} เพิ่งบันทึกเมื่อ {formatThaiDateTime(server.updatedAt)}{" "}
            (ข้อมูลของคุณเป็นของ {formatThaiDateTime(local.updatedAt)}) ต้องการรีเฟรชเลยไหม?
          </p>
          <div className="mt-3 flex justify-end gap-2">
            <button
              className="rounded-lg border border-[#26334d] px-3 py-1.5 text-xs text-slate-300 hover:bg-slate-800 cursor-pointer"
              onClick={() => dismissDataUpdate(server.version)}
            >
              ไว้ทีหลัง
            </button>
            <button
              disabled={refreshing}
              className="rounded-lg bg-amber-500 px-3 py-1.5 text-xs font-bold text-white hover:bg-amber-600 disabled:opacity-60 cursor-pointer"
              onClick={doRefresh}
            >
              {refreshing ? "กำลังรีเฟรช..." : "รีเฟรชเลย"}
            </button>
          </div>
        </div>
      )}

      {s.savingCount > 0 && (
        <div
          className="fixed inset-0 z-[10000] flex cursor-wait flex-col items-center justify-center gap-4 bg-black/70 backdrop-blur-sm"
          style={{ pointerEvents: "auto" }}
          role="alertdialog"
          aria-busy="true"
          onKeyDownCapture={(e) => e.stopPropagation()}
        >
          {s.failure ? (
            <div className="w-[min(92vw,26rem)] cursor-default rounded-xl border border-red-500/50 bg-[#151d2f] p-5 text-slate-200 shadow-2xl">
              <div className="mb-2 flex items-center gap-2 font-bold text-red-400">
                <AlertTriangle className="h-5 w-5" /> บันทึกข้อมูลไม่สำเร็จ
              </div>
              <p className="text-xs text-slate-300 break-words">{s.failure.message}</p>
              <p className="mt-1 text-[11px] text-slate-400">
                ข้อมูลยังไม่ถูกบันทึกลงชีท กรุณาลองอีกครั้ง
              </p>
              <div className="mt-4 flex justify-end gap-2">
                <button
                  className="rounded-lg border border-[#26334d] px-3 py-1.5 text-xs text-slate-300 hover:bg-slate-800 cursor-pointer"
                  onClick={() => {
                    resolveSaveFailure("cancel")
                    void doRefresh()
                  }}
                >
                  ยกเลิก / รีเฟรชข้อมูล
                </button>
                <button
                  className="rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-indigo-500 cursor-pointer"
                  onClick={() => resolveSaveFailure("retry")}
                >
                  ลองบันทึกอีกครั้ง
                </button>
              </div>
            </div>
          ) : (
            <>
              <Loader2 className="h-12 w-12 animate-spin text-indigo-400" />
              <p className="px-4 text-center text-base font-semibold text-white">
                กำลังบันทึกข้อมูลลงชีท... กรุณาอย่าปิดหน้านี้
              </p>
            </>
          )}
        </div>
      )}
    </>
  )
}

