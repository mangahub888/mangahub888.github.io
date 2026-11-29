import * as React from "react"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import { Skeleton } from "@/components/ui/skeleton"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { callGasApi } from "@/api/gasClient"
import { History, RefreshCw, Search, ArrowRight, AlertCircle } from "lucide-react"

export interface AuditLogEntry {
  logId?: string
  timestamp?: string
  action?: string
  targetId?: string
  mangaTitle?: string
  chapter?: string
  field?: string
  oldValue?: string
  newValue?: string
  actor?: string
  note?: string
}

interface AuditLogModalProps {
  open: boolean
  onClose: () => void
  queueId?: string
  title?: string
}

function formatAuditTime(ts?: string): string {
  if (!ts) return "-"
  const d = new Date(ts)
  if (Number.isNaN(d.getTime())) return String(ts)
  return d.toLocaleString("th-TH", {
    year: "2-digit",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  })
}

function formatActionBadge(action?: string) {
  const act = String(action || "").toUpperCase()
  if (act.includes("DELETE")) {
    return (
      <Badge variant="destructive" className="text-[11px] font-mono whitespace-nowrap">
        {action}
      </Badge>
    )
  }
  if (act.includes("ADD") || act.includes("CREATE")) {
    return (
      <Badge variant="success" className="text-[11px] font-mono whitespace-nowrap">
        {action}
      </Badge>
    )
  }
  return (
    <Badge variant="secondary" className="text-[11px] font-mono whitespace-nowrap">
      {action || "UPDATE"}
    </Badge>
  )
}

