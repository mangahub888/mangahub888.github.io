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
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { SearchableSelect } from "@/components/ui/searchable-select"
import { callGasApi } from "@/api/gasClient"
import { toast } from "sonner"
import { Plus, Bot, Sparkles, Play, RefreshCw } from "lucide-react"
import { resolveTypesetterName, resolveInitialTranslateStatus } from "@/lib/utils"

// ==========================================
// 1. ADD QUEUE MODAL
// ==========================================
interface AddQueueModalProps {
  open: boolean
  onClose: () => void
  mangaList: any[]
  teamList: any[]
  onOpenAddManga: () => void
  preselectedMangaId?: string
  preselectedChapter?: string
  onSuccess: (queue: any[], manga?: any[]) => void
}

export function AddQueueModal({
  open,
  onClose,
  mangaList,
  teamList,
  onOpenAddManga,
  preselectedMangaId,
  preselectedChapter,
  onSuccess,
}: AddQueueModalProps) {
  const [mangaId, setMangaId] = React.useState("")
  const [chapter, setChapter] = React.useState("")
  const [chapterTitle, setChapterTitle] = React.useState("")
  const [costPerChapter, setCostPerChapter] = React.useState<string | number>(0)
  const [uploaderName, setUploaderName] = React.useState("")
  const [rawLinkInput, setRawLinkInput] = React.useState("")
  const [extractorName, setExtractorName] = React.useState("Kikkuk")
  const [extractLinkInput, setExtractLinkInput] = React.useState("")
  const [translatorName, setTranslatorName] = React.useState("เร")
  const [typesetterName, setTypesetterName] = React.useState("")
  const [typesetType, setTypesetType] = React.useState<"จีน" | "เกาหลี">("จีน")
  const [publisherName, setPublisherName] = React.useState("")
  const [workLink, setWorkLink] = React.useState("")
  const [note, setNote] = React.useState("")
  const [submitting, setSubmitting] = React.useState(false)

  const defaultTypesetter = React.useMemo(() => {
    const tillyMember = (teamList || []).find(
      (m) => String(m.name || "").trim().toLowerCase() === "tilly"
    )
    return tillyMember ? tillyMember.name : "Tilly"
  }, [teamList])

  React.useEffect(() => {
    if (open) {
      if (!preselectedMangaId) {
        setMangaId("")
        setCostPerChapter(0)
        setUploaderName("")
        setRawLinkInput("")
        setExtractorName("Kikkuk")
        setExtractLinkInput("")
        setTranslatorName("เร")
        setTypesetterName(defaultTypesetter)
        setTypesetType("จีน")
        setPublisherName("")
        setWorkLink("")
        setNote("")
      }
      setChapter(preselectedChapter || "")
    }
  }, [open, preselectedMangaId, preselectedChapter, defaultTypesetter])

  React.useEffect(() => {
    if (preselectedMangaId) {
      handleMangaChange(String(preselectedMangaId))
    }
  }, [preselectedMangaId, mangaList])

  const handleMangaChange = (id: string) => {
    setMangaId(id)
    const manga = (mangaList || []).find(
      (m) => m.mangaid != null && String(m.mangaid) === String(id)
    )
    if (manga) {
      setCostPerChapter(manga.costperchapter || 0)
      setTypesetterName((manga.lockedtypesetter || "").trim())
      setPublisherName((manga.lockedpublisher || "").trim())
      const locked = (manga.lockedtranslator || "").trim()
      if (locked.toLowerCase().includes("pratchaya")) {
        setTranslatorName(manga.lockedtranslator)
      } else if (locked) {
        setTranslatorName(manga.lockedtranslator)
      } else {
        setTranslatorName("เร")
      }
      // ใส่คิวลงคำ default เป็น tilly โดยดูชื่อ จาก team member ในทุกมังงะ
      setTypesetterName(defaultTypesetter)
    } else {
      setCostPerChapter(0)
      setTranslatorName("เร")
      setTypesetterName(defaultTypesetter)
      setPublisherName("")
    }
  }

  const mangaOptions = React.useMemo(
    () =>
      (mangaList || []).map((m) => ({
        value: String(m.mangaid),
        label: m.manganame,
      })),
    [mangaList]
  )

  const teamOptions = React.useMemo(
    () => [
      { value: "", label: "-- เลือกผู้รับผิดชอบ --" },
      ...(teamList || []).map((m) => ({
        value: m.name,
        label: `${m.name}${m.role ? ` (${m.role})` : ""}`,
      })),
    ],
    [teamList]
  )

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!mangaId || !chapter.trim()) {
      toast.warning("กรุณาเลือกมังงะและระบุตอนที่")
      return
    }

    setSubmitting(true)
    try {
      const manga = (mangaList || []).find(
        (m) => m.mangaid != null && String(m.mangaid) === String(mangaId)
      )
      const needsExtract = manga
        ? manga.needsextract === true || String(manga.needsextract) === "true"
        : true

      let combinedLinks = workLink.trim()
      if (rawLinkInput.trim()) {
        combinedLinks +=
          (combinedLinks ? "\n" : "") + `[อัป Raw] ${rawLinkInput.trim()}`
      }
      if (extractLinkInput.trim()) {
        combinedLinks +=
          (combinedLinks ? "\n" : "") + `[ดึงคำ] ${extractLinkInput.trim()}`
      }

      // Sync cost if changed
      if (
        manga &&
        parseFloat(String(costPerChapter)) !==
          parseFloat(String(manga.costperchapter || 0))
      ) {
        callGasApi("UPDATE_MANGA", {
          id: mangaId,
          data: { ...manga, costperchapter: costPerChapter },
        }).catch(() => {})
      }

      const payload = {
        mangaid: mangaId,
        chapter: chapter.trim(),
        uploadstatus: "รอเริ่ม",
        uploadername: uploaderName,
        extractstatus: "skip",
        extractorname: extractorName || "Kikkuk",
        translatestatus: resolveInitialTranslateStatus(manga),
        translatorname: translatorName,
        typesetstatus: "รอเริ่ม",
        typesettername: typesetterName,
        typesettype: typesetType,
        publishstatus: "รอเริ่ม",
        publishername: publisherName,
        poststatus: "รอเริ่ม",
        worklink: combinedLinks,
        note: note.trim(),
      }

      const res = await callGasApi("ADD_QUEUE", payload)
      toast.success("✅ เพิ่มคิวงานเรียบร้อยแล้ว")
      onSuccess(res.queue || [], res.manga)
      onClose()
    } catch (err: any) {
      toast.error(err.message || "การเพิ่มคิวงานล้มเหลว")
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="max-w-xl">
        <DialogHeader>
          <DialogTitle className="text-xl">เพิ่มคิวงานใหม่</DialogTitle>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4 mt-2">
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
            <div className="sm:col-span-2 space-y-1.5">
              <Label>เลือกมังงะ *</Label>
              <div className="flex gap-2">
                <SearchableSelect
                  options={mangaOptions}
                  value={mangaId}
                  onChange={handleMangaChange}
                  placeholder="-- เลือกมังงะ --"
                  searchPlaceholder="ค้นหามังงะ..."
                />
                <Button
                  type="button"
                  size="icon"
                  onClick={onOpenAddManga}
                  title="เพิ่มมังงะใหม่"
                  className="shrink-0 h-10 w-10"
                >
                  <Plus className="h-4 w-4" />
                </Button>
              </div>
            </div>

            <div className="space-y-1.5">
              <Label>ตอนที่ *</Label>
              <Input
                placeholder="เช่น 123 หรือ 1-10"
                value={chapter}
                onChange={(e) => setChapter(e.target.value)}
                required
              />
            </div>

            <div className="space-y-1.5">
              <Label>ต้นทุนต่อตอน</Label>
              <Input
                type="number"
                step="0.01"
                value={costPerChapter}
                onChange={(e) => setCostPerChapter(e.target.value)}
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label>ชื่อตอนต้นฉบับ (Raw Chapter Title)</Label>
            <Input
              value={chapterTitle}
              onChange={(e) => setChapterTitle(e.target.value)}
              placeholder="เช่น 第374话 叙旧 หรือ Chapter 242 (เก็บอัตโนมัติจาก Raw Tracker)"
            />
          </div>

          <div className="space-y-1.5">
            <Label>🔼 ผู้อัปโหลด Raw</Label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <SearchableSelect
                options={teamOptions}
                value={uploaderName}
                onChange={setUploaderName}
                placeholder="-- เลือกผู้รับผิดชอบ --"
              />
              <Input
                placeholder="ลิงก์ Raw (เช่น https://...)"
                value={rawLinkInput}
                onChange={(e) => setRawLinkInput(e.target.value)}
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label>📝 QC ดึงคำ (kikkuk)</Label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <SearchableSelect
                options={teamOptions}
                value={extractorName}
                onChange={setExtractorName}
                placeholder="-- เลือกผู้รับผิดชอบ --"
              />
              <Input
                placeholder="ลิงก์ดึงคำ (เช่น https://...)"
                value={extractLinkInput}
                onChange={(e) => setExtractLinkInput(e.target.value)}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="space-y-1.5">
              <Label>🌐 ผู้แปล (Translator)</Label>
              <SearchableSelect
                options={teamOptions}
                value={translatorName}
                onChange={setTranslatorName}
                placeholder="-- เลือกผู้รับผิดชอบ --"
              />
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <Label>✍️ ผู้ลงคำ (Typesetter)</Label>
                <span className="text-[10px] text-slate-400 font-medium">เรทลงคำ:</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-1.5">
                <div className="sm:col-span-2">
                  <SearchableSelect
                    options={teamOptions}
                    value={typesetterName}
                    onChange={setTypesetterName}
                    placeholder="-- เลือกผู้รับผิดชอบ --"
                  />
                </div>
                <select
                  value={typesetType}
                  onChange={(e) => setTypesetType(e.target.value as "จีน" | "เกาหลี")}
                  className="flex h-10 w-full rounded-lg border border-[#26334d] bg-[#0b1120] px-2 py-2 text-xs font-semibold text-slate-200 cursor-pointer"
                >
                  <option value="จีน">🇨🇳 เรทจีน</option>
                  <option value="เกาหลี">🇰🇷 เรทเกาหลี</option>
                </select>
              </div>
            </div>

            <div className="space-y-1.5">
              <Label>📤 ผู้เผยแพร่ (Publisher)</Label>
              <SearchableSelect
                options={teamOptions}
                value={publisherName}
                onChange={setPublisherName}
                placeholder="-- เลือกผู้รับผิดชอบ --"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label>🔗 ลิงก์งาน (Work Link)</Label>
            <Input
              placeholder="https://..."
              value={workLink}
              onChange={(e) => setWorkLink(e.target.value)}
            />
          </div>

          <div className="space-y-1.5">
            <Label>📌 หมายเหตุ</Label>
            <Textarea
              rows={2}
              placeholder="หมายเหตุเพิ่มเติม..."
              value={note}
              onChange={(e) => setNote(e.target.value)}
            />
          </div>

          <DialogFooter className="pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={onClose}
              disabled={submitting}
            >
              ยกเลิก
            </Button>
            <Button type="submit" disabled={submitting}>
              {submitting ? "กำลังบันทึก..." : "บันทึกคิวงาน"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

// ==========================================
// 2. UPDATE FULL QUEUE MODAL
// ==========================================
interface UpdateQueueModalProps {
  open: boolean
  onClose: () => void
  item: any | null
  mangaList: any[]
  teamList: any[]
  onSuccess: (queue: any[]) => void
}

export function UpdateQueueModal({
  open,
  onClose,
  item,
  mangaList,
  teamList,
  onSuccess,
}: UpdateQueueModalProps) {
  const [chapter, setChapter] = React.useState("")
  const [chapterTitle, setChapterTitle] = React.useState("")
  const [costPerChapter, setCostPerChapter] = React.useState<string | number>(0)
  const [uploadStatus, setUploadStatus] = React.useState("รอเริ่ม")
  const [uploaderName, setUploaderName] = React.useState("")
  const [rawLink, setRawLink] = React.useState("")
  const [ocrStatus, setOcrStatus] = React.useState("รอเริ่ม")

  const [extractStatus, setExtractStatus] = React.useState("รอเริ่ม")
  const [extractorName, setExtractorName] = React.useState("Kikkuk")
  const [extractLink, setExtractLink] = React.useState("")

  const [translateStatus, setTranslateStatus] = React.useState("รอเริ่ม")
  const [translatorName, setTranslatorName] = React.useState("")

  const [typesetStatus, setTypesetStatus] = React.useState("รอเริ่ม")
  const [typesetterName, setTypesetterName] = React.useState("")
  const [typesetType, setTypesetType] = React.useState<"จีน" | "เกาหลี">("จีน")

  const [publishStatus, setPublishStatus] = React.useState("รอเริ่ม")
  const [publisherName, setPublisherName] = React.useState("")

  const [postStatus, setPostStatus] = React.useState("รอเริ่ม")
  const [posterName, setPosterName] = React.useState("")

  const [workLink, setWorkLink] = React.useState("")
  const [note, setNote] = React.useState("")
  const [submitting, setSubmitting] = React.useState(false)

  const defaultTypesetter = React.useMemo(() => {
    const tillyMember = (teamList || []).find(
      (m) => String(m.name || "").trim().toLowerCase() === "tilly"
    )
    return tillyMember ? tillyMember.name : "Tilly"
  }, [teamList])

  const manga = React.useMemo(() => {
    if (!item) return null
    return (mangaList || []).find(
      (m) => m.mangaid != null && String(m.mangaid) === String(item.mangaid)
    )
  }, [item, mangaList])

  React.useEffect(() => {
    if (open && item) {
      setChapter(item.chapter || "")
      setChapterTitle(item.chaptertitle || item.chapterTitle || "")
      setCostPerChapter(manga?.costperchapter ?? 0)
      setUploadStatus(item.uploadstatus || "รอเริ่ม")
      setUploaderName(item.uploadername || "")
      setRawLink("")
      setOcrStatus(item.ocrstatus || "รอเริ่ม")

      setExtractStatus(item.extractstatus || "รอเริ่ม")
      setExtractorName(item.extractorname || "Kikkuk")
      setExtractLink("")

      setTranslateStatus(item.translatestatus || "รอเริ่ม")
      const locked = (manga?.lockedtranslator || "").trim()
      const defaultTrans = locked.toLowerCase().includes("pratchaya")
        ? manga?.lockedtranslator
        : (locked || "เร")
      setTranslatorName(item.translatorname || defaultTrans)

      setTypesetStatus(item.typesetstatus || "รอเริ่ม")
      setTypesetterName(resolveTypesetterName(item.typesettername, (manga?.lockedtypesetter || "").trim() || defaultTypesetter))
      setTypesetType(item.typesettype === "เกาหลี" || item.typesetratetype === "เกาหลี" ? "เกาหลี" : "จีน")

      setPublishStatus(item.publishstatus || "รอเริ่ม")
      setPublisherName(item.publishername || (manga?.lockedpublisher || "").trim())

      setPostStatus(item.poststatus || "รอเริ่ม")
      setPosterName(item.postername || (manga?.lockedposter || "").trim())

      setWorkLink(item.worklink || "")
      setNote(item.note || "")
    }
  }, [open, item, manga])

  const teamOptions = React.useMemo(
    () => [
      { value: "", label: "-- เลือกผู้รับผิดชอบ --" },
      ...(teamList || []).map((m) => ({
        value: m.name,
        label: `${m.name}${m.role ? ` (${m.role})` : ""}`,
      })),
    ],
    [teamList]
  )

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!item) return
    setSubmitting(true)

    try {
      let finalWorkLink = workLink.trim()
      if (rawLink.trim()) {
        finalWorkLink = (finalWorkLink + "\n[อัป Raw] " + rawLink.trim()).trim()
      }
      if (extractLink.trim()) {
        finalWorkLink = (finalWorkLink + "\n[ดึงคำ] " + extractLink.trim()).trim()
      }

      if (
        manga &&
        parseFloat(String(costPerChapter)) !==
          parseFloat(String(manga.costperchapter || 0))
      ) {
        callGasApi("UPDATE_MANGA", {
          id: manga.mangaid,
          data: { ...manga, costperchapter: costPerChapter },
        }).catch(() => {})
      }

      const updateData = {
        chapter,
        chaptertitle: chapterTitle,
        uploadstatus: uploadStatus,
        ocrstatus: ocrStatus,
        extractstatus: extractStatus,
        translatestatus: translateStatus,
        typesetstatus: typesetStatus,
        publishstatus: publishStatus,
        poststatus: postStatus,
        uploadername: uploaderName,
        extractorname: extractorName || "Kikkuk",
        translatorname: translatorName,
        typesettername: typesetterName,
        typesettype: typesetType,
        publishername: publisherName,
        postername: posterName,
        worklink: finalWorkLink,
        note,
        ...(translateStatus === "เสร็จแล้ว" && !item.translatetime
          ? { translatetime: new Date().toISOString() }
          : {}),
      }

      const res = await callGasApi("UPDATE_FULL_QUEUE_ITEM", {
        queueId: item.queueid,
        updateData,
      })
      toast.success("บันทึกการแก้ไขเรียบร้อย")
      onSuccess(res.queue || [])
      onClose()
    } catch (err: any) {
      toast.error(err.message || "เกิดข้อผิดพลาดในการอัปเดต")
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle className="text-xl">แก้ไขรายละเอียดงาน</DialogTitle>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4 mt-2">
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
            <div className="sm:col-span-2 space-y-1.5">
              <Label>มังงะ</Label>
              <Input
                value={manga ? manga.manganame : "มังงะไม่ทราบชื่อ"}
                readOnly
                className="opacity-70 cursor-not-allowed"
              />
            </div>
            <div className="space-y-1.5">
              <Label>ตอนที่</Label>
              <Input
                value={chapter}
                onChange={(e) => setChapter(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label>ต้นทุนต่อตอน</Label>
              <Input
                type="number"
                step="0.01"
                value={costPerChapter}
                onChange={(e) => setCostPerChapter(e.target.value)}
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label>ชื่อตอนต้นฉบับ (Raw Chapter Title)</Label>
            <Input
              value={chapterTitle}
              onChange={(e) => setChapterTitle(e.target.value)}
              placeholder="เช่น 第374话 叙旧 หรือ Chapter 242 (เก็บอัตโนมัติจาก Raw Tracker)"
            />
          </div>

          <hr className="border-[#26334d]" />

          {/* Step rows */}
          <div className="space-y-3">
            {/* Upload */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 items-start">
              <div className="space-y-1">
                <Label>🔼 อัป Raw</Label>
                <select
                  className="flex h-10 w-full rounded-lg border border-[#26334d] bg-[#0b1120] px-3 py-2 text-sm text-slate-100"
                  value={uploadStatus}
                  onChange={(e) => setUploadStatus(e.target.value)}
                >
                  <option value="รอเริ่ม">รอเริ่ม</option>
                  <option value="กำลังทำ">กำลังทำ</option>
                  <option value="เสร็จแล้ว">เสร็จแล้ว</option>
                </select>
              </div>
              <div className="sm:col-span-2 space-y-1.5 sm:pt-5">
                <SearchableSelect
                  options={teamOptions}
                  value={uploaderName}
                  onChange={setUploaderName}
                />
                <Input
                  placeholder="เพิ่มลิงก์ Raw ใหม่ (ถ้ามี)"
                  value={rawLink}
                  onChange={(e) => setRawLink(e.target.value)}
                  className="h-8 text-xs"
                />
              </div>
            </div>

            {/* 2. ดึงคำออโต้ (Auto OCR) */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 items-start">
              <div className="space-y-1">
                <Label>🤖 2. ดึงคำออโต้</Label>
                <select
                  className="flex h-10 w-full rounded-lg border border-[#26334d] bg-[#0b1120] px-3 py-2 text-sm text-slate-100"
                  value={ocrStatus}
                  onChange={(e) => setOcrStatus(e.target.value)}
                >
                  <option value="รอเริ่ม">รอเริ่ม</option>
                  <option value="กำลังทำ">กำลังทำ (GitHub Actions)</option>
                  <option value="เสร็จแล้ว">เสร็จแล้ว</option>
                  <option value="skip">ข้าม (skip)</option>
                </select>
              </div>
              <div className="sm:col-span-2 space-y-1.5 sm:pt-5">
                <Input
                  disabled
                  value="AI OCR (best.pt + PaddleOCR) -> สร้าง .mtp เข้าไดรฟ์"
                  className="h-10 text-xs text-slate-400 bg-slate-900/50"
                />
              </div>
            </div>

            {/* Extract */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 items-start">
              <div className="space-y-1">
                <Label>📝 QC ดึงคำ</Label>
                <select
                  className="flex h-10 w-full rounded-lg border border-[#26334d] bg-[#0b1120] px-3 py-2 text-sm text-slate-100"
                  value={extractStatus}
                  onChange={(e) => setExtractStatus(e.target.value)}
                >
                  <option value="รอเริ่ม">รอเริ่ม</option>
                  <option value="กำลังดึง">กำลังดึง</option>
                  <option value="รอแปล">รอแปล</option>
                  <option value="กำลังทำ">กำลังทำ</option>
                  <option value="เสร็จแล้ว">เสร็จแล้ว</option>
                  <option value="skip">ข้าม (skip)</option>
                </select>
              </div>
              <div className="sm:col-span-2 space-y-1.5 sm:pt-5">
                <SearchableSelect
                  options={teamOptions}
                  value={extractorName}
                  onChange={setExtractorName}
                />
                <Input
                  placeholder="เพิ่มลิงก์ดึงคำใหม่ (ถ้ามี)"
                  value={extractLink}
                  onChange={(e) => setExtractLink(e.target.value)}
                  className="h-8 text-xs"
                />
              </div>
            </div>

            {/* Translate */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 items-end">
              <div className="space-y-1">
                <Label>🌐 แปล</Label>
                <select
                  className="flex h-10 w-full rounded-lg border border-[#26334d] bg-[#0b1120] px-3 py-2 text-sm text-slate-100"
                  value={translateStatus}
                  onChange={(e) => setTranslateStatus(e.target.value)}
                >
                  <option value="รอเริ่ม">รอเริ่ม</option>
                  <option value="กำลังทำ">กำลังทำ</option>
                  <option value="เสร็จแล้ว">เสร็จแล้ว</option>
                </select>
              </div>
              <div className="sm:col-span-2">
                <SearchableSelect
                  options={teamOptions}
                  value={translatorName}
                  onChange={setTranslatorName}
                />
              </div>
            </div>

            {/* Typeset */}
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-2 items-end">
              <div className="space-y-1">
                <Label>✍️ ลงคำ</Label>
                <select
                  className="flex h-10 w-full rounded-lg border border-[#26334d] bg-[#0b1120] px-3 py-2 text-sm text-slate-100"
                  value={typesetStatus}
                  onChange={(e) => setTypesetStatus(e.target.value)}
                >
                  <option value="รอเริ่ม">รอเริ่ม</option>
                  <option value="กำลังทำ">กำลังทำ</option>
                  <option value="เสร็จแล้ว">เสร็จแล้ว</option>
                </select>
              </div>
              <div className="sm:col-span-2 space-y-1">
                <Label className="text-xs text-slate-400 block sm:hidden">ผู้ลงคำ</Label>
                <SearchableSelect
                  options={teamOptions}
                  value={typesetterName}
                  onChange={setTypesetterName}
                />
              </div>
              <div className="space-y-1">
                <Label className="text-[11px] text-slate-400 block sm:hidden">เรทลงคำ</Label>
                <select
                  className="flex h-10 w-full rounded-lg border border-[#26334d] bg-[#0b1120] px-2 py-2 text-xs font-semibold text-slate-200 cursor-pointer"
                  value={typesetType}
                  onChange={(e) => setTypesetType(e.target.value as "จีน" | "เกาหลี")}
                >
                  <option value="จีน">🇨🇳 เรทจีน</option>
                  <option value="เกาหลี">🇰🇷 เรทเกาหลี</option>
                </select>
              </div>
            </div>

            {/* Publish */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 items-end">
              <div className="space-y-1">
                <Label>📤 เผยแพร่</Label>
                <select
                  className="flex h-10 w-full rounded-lg border border-[#26334d] bg-[#0b1120] px-3 py-2 text-sm text-slate-100"
                  value={publishStatus}
                  onChange={(e) => setPublishStatus(e.target.value)}
                >
                  <option value="รอเริ่ม">รอเริ่ม</option>
                  <option value="กำลังทำ">กำลังทำ</option>
                  <option value="เสร็จแล้ว">เสร็จแล้ว</option>
                </select>
              </div>
              <div className="sm:col-span-2">
                <SearchableSelect
                  options={teamOptions}
                  value={publisherName}
                  onChange={setPublisherName}
                />
              </div>
            </div>

            {/* Post */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 items-end">
              <div className="space-y-1">
                <Label>✉️ โพสต์</Label>
                <select
                  className="flex h-10 w-full rounded-lg border border-[#26334d] bg-[#0b1120] px-3 py-2 text-sm text-slate-100"
                  value={postStatus}
                  onChange={(e) => setPostStatus(e.target.value)}
                >
                  <option value="รอเริ่ม">รอเริ่ม</option>
                  <option value="กำลังทำ">กำลังทำ</option>
                  <option value="เสร็จแล้ว">เสร็จแล้ว</option>
                </select>
              </div>
              <div className="sm:col-span-2">
                <SearchableSelect
                  options={teamOptions}
                  value={posterName}
                  onChange={setPosterName}
                />
              </div>
            </div>
          </div>

          <hr className="border-[#26334d]" />

          <div className="space-y-1.5">
            <Label>🔗 ลิงก์งานหลัก (Work Link)</Label>
            <Textarea
              rows={3}
              placeholder="https://..."
              value={workLink}
              onChange={(e) => setWorkLink(e.target.value)}
            />
          </div>

          <div className="space-y-1.5">
            <Label>📌 หมายเหตุ</Label>
            <Textarea
              rows={2}
              placeholder="หมายเหตุเพิ่มเติม..."
              value={note}
              onChange={(e) => setNote(e.target.value)}
            />
          </div>

          <DialogFooter className="pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={onClose}
              disabled={submitting}
            >
              ยกเลิก
            </Button>
            <Button type="submit" disabled={submitting}>
              {submitting ? "กำลังบันทึก..." : "บันทึกการแก้ไข"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

// ==========================================
// 3. STEP QUICK UPDATE MODAL
// ==========================================
interface StepUpdateModalProps {
  open: boolean
  onClose: () => void
  queueItem: any | null
  step: string
  teamList: any[]
  mangaList?: any[]
  onOptimisticUpdate: (updatedItem: any) => void
  onSuccess: (serverQueue: any[]) => void
  onRollback: () => void
}

export function StepUpdateModal({
  open,
  onClose,
  queueItem,
  step,
  teamList,
  mangaList,
  onOptimisticUpdate,
  onSuccess,
  onRollback,
}: StepUpdateModalProps) {
  const [status, setStatus] = React.useState("รอเริ่ม")
  const [assignee, setAssignee] = React.useState("")
  const [link, setLink] = React.useState("")
  const [note, setNote] = React.useState("")
  const [typesetType, setTypesetType] = React.useState<"จีน" | "เกาหลี">("จีน")
  const [isActionRunning, setIsActionRunning] = React.useState(false)

  const defaultTypesetter = React.useMemo(() => {
    const tillyMember = (teamList || []).find(
      (m) => String(m.name || "").trim().toLowerCase() === "tilly"
    )
    return tillyMember ? tillyMember.name : "Tilly"
  }, [teamList])

  const stepLabels: Record<string, string> = {
    upload: "🔼 1. อัปโหลด Raw",
    ocr: "🤖 2. ดึงคำออโต้ (GitHub Actions)",
    extract: "📝 3. QC ดึงคำ (kikkuk)",
    translate: "🌐 แปล (Translator)",
    psd: "🎨 Export PSD (GitHub Actions)",
    typeset: "✍️ ลงคำ (Typesetter)",
    publish: "📤 เผยแพร่ (Publisher)",
    post: "📮 โพสต์ (Post)",
  }

  const roleMapping: Record<string, string[]> = {
    upload: ["Raw Provider/Uploader", "Multi-role"],
    ocr: ["Multi-role", "Raw Provider/Uploader"],
    extract: ["Cleaner/Draft", "Multi-role"],
    translate: ["Translator", "Multi-role"],
    psd: ["Editor/Typesetter", "Multi-role"],
    typeset: ["Editor/Typesetter", "Multi-role"],
    publish: ["Raw Provider/Uploader", "Multi-role"],
    post: ["Poster", "Multi-role"],
  }

  const assigneeFieldMap: Record<string, string> = {
    upload: "uploadername",
    ocr: "ocrname",
    extract: "extractorname",
    translate: "translatorname",
    psd: "psdname",
    typeset: "typesettername",
    publish: "publishername",
    post: "postername",
  }

  React.useEffect(() => {
    if (open && queueItem && step) {
      const statusField = step.toLowerCase() + "status"
      const matchedManga = (mangaList || []).find((m) => m.mangaid != null && queueItem.mangaid != null && String(m.mangaid) === String(queueItem.mangaid))
      const nameField = assigneeFieldMap[step.toLowerCase()]
      setStatus(queueItem[statusField] || "รอเริ่ม")
      const currentAssignee = queueItem[nameField] || ""
      if (!currentAssignee && step.toLowerCase() === "translate") {
        const locked = String(matchedManga?.lockedtranslator || "").trim()
        const isPratchaya = String(queueItem.translatorname || locked || "").toLowerCase().includes("pratchaya")
        setAssignee(isPratchaya ? (locked || "Pratchaya") : (locked || "เร"))
      } else if (step.toLowerCase() === "typeset") {
        setAssignee(resolveTypesetterName(currentAssignee, String(matchedManga?.lockedtypesetter || "").trim() || defaultTypesetter))
      } else if (!currentAssignee && step.toLowerCase() === "publish") {
        setAssignee(String(matchedManga?.lockedpublisher || "").trim())
      } else if (!currentAssignee && step.toLowerCase() === "post") {
        setAssignee(String(matchedManga?.lockedposter || "").trim())
      } else if (!currentAssignee && step.toLowerCase() === "extract") {
        setAssignee("Kikkuk")
      } else {
        setAssignee(currentAssignee)
      }
      setLink("")
      setNote("")
      if (step.toLowerCase() === "typeset") {
        setTypesetType(
          queueItem.typesettype === "เกาหลี" || queueItem.typesetratetype === "เกาหลี"
            ? "เกาหลี"
            : "จีน"
        )
      } else {
        setTypesetType("จีน")
      }
    }
  }, [open, queueItem, step, mangaList, defaultTypesetter])

  const filteredTeamOptions = React.useMemo(() => {
    const allowed = roleMapping[step.toLowerCase()] || []
    const matching = (teamList || []).filter(
      (m) =>
        allowed.length === 0 ||
        allowed.includes(m.role) ||
        m.name === assignee
    )
    const listToUse = matching.length > 0 ? matching : teamList || []
    return [
      { value: "", label: "-- เลือกผู้รับผิดชอบ --" },
      ...listToUse.map((m) => ({
        value: m.name,
        label: `${m.name}${m.role ? ` (${m.role})` : ""}`,
      })),
    ]
  }, [teamList, step, assignee])

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!queueItem || !step) return

    const stepLower = step.toLowerCase()
    const statusField = stepLower + "status"
    const nameField = assigneeFieldMap[stepLower]
    const timeField = stepLower + "time"

    const optimistic = {
      ...queueItem,
      [statusField]: status,
      [nameField]: assignee,
      ...(status === "เสร็จแล้ว" ? { [timeField]: new Date().toISOString() } : {}),
      ...(stepLower === "typeset" ? { typesettype: typesetType } : {}),
      ...(stepLower === "publish" &&
      status === "เสร็จแล้ว" &&
      (!queueItem.poststatus || String(queueItem.poststatus).trim() === "")
        ? { poststatus: "รอเริ่ม" }
        : {}),
    }

    onOptimisticUpdate(optimistic)
    onClose()
    toast.loading("กำลังบันทึกสถานะ...", { id: "step-update" })

    try {
      const cleanAssignee = String(assignee || "").trim()
      const res = await callGasApi("UPDATE_QUEUE_STEP", {
        queueId: queueItem.queueid,
        step,
        status,
        assignee: cleanAssignee,
        worker: cleanAssignee || undefined,
        ...(nameField && cleanAssignee ? { [nameField]: cleanAssignee } : {}),
        link: stepLower === "ocr" ? "" : link.trim(),
        note: note.trim(),
        typesetType: stepLower === "typeset" ? typesetType : undefined,
      })
      toast.success("✅ บันทึกสำเร็จ", { id: "step-update" })
      if (res.queue) {
        onSuccess(res.queue)
      }
    } catch (err: any) {
      onRollback()
      toast.error(err.message || "การบันทึกล้มเหลว", { id: "step-update" })
    }
  }

  return (
    <Dialog open={open} onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="text-lg">
            อัปเดต: {stepLabels[step] || step}
          </DialogTitle>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4 mt-2">
          <div className="space-y-1.5">
            <Label>📊 สถานะ</Label>
            <select
              className="flex h-10 w-full rounded-lg border border-[#26334d] bg-[#0b1120] px-3 py-2 text-sm text-slate-100"
              value={status}
              onChange={(e) => setStatus(e.target.value)}
            >
              <option value="รอเริ่ม">⏸️ รอเริ่ม</option>
              {(step === "ocr" || step === "extract") && (
                <React.Fragment>
                  <option value="กำลังดึง">🔍 กำลังดึง</option>
                  <option value="รอแปล">🌐 รอแปล</option>
                </React.Fragment>
              )}
              <option value="กำลังทำ">⚙️ กำลังทำ</option>
              <option value="เสร็จแล้ว">✅ เสร็จแล้ว</option>
              {(step === "extract" || step === "ocr") && (
                <React.Fragment>
                  <option value="skip">⏭️ skip (ข้าม)</option>
                </React.Fragment>
              )}
            </select>
          </div>

          <div className="space-y-1.5">
            <Label>👤 ผู้รับผิดชอบ</Label>
            <SearchableSelect
              options={filteredTeamOptions}
              value={assignee}
              onChange={setAssignee}
              placeholder="-- เลือกผู้รับผิดชอบ --"
            />
          </div>

          {step.toLowerCase() === "typeset" && (
            <div className="space-y-1.5">
              <Label>🎨 ประเภทงานลงคำ (เรทค่าแรง)</Label>
              <select
                className="flex h-10 w-full rounded-lg border border-[#26334d] bg-[#0b1120] px-3 py-2 text-sm text-slate-100 cursor-pointer"
                value={typesetType}
                onChange={(e) => setTypesetType(e.target.value as "จีน" | "เกาหลี")}
              >
                <option value="จีน">🇨🇳 เรทจีน (มาตรฐาน)</option>
                <option value="เกาหลี">🇰🇷 เรทเกาหลี</option>
              </select>
            </div>
          )}

          {step.toLowerCase() !== "ocr" && (
            <div className="space-y-1.5">
              <Label>🔗 ลิงก์งาน (ถ้ามี)</Label>
              <Input
                type="url"
                placeholder="https://..."
                value={link}
                onChange={(e) => setLink(e.target.value)}
              />
              <p className="text-xs text-slate-400">
                ลิงก์จะแสดงในคอลัมน์ของขั้นตอนนี้โดยอัตโนมัติ
              </p>
            </div>
          )}

          {step.toLowerCase() === "ocr" && (
            <div className="rounded-lg border border-cyan-500/30 bg-cyan-950/20 p-3 flex items-center justify-between gap-3">
              <div className="text-xs text-cyan-200">
                <div className="font-semibold flex items-center gap-1.5">
                  <Bot className="h-4 w-4 text-cyan-400" /> รัน OCR ด้วย GitHub Actions
                </div>
                <div className="text-slate-400 mt-0.5">
                  ส่งคำสั่งรันโมเดล OCR และสร้างไฟล์ .mtp กลับมาที่ Google Drive
                </div>
              </div>
              <Button
                type="button"
                size="sm"
                disabled={isActionRunning}
                onClick={async () => {
                  if (!queueItem) return
                  setIsActionRunning(true)
                  const toastId = toast.loading(`กำลังส่งตอนที่ ${queueItem.chapter} ไปรัน OCR...`)
                  try {
                    const matchedManga = (mangaList || []).find(
                      (m) => String(m.mangaid) === String(queueItem.mangaid)
                    )
                    const mTitle = matchedManga?.manganame || queueItem.manganame || ""
                    const res: any = await callGasApi("TRIGGER_MANGA_OCR", {
                      queueId: queueItem.queueid,
                      mangaName: mTitle,
                      chapterNum: queueItem.chapter,
                      workLink: queueItem.worklink,
                      mangaId: queueItem.mangaid,
                      docUrl: matchedManga?.translationdocurl || "",
                    })
                    if (res?.success) {
                      toast.success(`ส่งตอนที่ ${queueItem.chapter} เข้า GitHub Actions OCR สำเร็จ!`, { id: toastId })
                      setStatus("กำลังทำ")
                      onOptimisticUpdate({ ...queueItem, ocrstatus: "กำลังทำ" })
                    } else {
                      toast.error(res?.error || "ส่งคำสั่งไม่สำเร็จ", { id: toastId })
                    }
                  } catch (e: any) {
                    toast.error(e.message || "เกิดข้อผิดพลาดในการสั่งรัน OCR", { id: toastId })
                  } finally {
                    setIsActionRunning(false)
                  }
                }}
                className="bg-cyan-600 hover:bg-cyan-500 text-white shrink-0 font-medium text-xs cursor-pointer shadow-sm"
              >
                {isActionRunning ? (
                  <RefreshCw className="h-3 w-3 animate-spin mr-1" />
                ) : (
                  <Play className="h-3 w-3 fill-current mr-1" />
                )}
                สั่งรัน OCR
              </Button>
            </div>
          )}

          {step.toLowerCase() === "psd" && (
            <div className="rounded-lg border border-purple-500/30 bg-purple-950/20 p-3 flex items-center justify-between gap-3">
              <div className="text-xs text-purple-200">
                <div className="font-semibold flex items-center gap-1.5">
                  <Sparkles className="h-4 w-4 text-purple-400" /> รัน Export PSD ด้วย GitHub Actions
                </div>
                <div className="text-slate-400 mt-0.5">
                  ลบคำด้วย LaMa AI + วางฟอนต์ TF LANNA Bold + อัปโหลด PSD เข้า Drive
                </div>
              </div>
              <Button
                type="button"
                size="sm"
                disabled={isActionRunning}
                onClick={async () => {
                  if (!queueItem) return
                  setIsActionRunning(true)
                  const toastId = toast.loading(`กำลังส่งตอนที่ ${queueItem.chapter} ไปรัน Export PSD...`)
                  try {
                    const matchedManga = (mangaList || []).find(
                      (m) => String(m.mangaid) === String(queueItem.mangaid)
                    )
                    const mTitle = matchedManga?.manganame || queueItem.manganame || ""
                    const res: any = await callGasApi("TRIGGER_EXPORT_PSD", {
                      queueId: queueItem.queueid,
                      mangaName: mTitle,
                      chapterNum: queueItem.chapter,
                      workLink: queueItem.worklink,
                      mangaId: queueItem.mangaid,
                      docUrl: matchedManga?.translationdocurl || "",
                      font: "TF LANNA Bold",
                      full_run: "true",
                    })
                    if (res?.success) {
                      toast.success(`ส่งตอนที่ ${queueItem.chapter} เข้า Export PSD สำเร็จ!`, { id: toastId })
                      setStatus("กำลังทำ")
                      onOptimisticUpdate({ ...queueItem, psdstatus: "กำลังทำ" })
                    } else {
                      toast.error(res?.error || "ส่งคำสั่งไม่สำเร็จ", { id: toastId })
                    }
                  } catch (e: any) {
                    toast.error(e.message || "เกิดข้อผิดพลาดในการสั่งรัน Export PSD", { id: toastId })
                  } finally {
                    setIsActionRunning(false)
                  }
                }}
                className="bg-purple-600 hover:bg-purple-500 text-white shrink-0 font-medium text-xs cursor-pointer shadow-sm"
              >
                {isActionRunning ? (
                  <RefreshCw className="h-3 w-3 animate-spin mr-1" />
                ) : (
                  <Play className="h-3 w-3 fill-current mr-1" />
                )}
                สั่งรัน PSD
              </Button>
            </div>
          )}

          <div className="space-y-1.5">
            <Label>📝 หมายเหตุ (ถ้ามี)</Label>
            <Textarea
              rows={2}
              placeholder="หมายเหตุเพิ่มเติม..."
              value={note}
              onChange={(e) => setNote(e.target.value)}
            />
          </div>

          <DialogFooter className="pt-2">
            <Button type="button" variant="outline" onClick={onClose}>
              ยกเลิก
            </Button>
            <Button type="submit">บันทึก</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
