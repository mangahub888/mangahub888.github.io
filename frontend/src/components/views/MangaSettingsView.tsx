import * as React from "react"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import {
  isUrgentManga,
  isMangaDropped,
  isTranslatePayoutExcluded,
  isAutoTranslateInProgress,
  timeSince,
  TARGET_PLATFORMS,
  TYPESET_DIFFICULTIES,
  TypesetDifficultyId,
  getMangaTypesetDifficulty,
  getTypesetDifficultyMeta,
  setLocalTypesetDifficulty,
  TRANSLATION_MODES,
  TranslationModeId,
  getMangaTranslationMode,
  getTranslationModeMeta,
  setLocalTranslationMode,
  parsePlatforms,
} from "@/lib/utils"
import { callGasApi, DEFAULT_GAS_URL, getGasUrl, setGasUrl } from "@/api/gasClient"
import { toast } from "sonner"
import {
  Plus,
  Pencil,
  Trash2,
  ExternalLink,
  Link2,
  RotateCcw,
  FileText,
  Users,
  Coins,
  CheckCircle2,
  Loader2,
  Search,
  Globe,
  Tag,
  Power,
  Ban,
  Clock,
  Languages,
} from "lucide-react"

interface MangaSettingsViewProps {
  mangaList: any[]
  onOpenAddManga: () => void
  onOpenEditManga: (manga: any) => void
  onMangaChange: (newManga: any[]) => void
  onQueueChange: (newQueue: any[]) => void
}