export function AuditLogModal({
  open,
  onClose,
  queueId,
  title,
}: AuditLogModalProps) {
  const [logs, setLogs] = React.useState<AuditLogEntry[]>([])
  const [loading, setLoading] = React.useState(false)
  const [error, setError] = React.useState<string | null>(null)
  const [search, setSearch] = React.useState("")

  const fetchLogs = React.useCallback(async (searchQuery?: string) => {
    setLoading(true)
    setError(null)
    try {
      const payload: Record<string, any> = {
        limit: 100,
      }
      if (queueId) payload.qid = queueId
      if (searchQuery && searchQuery.trim()) payload.search = searchQuery.trim()

      const res: any = await callGasApi("GET_AUDIT_LOGS", payload)
      const list = Array.isArray(res)
        ? res
        : Array.isArray(res?.logs)
        ? res.logs
        : []
      setLogs(list)
    } catch (err: any) {
      setError(err?.message || "ไม่สามารถดึงประวัติการแก้ไขได้")
      setLogs([])
    } finally {
      setLoading(false)
    }
  }, [queueId])

  React.useEffect(() => {
    if (open) {
      setSearch("")
      fetchLogs("")
    }
  }, [open, queueId, fetchLogs])

  const filteredLogs = React.useMemo(() => {
    const q = search.trim().toLowerCase()
    if (!q) return logs
    return logs.filter((log) => {
      return (
        String(log.actor || "").toLowerCase().includes(q) ||
        String(log.action || "").toLowerCase().includes(q) ||
        String(log.field || "").toLowerCase().includes(q) ||
        String(log.mangaTitle || "").toLowerCase().includes(q) ||
        String(log.chapter || "").toLowerCase().includes(q) ||
        String(log.oldValue || "").toLowerCase().includes(q) ||
        String(log.newValue || "").toLowerCase().includes(q) ||
        String(log.note || "").toLowerCase().includes(q) ||
        String(log.targetId || "").toLowerCase().includes(q)
      )
    })
  }, [logs, search])

  return (
    <Dialog open={open} onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="max-w-5xl max-h-[85vh] flex flex-col">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-lg">
            <History className="h-5 w-5 text-indigo-400" />
            <span>
              {title || (queueId ? `ประวัติการแก้ไขคิว #${queueId}` : "ประวัติการแก้ไขล่าสุดทั้งหมด")}
            </span>
          </DialogTitle>
        </DialogHeader>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 mt-1">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
            <Input
              placeholder="ค้นหาชื่อผู้แก้, ฟิลด์, ค่าเดิม/ค่าใหม่, ชื่อเรื่อง..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-9 h-9 text-sm"
            />
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => fetchLogs(search)}
            disabled={loading}
            className="h-9 shrink-0"
          >
            <RefreshCw className={`h-3.5 w-3.5 mr-1.5 ${loading ? "animate-spin" : ""}`} />
            รีเฟรช
          </Button>
        </div>

        <div className="flex-1 overflow-auto rounded-lg border border-[#26334d] bg-[#0b1120]/60 mt-2">
          {loading ? (
            <div className="p-4 space-y-2.5">
              {Array.from({ length: 6 }).map((_, i) => (
                <Skeleton key={i} className="h-10 w-full" />
              ))}
            </div>
          ) : error ? (
            <div className="p-8 text-center space-y-3">
              <AlertCircle className="h-8 w-8 text-rose-400 mx-auto" />
              <div className="text-sm text-rose-300 font-medium">{error}</div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => fetchLogs(search)}
              >
                ลองใหม่อีกครั้ง
              </Button>
            </div>
          ) : filteredLogs.length === 0 ? (
            <div className="p-10 text-center text-sm text-slate-400">
              ยังไม่มีประวัติการแก้ไขสำหรับรายการนี้
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow className="border-[#26334d] hover:bg-transparent">
                  <TableHead className="whitespace-nowrap text-xs">เวลา</TableHead>
                  <TableHead className="whitespace-nowrap text-xs">ผู้รับผิดชอบ / ผู้ทำรายการ</TableHead>
                  {!queueId && (
                    <TableHead className="whitespace-nowrap text-xs">เรื่อง / ตอน</TableHead>
                  )}
                  <TableHead className="whitespace-nowrap text-xs">การกระทำ</TableHead>
                  <TableHead className="whitespace-nowrap text-xs">ฟิลด์ที่แก้</TableHead>
                  <TableHead className="text-xs">ค่าเดิม → ค่าใหม่</TableHead>
                  <TableHead className="text-xs">หมายเหตุ</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredLogs.map((log, idx) => (
                  <TableRow
                    key={log.logId || `${log.timestamp}-${idx}`}
                    className="border-[#26334d]/60 hover:bg-slate-800/40"
                  >
                    <TableCell className="whitespace-nowrap text-xs text-slate-300 font-mono">
                      {formatAuditTime(log.timestamp)}
                    </TableCell>
                    <TableCell className="whitespace-nowrap text-xs font-medium text-indigo-300">
                      {log.actor || "-"}
                    </TableCell>
                    {!queueId && (
                      <TableCell className="text-xs text-slate-200 max-w-[200px] truncate">
                        <span title={`${log.mangaTitle || ""} ตอนที่ ${log.chapter || ""}`}>
                          {log.mangaTitle || log.targetId || "-"}
                          {log.chapter ? ` #${log.chapter}` : ""}
                        </span>
                      </TableCell>
                    )}
                    <TableCell className="whitespace-nowrap">
                      {formatActionBadge(log.action)}
                    </TableCell>
                    <TableCell className="whitespace-nowrap text-xs font-mono text-amber-300">
                      {log.field || "-"}
                    </TableCell>
                    <TableCell className="text-xs max-w-[280px]">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="text-slate-400 line-through break-all">
                          {log.oldValue !== undefined && log.oldValue !== ""
                            ? String(log.oldValue)
                            : "(ว่าง)"}
                        </span>
                        <ArrowRight className="h-3 w-3 text-slate-500 shrink-0" />
                        <span className="text-emerald-300 font-medium break-all">
                          {log.newValue !== undefined && log.newValue !== ""
                            ? String(log.newValue)
                            : "(ว่าง)"}
                        </span>
                      </div>
                    </TableCell>
                    <TableCell className="text-xs text-slate-400 max-w-[180px] truncate" title={log.note || ""}>
                      {log.note || "-"}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </div>

        <DialogFooter className="pt-2 flex items-center justify-between sm:justify-between">
          <div className="text-xs text-slate-400">
            แสดง {filteredLogs.length} รายการ
          </div>
          <Button type="button" variant="outline" onClick={onClose}>
            ปิดหน้าต่าง
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