export function MangaSettingsView({
  mangaList,
  onOpenAddManga,
  onOpenEditManga,
  onMangaChange,
  onQueueChange,
}: MangaSettingsViewProps) {
  const [gasUrlInput, setGasUrlInput] = React.useState(getGasUrl())
  const [updatingPayoutId, setUpdatingPayoutId] = React.useState<string | number | null>(null)
  const [updatingDiffId, setUpdatingDiffId] = React.useState<string | number | null>(null)
  const [updatingTranslationModeId, setUpdatingTranslationModeId] = React.useState<string | number | null>(null)
  const [updatingStatusId, setUpdatingStatusId] = React.useState<string | number | null>(null)
  const [searchQuery, setSearchQuery] = React.useState("")
  const [filterProjectMode, setFilterProjectMode] = React.useState<"all" | "active" | "dropped">("all")
  const [filterPayout, setFilterPayout] = React.useState<"all" | "excluded" | "included">("all")
  const [filterPlatform, setFilterPlatform] = React.useState<string>("all")
  const [filterDifficulty, setFilterDifficulty] = React.useState<"all" | "easy" | "hard" | "unset">("all")
  const [filterTranslationMode, setFilterTranslationMode] = React.useState<"all" | "auto" | "modern" | "wuxia">("all")

  const handleSetProjectMode = async (manga: any, targetStatus: "Ongoing" | "Drop") => {
    const mangaId = manga.mangaid
    const currentlyDropped = isMangaDropped(manga)
    if (targetStatus === "Drop" && currentlyDropped) return
    if (targetStatus === "Ongoing" && !currentlyDropped && String(manga.status || "Ongoing") === "Ongoing") return

    setUpdatingStatusId(mangaId)

    // Optimistic update
    const updatedList = mangaList.map((m) =>
      String(m.mangaid) === String(mangaId)
        ? { ...m, status: targetStatus, Status: targetStatus }
        : m
    )
    onMangaChange(updatedList)

    try {
      const payload = {
        ...manga,
        status: targetStatus,
        Status: targetStatus,
      }
      const res = await callGasApi("UPDATE_MANGA", {
        id: mangaId,
        data: payload,
      })
      if (Array.isArray(res)) {
        onMangaChange(res)
      }
      toast.success(
        targetStatus === "Drop"
          ? `ตั้งค่า "${manga.manganame}": เลิกทำแล้ว (ปิดโปรเจค — Raw Tracker จะไม่ดาวน์โหลดเรื่องนี้)`
          : `ตั้งค่า "${manga.manganame}": ทำอยู่ (เปิดโปรเจคปกติ)`
      )
    } catch (err: any) {
      onMangaChange(mangaList)
      toast.error(err.message || "เกิดข้อผิดพลาดในการอัปเดตโหมดโปรเจค")
    } finally {
      setUpdatingStatusId(null)
    }
  }

  const handleSetTypesetDifficulty = async (manga: any, targetDiff: "easy" | "hard") => {
    const mangaId = manga.mangaid
    const currentDiff = getMangaTypesetDifficulty(manga)
    const newDiff: TypesetDifficultyId = currentDiff === targetDiff ? "" : targetDiff
    setUpdatingDiffId(mangaId)
    setLocalTypesetDifficulty(mangaId, newDiff)

    // Optimistic update
    const updatedList = mangaList.map((m) =>
      String(m.mangaid) === String(mangaId)
        ? { ...m, typesetdifficulty: newDiff, TypesetDifficulty: newDiff }
        : m
    )
    onMangaChange(updatedList)

    try {
      const payload = {
        ...manga,
        typesetdifficulty: newDiff,
        TypesetDifficulty: newDiff,
      }
      const res = await callGasApi("UPDATE_MANGA", {
        id: mangaId,
        data: payload,
      })
      if (Array.isArray(res)) {
        const merged = res.map((m: any) =>
          String(m.mangaid) === String(mangaId)
            ? { ...m, typesetdifficulty: newDiff, TypesetDifficulty: newDiff }
            : m
        )
        onMangaChange(merged)
      }
      toast.success(
        newDiff === "easy"
          ? `ตั้งค่า "${manga.manganame}": ลงคำง่าย`
          : newDiff === "hard"
          ? `ตั้งค่า "${manga.manganame}": ลงคำยาก`
          : `ล้างค่าความยากลงคำของ "${manga.manganame}" แล้ว`
      )
    } catch (err: any) {
      setLocalTypesetDifficulty(mangaId, currentDiff)
      onMangaChange(mangaList)
      toast.error(err.message || "เกิดข้อผิดพลาดในการอัปเดต Label ความยากลงคำ")
    } finally {
      setUpdatingDiffId(null)
    }
  }

  const handleSetTranslationMode = async (manga: any, targetMode: TranslationModeId) => {
    const mangaId = manga.mangaid
    const currentMode = getMangaTranslationMode(manga)
    if (currentMode === targetMode) return

    setUpdatingTranslationModeId(mangaId)
    setLocalTranslationMode(mangaId, targetMode)

    const updatedList = mangaList.map((m) =>
      String(m.mangaid) === String(mangaId)
        ? { ...m, translationmode: targetMode, TranslationMode: targetMode }
        : m
    )
    onMangaChange(updatedList)

    try {
      const payload = {
        ...manga,
        translationmode: targetMode,
        TranslationMode: targetMode,
      }
      const res = await callGasApi("UPDATE_MANGA", {
        id: mangaId,
        data: payload,
      })
      if (Array.isArray(res)) {
        const merged = res.map((m: any) =>
          String(m.mangaid) === String(mangaId)
            ? { ...m, translationmode: targetMode, TranslationMode: targetMode }
            : m
        )
        onMangaChange(merged)
      }
      const meta = getTranslationModeMeta(targetMode)
      toast.success(`ตั้งค่าโหมดแปล "${manga.manganame}": ${meta.label}`)
    } catch (err: any) {
      setLocalTranslationMode(mangaId, currentMode)
      onMangaChange(mangaList)
      toast.error(err.message || "เกิดข้อผิดพลาดในการอัปเดตโหมดแปล")
    } finally {
      setUpdatingTranslationModeId(null)
    }
  }

  const handleToggleExcludePayout = async (manga: any) => {
    const mangaId = manga.mangaid
    const currentExcluded = isTranslatePayoutExcluded(manga)
    const newExcluded = !currentExcluded
    setUpdatingPayoutId(mangaId)

    // Optimistic update
    const updatedList = mangaList.map((m) =>
      String(m.mangaid) === String(mangaId)
        ? { ...m, excludetranslatepayout: newExcluded, ExcludeTranslatePayout: newExcluded }
        : m
    )
    onMangaChange(updatedList)

    try {
      const payload = {
        ...manga,
        excludetranslatepayout: newExcluded,
        ExcludeTranslatePayout: newExcluded,
      }
      const res = await callGasApi("UPDATE_MANGA", {
        id: mangaId,
        data: payload,
      })
      if (Array.isArray(res)) {
        onMangaChange(res)
      }
      toast.success(
        newExcluded
          ? `ตั้งค่า "${manga.manganame}": ไม่เข้าเกณฑ์นับยอดเบิกจ่ายแล้ว`
          : `ตั้งค่า "${manga.manganame}": นับยอดเบิกจ่ายตามปกติแล้ว`
      )
    } catch (err: any) {
      // Revert optimistic update
      onMangaChange(mangaList)
      toast.error(err.message || "เกิดข้อผิดพลาดในการอัปเดตเกณฑ์เบิกจ่าย")
    } finally {
      setUpdatingPayoutId(null)
    }
  }

  const platformCounts = React.useMemo(() => {
    const counts: Record<string, number> = { readrealm: 0, chaply: 0, kairew: 0 }
    mangaList.forEach((m) => {
      const plats = parsePlatforms(m.platforms || m.Platforms)
      plats.forEach((p) => {
        if (counts[p] !== undefined) counts[p]++
      })
    })
    return counts
  }, [mangaList])

  const difficultyCounts = React.useMemo(() => {
    const counts = { easy: 0, hard: 0, unset: 0 }
    mangaList.forEach((m) => {
      const diff = getMangaTypesetDifficulty(m)
      if (diff === "easy") counts.easy++
      else if (diff === "hard") counts.hard++
      else counts.unset++
    })
    return counts
  }, [mangaList])

  const translationModeCounts = React.useMemo(() => {
    const counts = { auto: 0, modern: 0, wuxia: 0 }
    mangaList.forEach((m) => {
      const mode = getMangaTranslationMode(m)
      if (mode === "modern") counts.modern++
      else if (mode === "wuxia") counts.wuxia++
      else counts.auto++
    })
    return counts
  }, [mangaList])

  const projectModeCounts = React.useMemo(() => {
    let active = 0
    let dropped = 0
    mangaList.forEach((m) => {
      if (isMangaDropped(m)) dropped++
      else active++
    })
    return { active, dropped }
  }, [mangaList])

  const filteredMangaList = React.useMemo(() => {
    return mangaList.filter((m) => {
      const q = searchQuery.trim().toLowerCase()
      const plats = parsePlatforms(m.platforms || m.Platforms)
      const diff = getMangaTypesetDifficulty(m)
      const diffMeta = getTypesetDifficultyMeta(diff)
      const mode = getMangaTranslationMode(m)
      const modeMeta = getTranslationModeMeta(mode)
      const dropped = isMangaDropped(m)

      if (filterProjectMode === "active" && dropped) return false
      if (filterProjectMode === "dropped" && !dropped) return false

      if (filterPlatform !== "all" && !plats.includes(filterPlatform)) {
        return false
      }

      if (filterDifficulty === "easy" && diff !== "easy") return false
      if (filterDifficulty === "hard" && diff !== "hard") return false
      if (filterDifficulty === "unset" && diff !== "") return false

      if (filterTranslationMode === "auto" && mode !== "") return false
      if (filterTranslationMode === "modern" && mode !== "modern") return false
      if (filterTranslationMode === "wuxia" && mode !== "wuxia") return false

      const matchQuery =
        !q ||
        (m.manganame && m.manganame.toLowerCase().includes(q)) ||
        (m.originalname && m.originalname.toLowerCase().includes(q)) ||
        (m.slug && m.slug.toLowerCase().includes(q)) ||
        (m.scangroup && m.scangroup.toLowerCase().includes(q)) ||
        (m.lockedtranslator && String(m.lockedtranslator).toLowerCase().includes(q)) ||
        (diffMeta && diffMeta.label.toLowerCase().includes(q)) ||
        (modeMeta && modeMeta.label.toLowerCase().includes(q)) ||
        plats.some((p) => p.includes(q))

      if (!matchQuery) return false

      const isExcluded = isTranslatePayoutExcluded(m)
      if (filterPayout === "excluded") return isExcluded
      if (filterPayout === "included") return !isExcluded
      return true
    })
  }, [mangaList, searchQuery, filterProjectMode, filterPayout, filterPlatform, filterDifficulty, filterTranslationMode])

  const totalExcluded = React.useMemo(() => {
    return mangaList.filter((m) => isTranslatePayoutExcluded(m)).length
  }, [mangaList])

  const handleDeleteManga = async (id: string) => {
    if (!window.confirm("ยืนยันการลบมังงะเรื่องนี้หรือไม่? ข้อมูลจะถูกลบถาวร"))
      return
    try {
      const res = await callGasApi("DELETE_MANGA", { id })
      toast.success("ลบข้อมูลมังงะเรียบร้อยแล้ว")
      onMangaChange(Array.isArray(res) ? res : [])
    } catch (err: any) {
      toast.error(err.message || "ลบข้อมูลไม่สำเร็จ")
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-white">จัดการข้อมูลมังงะ</h2>
          <p className="text-sm text-slate-400">
            เพิ่ม ลบ หรือแก้ไขข้อมูลมังงะในระบบ (v2.0 - Slug & Auto-Update Active)
          </p>
        </div>
        <Button onClick={onOpenAddManga}>
          <Plus className="h-4 w-4" /> เพิ่มมังงะใหม่
        </Button>
      </div>

      {/* Search and Filters */}
      <div className="space-y-2.5 bg-[#0f172a]/70 p-3 rounded-xl border border-slate-800">
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
          <div className="relative flex-1 max-w-md">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
            <Input
              placeholder="ค้นหาชื่อเรื่อง, Slug, หรือชื่อค่าย, แพลตฟอร์ม..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="pl-9 bg-[#0b1120] border-slate-700 text-sm placeholder:text-slate-500"
            />
          </div>
          <div className="flex items-center gap-1.5 flex-wrap">
            <Button
              type="button"
              variant={filterPayout === "all" ? "default" : "outline"}
              size="sm"
              onClick={() => setFilterPayout("all")}
              className="text-xs h-8"
            >
              ทั้งหมด ({mangaList.length})
            </Button>
            <Button
              type="button"
              variant={filterPayout === "included" ? "default" : "outline"}
              size="sm"
              onClick={() => setFilterPayout("included")}
              className={`text-xs h-8 ${
                filterPayout === "included"
                  ? "bg-emerald-600 hover:bg-emerald-700 text-white"
                  : "text-emerald-400 hover:text-emerald-300 border-emerald-500/30"
              }`}
            >
              <CheckCircle2 className="h-3.5 w-3.5 mr-1" />
              นับยอดปกติ ({mangaList.length - totalExcluded})
            </Button>
            <Button
              type="button"
              variant={filterPayout === "excluded" ? "default" : "outline"}
              size="sm"
              onClick={() => setFilterPayout("excluded")}
              className={`text-xs h-8 ${
                filterPayout === "excluded"
                  ? "bg-amber-600 hover:bg-amber-700 text-white"
                  : "text-amber-400 hover:text-amber-300 border-amber-500/40"
              }`}
            >
              <Coins className="h-3.5 w-3.5 mr-1" />
              ไม่นับยอดเบิกจ่าย ({totalExcluded})
            </Button>
          </div>
        </div>

        {/* Project Mode Quick Filter */}
        <div className="flex items-center gap-1.5 flex-wrap pt-2 border-t border-slate-800/80">
          <span className="text-xs text-slate-400 flex items-center gap-1 mr-1">
            <Power className="h-3.5 w-3.5 text-slate-400" /> โหมดโปรเจค:
          </span>
          <Button
            type="button"
            variant={filterProjectMode === "all" ? "default" : "outline"}
            size="sm"
            onClick={() => setFilterProjectMode("all")}
            className="text-xs h-7 px-2.5"
          >
            ทั้งหมด ({mangaList.length})
          </Button>
          <Button
            type="button"
            variant={filterProjectMode === "active" ? "default" : "outline"}
            size="sm"
            onClick={() => setFilterProjectMode(filterProjectMode === "active" ? "all" : "active")}
            className={`text-xs h-7 px-2.5 flex items-center gap-1.5 ${
              filterProjectMode === "active"
                ? "bg-emerald-600 hover:bg-emerald-700 text-white"
                : "text-emerald-400 hover:text-emerald-300 border-emerald-500/30"
            }`}
          >
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
            ทำอยู่ ({projectModeCounts.active})
          </Button>
          <Button
            type="button"
            variant={filterProjectMode === "dropped" ? "default" : "outline"}
            size="sm"
            onClick={() => setFilterProjectMode(filterProjectMode === "dropped" ? "all" : "dropped")}
            className={`text-xs h-7 px-2.5 flex items-center gap-1.5 ${
              filterProjectMode === "dropped"
                ? "bg-rose-600 hover:bg-rose-700 text-white"
                : "text-rose-400 hover:text-rose-300 border-rose-500/40"
            }`}
          >
            <Ban className="h-3 w-3" />
            เลิกทำแล้ว ({projectModeCounts.dropped})
          </Button>
        </div>

        {/* Platform Quick Filter */}
        <div className="flex items-center gap-1.5 flex-wrap pt-2 border-t border-slate-800/80">
          <span className="text-xs text-slate-400 flex items-center gap-1 mr-1">
            <Globe className="h-3.5 w-3.5 text-slate-400" /> แพลตฟอร์ม:
          </span>
          <Button
            type="button"
            variant={filterPlatform === "all" ? "default" : "outline"}
            size="sm"
            onClick={() => setFilterPlatform("all")}
            className="text-xs h-7 px-2.5"
          >
            ทุกแพลตฟอร์ม
          </Button>
          {TARGET_PLATFORMS.map((tp) => {
            const isSelected = filterPlatform === tp.id
            const count = platformCounts[tp.id] || 0
            return (
              <Button
                key={tp.id}
                type="button"
                variant={isSelected ? "default" : "outline"}
                size="sm"
                onClick={() => setFilterPlatform(isSelected ? "all" : tp.id)}
                className={`text-xs h-7 px-2.5 flex items-center gap-1.5 ${
                  isSelected ? "" : tp.badgeClass
                }`}
              >
                <span className={`h-1.5 w-1.5 rounded-full ${tp.dotClass}`} />
                {tp.label} ({count})
              </Button>
            )
          })}
        </div>

        {/* Typeset Difficulty Quick Filter */}
        <div className="flex items-center gap-1.5 flex-wrap pt-2 border-t border-slate-800/80">
          <span className="text-xs text-slate-400 flex items-center gap-1 mr-1">
            <Tag className="h-3.5 w-3.5 text-slate-400" /> ระดับงานลงคำ:
          </span>
          <Button
            type="button"
            variant={filterDifficulty === "all" ? "default" : "outline"}
            size="sm"
            onClick={() => setFilterDifficulty("all")}
            className="text-xs h-7 px-2.5"
          >
            ทั้งหมด ({mangaList.length})
          </Button>
          {TYPESET_DIFFICULTIES.map((diff) => {
            const isSelected = filterDifficulty === diff.id
            const count = difficultyCounts[diff.id] || 0
            return (
              <Button
                key={diff.id}
                type="button"
                variant={isSelected ? "default" : "outline"}
                size="sm"
                onClick={() => setFilterDifficulty(isSelected ? "all" : diff.id)}
                className={`text-xs h-7 px-2.5 flex items-center gap-1.5 ${
                  isSelected ? "" : diff.badgeClass
                }`}
              >
                <span className={`h-1.5 w-1.5 rounded-full ${diff.dotClass}`} />
                {diff.label} ({count})
              </Button>
            )
          })}
          <Button
            type="button"
            variant={filterDifficulty === "unset" ? "default" : "outline"}
            size="sm"
            onClick={() => setFilterDifficulty(filterDifficulty === "unset" ? "all" : "unset")}
            className="text-xs h-7 px-2.5 text-slate-400"
          >
            ยังไม่ระบุ ({difficultyCounts.unset})
          </Button>
        </div>

        <div className="flex items-center gap-1.5 flex-wrap pt-2 border-t border-slate-800/80">
          <span className="text-xs text-slate-400 flex items-center gap-1 mr-1">
            <Languages className="h-3.5 w-3.5 text-slate-400" /> โหมดแปล:
          </span>
          <Button
            type="button"
            variant={filterTranslationMode === "all" ? "default" : "outline"}
            size="sm"
            onClick={() => setFilterTranslationMode("all")}
            className="text-xs h-7 px-2.5"
          >
            ทั้งหมด ({mangaList.length})
          </Button>
          {TRANSLATION_MODES.map((tm) => {
            const filterKey = tm.id === "" ? "auto" : tm.id
            const isSelected = filterTranslationMode === filterKey
            const count = translationModeCounts[filterKey] || 0
            return (
              <Button
                key={filterKey}
                type="button"
                variant={isSelected ? "default" : "outline"}
                size="sm"
                onClick={() => setFilterTranslationMode(isSelected ? "all" : filterKey)}
                className={`text-xs h-7 px-2.5 flex items-center gap-1.5 ${
                  isSelected ? "" : tm.badgeClass
                }`}
              >
                <span className={`h-1.5 w-1.5 rounded-full ${tm.dotClass}`} />
                {tm.label} ({count})
              </Button>
            )
          })}
        </div>
      </div>

      {/* Manga Table */}
      <Card className="overflow-hidden">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>ชื่อมังงะ</TableHead>
              <TableHead>Slug</TableHead>
              <TableHead>แพลตฟอร์ม</TableHead>
              <TableHead className="text-center min-w-[165px]">โหมดโปรเจค</TableHead>
              <TableHead>วันปล่อยดิบ</TableHead>
              <TableHead>ตอนล่าสุด</TableHead>
              <TableHead>Google Docs รวมแปล</TableHead>
              <TableHead className="text-center min-w-[165px] bg-emerald-500/5">
                <span className="flex items-center justify-center gap-1 text-emerald-300 font-semibold">
                  <Tag className="h-3.5 w-3.5" /> ระดับงานลงคำ
                </span>
              </TableHead>
              <TableHead className="text-center min-w-[215px] bg-sky-500/5">
                <span className="flex items-center justify-center gap-1 text-sky-300 font-semibold">
                  <Languages className="h-3.5 w-3.5" /> โหมดแปล
                </span>
              </TableHead>
              <TableHead className="text-center min-w-[170px] bg-amber-500/5">
                <span className="flex items-center justify-center gap-1 text-amber-300 font-semibold">
                  <Coins className="h-3.5 w-3.5" /> เกณฑ์เบิกจ่าย (แปล)
                </span>
              </TableHead>
              <TableHead>อัปเดตล่าสุด</TableHead>
              <TableHead className="text-center w-28">จัดการ</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {filteredMangaList.length === 0 ? (
              <TableRow>
                <TableCell
                  colSpan={12}
                  className="text-center py-12 text-slate-400"
                >
                  {searchQuery || filterProjectMode !== "all" || filterPayout !== "all" || filterPlatform !== "all" || filterDifficulty !== "all" || filterTranslationMode !== "all"
                    ? "ไม่พบข้อมูลที่ตรงกับเงื่อนไขการค้นหา/ตัวกรอง"
                    : "ไม่มีข้อมูลแสดงผล"}
                </TableCell>
              </TableRow>
            ) : (
              filteredMangaList.map((m) => {
                const urgent = isUrgentManga(m)
                const dropped = isMangaDropped(m)
                const excludeTranslate = isTranslatePayoutExcluded(m)
                const autoTranslate = isAutoTranslateInProgress(m)
                const lockedTranslator = String(m.lockedtranslator || "").trim()
                const scanGroup = m.scangroup || m.ScanGroup || ""
                const diff = getMangaTypesetDifficulty(m)
                const diffMeta = getTypesetDifficultyMeta(diff)
                const translationMode = getMangaTranslationMode(m)
                const translationModeMeta = getTranslationModeMeta(translationMode)
                return (
                  <TableRow key={m.mangaid} className={dropped ? "opacity-65 bg-rose-950/10" : undefined}>
                    <TableCell>
                      <div className="font-semibold text-slate-100 flex items-center gap-1.5 flex-wrap">
                        {urgent && !dropped && <span>🔥</span>}
                        <span className={dropped ? "line-through text-slate-400" : ""}>{m.manganame || "Untitled"}</span>
                        {dropped && (
                          <span
                            className="inline-flex items-center gap-1 rounded bg-rose-950/80 border border-rose-500/60 px-1.5 py-0.5 text-[10px] font-semibold text-rose-300 shadow-sm"
                            title="โปรเจคนี้เลิกทำแล้ว — Raw Tracker จะไม่ดาวน์โหลดเรื่องนี้"
                          >
                            <Ban className="h-2.5 w-2.5 text-rose-400" />
                            เลิกทำแล้ว
                          </span>
                        )}
                        {diffMeta && (
                          <span
                            className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[10px] font-semibold shadow-sm ${diffMeta.badgeClass}`}
                            title={`ระดับงานลงคำ: ${diffMeta.label}`}
                          >
                            <span className={`h-1.5 w-1.5 rounded-full ${diffMeta.dotClass}`} />
                            {diffMeta.label}
                          </span>
                        )}
                        {translationMode !== "" && (
                          <span
                            className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[10px] font-semibold shadow-sm ${translationModeMeta.badgeClass}`}
                            title={`โหมดแปล: ${translationModeMeta.label}`}
                          >
                            <span className={`h-1.5 w-1.5 rounded-full ${translationModeMeta.dotClass}`} />
                            {translationModeMeta.label}
                          </span>
                        )}
                        {scanGroup && (
                          <span
                            className="inline-flex items-center gap-1 rounded bg-purple-950/60 border border-purple-500/40 px-1.5 py-0.5 text-[10px] font-medium text-purple-300"
                            title={`ค่ายแปลต้นฉบับ: ${scanGroup}`}
                          >
                            <Users className="h-2.5 w-2.5 text-purple-400" />
                            {scanGroup}
                          </span>
                        )}
                        {lockedTranslator && (
                          <span
                            className="inline-flex items-center gap-1 rounded bg-sky-950/60 border border-sky-500/40 px-1.5 py-0.5 text-[10px] font-medium text-sky-300"
                            title={`ผู้แปลหลัก (Auto-select): ${lockedTranslator}`}
                          >
                            <Languages className="h-2.5 w-2.5 text-sky-400" />
                            แปล: {lockedTranslator}
                          </span>
                        )}
                        {autoTranslate && (
                          <span
                            className="inline-flex items-center gap-1 rounded bg-cyan-950/80 border border-cyan-500/60 px-1.5 py-0.5 text-[10px] font-semibold text-cyan-300 shadow-sm"
                            title="คิวใหม่หรือคิวที่อัพเสร็จแล้วของเรื่องนี้จะตั้งค่า TranslateStatus = กำลังทำ อัตโนมัติ (ไม่มีผลย้อนหลังกับคิวเก่า)"
                          >
                            <Clock className="h-2.5 w-2.5 text-cyan-400" />
                            อัพคิว→แปลกำลังทำ
                          </span>
                        )}
                        {excludeTranslate && (
                          <span
                            className="inline-flex items-center gap-1 rounded bg-amber-950/80 border border-amber-500/60 px-1.5 py-0.5 text-[10px] font-semibold text-amber-300 shadow-sm"
                            title="เรื่องนี้ไม่เข้าเกณฑ์นับยอดเบิกจ่ายของการแปล"
                          >
                            <Coins className="h-2.5 w-2.5 text-amber-400" />
                            ไม่นับยอดแปล
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-slate-400 mt-0.5 flex flex-wrap items-center gap-2">
                        {m.originalurl ? (
                          <a
                            href={m.originalurl}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 text-indigo-400 hover:underline"
                          >
                            {m.originalname || "Link"}{" "}
                            <ExternalLink className="h-3 w-3" />
                          </a>
                        ) : (
                          m.originalname || "-"
                        )}
                        {m.translationdocurl && (
                          <a
                            href={m.translationdocurl}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 text-blue-400 hover:text-blue-300 hover:underline bg-blue-950/40 px-1.5 py-0.5 rounded border border-blue-800/50"
                            title="เปิด Google Docs เก็บงานแปลทุกตอน"
                          >
                            <FileText className="h-3 w-3" />
                            Docs รวมแปล
                            <ExternalLink className="h-2.5 w-2.5 opacity-70" />
                          </a>
                        )}
                      </div>
                    </TableCell>
                    <TableCell className="text-xs font-mono text-amber-300">
                      {m.slug || "-"}
                    </TableCell>
                    <TableCell>
                      {(() => {
                        const plats = parsePlatforms(m.platforms || m.Platforms)
                        if (plats.length === 0) {
                          return <span className="text-xs text-slate-500 font-mono">-</span>
                        }
                        return (
                          <div className="flex flex-wrap items-center gap-1 max-w-[170px]">
                            {TARGET_PLATFORMS.map((tp) => {
                              if (!plats.includes(tp.id)) return null
                              return (
                                <span
                                  key={tp.id}
                                  className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[10px] font-medium ${tp.badgeClass}`}
                                  title={`ลงที่ ${tp.label}`}
                                >
                                  <span className={`h-1.5 w-1.5 rounded-full ${tp.dotClass}`} />
                                  {tp.label}
                                </span>
                              )
                            })}
                          </div>
                        )
                      })()}
                    </TableCell>
                    <TableCell className="text-center">
                      <div className="inline-flex items-center gap-1 rounded-lg bg-[#0b1120] p-1 border border-slate-800">
                        <button
                          type="button"
                          disabled={updatingStatusId === m.mangaid}
                          onClick={() => handleSetProjectMode(m, "Ongoing")}
                          title="โปรเจคกำลังทำอยู่ (Raw Tracker ทำงานตามปกติ)"
                          className={`inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-semibold transition-all cursor-pointer border ${
                            !dropped
                              ? "bg-emerald-500/25 text-emerald-300 border-emerald-500/60 shadow-sm"
                              : "bg-transparent text-slate-400 border-transparent hover:text-emerald-300 hover:bg-emerald-500/10"
                          }`}
                        >
                          <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 shrink-0" />
                          <span>ทำอยู่</span>
                        </button>
                        <button
                          type="button"
                          disabled={updatingStatusId === m.mangaid}
                          onClick={() => handleSetProjectMode(m, "Drop")}
                          title="เลิกทำแล้ว (ปิดโปรเจค — Raw Tracker จะไม่ดาวน์โหลดเรื่องนี้)"
                          className={`inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-semibold transition-all cursor-pointer border ${
                            dropped
                              ? "bg-rose-500/25 text-rose-300 border-rose-500/60 shadow-sm"
                              : "bg-transparent text-slate-400 border-transparent hover:text-rose-300 hover:bg-rose-500/10"
                          }`}
                        >
                          <Ban className="h-2.5 w-2.5 shrink-0" />
                          <span>เลิกทำแล้ว</span>
                        </button>
                      </div>
                      {String(m.status || "").toLowerCase() === "completed" && (
                        <div className="mt-1">
                          <Badge variant="secondary" className="text-[10px]">
                            จบแล้ว
                          </Badge>
                        </div>
                      )}
                    </TableCell>
                    <TableCell className="text-xs text-slate-300">
                      {m.releaseday && m.releaseday !== "None"
                        ? m.releaseday
                        : "-"}
                    </TableCell>
                    <TableCell className="font-medium">
                      Ch. {m.lastchapter || "0"}
                    </TableCell>
                    <TableCell>
                      {m.translationdocurl ? (
                        <a
                          href={m.translationdocurl}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium bg-blue-500/10 text-blue-400 border border-blue-500/30 hover:bg-blue-500/20 hover:text-blue-300 transition-colors"
                          title={m.translationdocurl}
                        >
                          <FileText className="h-3.5 w-3.5 text-blue-400" />
                          เปิด Docs
                          <ExternalLink className="h-3 w-3 opacity-70" />
                        </a>
                      ) : (
                        <button
                          type="button"
                          onClick={() => onOpenEditManga(m)}
                          className="inline-flex items-center gap-1 text-xs text-slate-500 hover:text-indigo-400 transition-colors"
                          title="คลิกเพื่อแก้ไขและใส่ลิงก์ Google Docs"
                        >
                          <Plus className="h-3 w-3" /> เพิ่มลิงก์ Docs
                        </button>
                      )}
                    </TableCell>

                    {/* Quick Toggle ระดับงานลงคำ (ลงคำง่าย / ลงคำยาก) */}
                    <TableCell className="text-center bg-emerald-500/5">
                      <div className="inline-flex items-center gap-1 rounded-lg bg-[#0b1120] p-1 border border-slate-800">
                        <button
                          type="button"
                          disabled={updatingDiffId === m.mangaid}
                          onClick={() => handleSetTypesetDifficulty(m, "easy")}
                          title={
                            diff === "easy"
                              ? "ขณะนี้: ลงคำง่าย (คลิกอีกครั้งเพื่อล้างค่า)"
                              : "คลิกเพื่อตั้งค่าเป็น ลงคำง่าย"
                          }
                          className={`inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-semibold transition-all cursor-pointer border ${
                            diff === "easy"
                              ? "bg-emerald-500/25 text-emerald-300 border-emerald-500/60 shadow-sm"
                              : "bg-transparent text-slate-400 border-transparent hover:text-emerald-300 hover:bg-emerald-500/10"
                          }`}
                        >
                          <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 shrink-0" />
                          <span>ลงคำง่าย</span>
                        </button>
                        <button
                          type="button"
                          disabled={updatingDiffId === m.mangaid}
                          onClick={() => handleSetTypesetDifficulty(m, "hard")}
                          title={
                            diff === "hard"
                              ? "ขณะนี้: ลงคำยาก (คลิกอีกครั้งเพื่อล้างค่า)"
                              : "คลิกเพื่อตั้งค่าเป็น ลงคำยาก"
                          }
                          className={`inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-semibold transition-all cursor-pointer border ${
                            diff === "hard"
                              ? "bg-rose-500/25 text-rose-300 border-rose-500/60 shadow-sm"
                              : "bg-transparent text-slate-400 border-transparent hover:text-rose-300 hover:bg-rose-500/10"
                          }`}
                        >
                          <span className="h-1.5 w-1.5 rounded-full bg-rose-400 shrink-0" />
                          <span>ลงคำยาก</span>
                        </button>
                      </div>
                    </TableCell>

                    <TableCell className="text-center bg-sky-500/5">
                      <div className="inline-flex items-center gap-1 rounded-lg bg-[#0b1120] p-1 border border-slate-800">
                        {TRANSLATION_MODES.map((tm) => {
                          const isActive = translationMode === tm.id
                          const activeClass =
                            tm.id === "modern"
                              ? "bg-sky-500/25 text-sky-300 border-sky-500/60 shadow-sm"
                              : tm.id === "wuxia"
                              ? "bg-amber-500/25 text-amber-300 border-amber-500/60 shadow-sm"
                              : "bg-slate-600/30 text-slate-100 border-slate-500/60 shadow-sm"
                          const hoverClass =
                            tm.id === "modern"
                              ? "hover:text-sky-300 hover:bg-sky-500/10"
                              : tm.id === "wuxia"
                              ? "hover:text-amber-300 hover:bg-amber-500/10"
                              : "hover:text-slate-200 hover:bg-slate-700/40"
                          return (
                            <button
                              key={tm.id || "auto"}
                              type="button"
                              disabled={updatingTranslationModeId === m.mangaid}
                              onClick={() => handleSetTranslationMode(m, tm.id)}
                              title={`โหมดแปล: ${tm.label}`}
                              className={`inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-semibold transition-all cursor-pointer border ${
                                isActive
                                  ? activeClass
                                  : `bg-transparent text-slate-400 border-transparent ${hoverClass}`
                              }`}
                            >
                              <span className={`h-1.5 w-1.5 rounded-full ${tm.dotClass} shrink-0`} />
                              <span>{tm.label}</span>
                            </button>
                          )
                        })}
                      </div>
                    </TableCell>

                    {/* Quick Toggle เกณฑ์เบิกจ่าย */}
                    <TableCell className="text-center bg-amber-500/5">
                      <button
                        type="button"
                        disabled={updatingPayoutId === m.mangaid}
                        onClick={() => handleToggleExcludePayout(m)}
                        title={
                          excludeTranslate
                            ? "ขณะนี้: ไม่นับยอดเบิกจ่าย (คลิกเพื่อเปลี่ยนเป็นนับยอดปกติ)"
                            : "ขณะนี้: นับยอดปกติ (คลิกเพื่อยกเว้นการนับยอดเบิกจ่าย)"
                        }
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer border shadow-sm ${
                          excludeTranslate
                            ? "bg-amber-500/20 text-amber-300 border-amber-500/60 hover:bg-amber-500/30 hover:border-amber-400"
                            : "bg-slate-800/80 text-slate-300 border-slate-700 hover:bg-slate-700 hover:text-white hover:border-slate-500"
                        }`}
                      >
                        {updatingPayoutId === m.mangaid ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin text-amber-400" />
                        ) : excludeTranslate ? (
                          <Coins className="h-3.5 w-3.5 text-amber-400 shrink-0" />
                        ) : (
                          <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400 shrink-0" />
                        )}
                        <span>
                          {updatingPayoutId === m.mangaid
                            ? "กำลังบันทึก..."
                            : excludeTranslate
                            ? "ไม่นับยอดเบิกจ่าย"
                            : "นับยอดปกติ"}
                        </span>
                      </button>
                    </TableCell>

                    <TableCell className="text-xs text-slate-400">
                      <div>{timeSince(m.lastupdated)}</div>
                      {m.lastupdated && (
                        <div className="text-[11px] text-slate-500">
                          {new Date(m.lastupdated).toLocaleDateString("th-TH")}
                        </div>
                      )}
                    </TableCell>
                    <TableCell className="text-center">
                      <div className="flex items-center justify-center gap-1.5">
                        <Button
                          variant="outline"
                          size="icon"
                          className="h-8 w-8"
                          onClick={() => onOpenEditManga(m)}
                          title="แก้ไขข้อมูลมังงะ"
                        >
                          <Pencil className="h-3.5 w-3.5 text-indigo-400" />
                        </Button>
                        <Button
                          variant="destructive"
                          size="icon"
                          className="h-8 w-8"
                          onClick={() => handleDeleteManga(String(m.mangaid))}
                          title="ลบมังงะ"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                )
              })
            )}
          </TableBody>
        </Table>
      </Card>

      {/* GAS API URL Settings */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base flex items-center gap-2">
            <Link2 className="h-4 w-4 text-indigo-400" />
            ตั้งค่า GAS API URL (Web App Endpoint)
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-2">
          <p className="text-xs text-slate-400">
            ใช้สำหรับเปลี่ยนลิงก์เชื่อมต่อกรณีที่มีการ Deploy Web App ใหม่บน Google Apps Script
          </p>
          <div className="flex flex-col sm:flex-row gap-2 pt-1">
            <Input
              type="url"
              value={gasUrlInput}
              onChange={(e) => setGasUrlInput(e.target.value)}
              placeholder="https://script.google.com/macros/s/.../exec"
              className="flex-1 text-xs font-mono"
            />
            <Button
              size="sm"
              onClick={() => {
                setGasUrl(gasUrlInput)
                toast.success("บันทึก GAS API URL เรียบร้อยแล้ว")
              }}
            >
              บันทึก URL
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={() => {
                setGasUrlInput(DEFAULT_GAS_URL)
                setGasUrl(DEFAULT_GAS_URL)
                toast.info("คืนค่าเป็น URL เริ่มต้นแล้ว")
              }}
            >
              <RotateCcw className="h-3.5 w-3.5" /> ค่าเริ่มต้น
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}
