import { clsx, type ClassValue } from "clsx"
import { twMerge } from "tailwind-merge"

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

export const THAI_MONTHS = [
  "มกราคม", "กุมภาพันธ์", "มีนาคม", "เมษายน", "พฤษภาคม", "มิถุนายน",
  "กรกฎาคม", "สิงหาคม", "กันยายน", "ตุลาคม", "พฤศจิกายน", "ธันวาคม"
]

export const THAI_SHORT_MONTHS = [
  "ม.ค.", "ก.พ.", "มี.ค.", "เม.ย.", "พ.ค.", "มิ.ย.",
  "ก.ค.", "ส.ค.", "ก.ย.", "ต.ค.", "พ.ย.", "ธ.ค."
]

export const RELEASE_DAYS = [
  { label: "จันทร์", value: "วันจันทร์" },
  { label: "อังคาร", value: "วันอังคาร" },
  { label: "พุธ", value: "วันพุธ" },
  { label: "พฤหัสฯ", value: "วันพฤหัสบดี" },
  { label: "ศุกร์", value: "วันศุกร์" },
  { label: "เสาร์", value: "วันเสาร์" },
  { label: "อาทิตย์", value: "วันอาทิตย์" },
]

export function getThaiDayName(date: Date): string {
  const days = ['วันอาทิตย์', 'วันจันทร์', 'วันอังคาร', 'วันพุธ', 'วันพฤหัสบดี', 'วันศุกร์', 'วันเสาร์']
  return days[date.getDay()]
}

export const TARGET_PLATFORMS = [
  {
    id: "readrealm",
    label: "ReadRealm",
    color: "indigo",
    badgeClass: "bg-indigo-500/20 text-indigo-300 border-indigo-500/40",
    activeCardClass: "border-indigo-500/60 bg-indigo-500/15 ring-1 ring-indigo-500/40",
    dotClass: "bg-indigo-400",
  },
  {
    id: "chaply",
    label: "Chaply",
    color: "sky",
    badgeClass: "bg-sky-500/20 text-sky-300 border-sky-500/40",
    activeCardClass: "border-sky-500/60 bg-sky-500/15 ring-1 ring-sky-500/40",
    dotClass: "bg-sky-400",
  },
  {
    id: "kairew",
    label: "Kairew",
    color: "amber",
    badgeClass: "bg-amber-500/20 text-amber-300 border-amber-500/40",
    activeCardClass: "border-amber-500/60 bg-amber-500/15 ring-1 ring-amber-500/40",
    dotClass: "bg-amber-400",
  },
] as const

export type TargetPlatformId = (typeof TARGET_PLATFORMS)[number]["id"]

export function parsePlatforms(val: any): string[] {
  if (!val) return []
  if (Array.isArray(val)) {
    return val.map((p) => String(p).trim().toLowerCase()).filter(Boolean)
  }
  if (typeof val === "string") {
    const trimmed = val.trim()
    if (!trimmed || trimmed === "None" || trimmed === "-") return []
    if (trimmed.startsWith("[") && trimmed.endsWith("]")) {
      try {
        const parsed = JSON.parse(trimmed)
        if (Array.isArray(parsed)) {
          return parsed.map((p: any) => String(p).trim().toLowerCase()).filter(Boolean)
        }
      } catch (e) {
        // fall through
      }
    }
    return trimmed
      .split(/[,+]/)
      .map((p) => p.trim().toLowerCase())
      .filter(Boolean)
  }
  return []
}

export function isUrgentManga(manga: any): boolean {
  if (!manga) return false
  const v = manga.isurgent
  return v === true || String(v).toLowerCase() === 'true'
}

export function isMangaDropped(manga: any): boolean {
  if (!manga) return false
  const s = String(manga.status ?? manga.Status ?? '').trim().toLowerCase()
  return s === 'drop' || s === 'dropped' || s === 'เลิกทำแล้ว'
}

export function isTranslatePayoutExcluded(manga: any): boolean {
  if (!manga) return false
  const v =
    manga.excludetranslatepayout !== undefined
      ? manga.excludetranslatepayout
      : manga.ExcludeTranslatePayout !== undefined
      ? manga.ExcludeTranslatePayout
      : manga.excludeTranslatePayout !== undefined
      ? manga.excludeTranslatePayout
      : manga.exclude_translate_payout
  if (v === true || v === 1) return true
  const s = String(v ?? '').trim().toLowerCase()
  return s === 'true' || s === '1' || s === 'yes'
}

export function isAutoTranslateInProgress(manga: any): boolean {
  if (!manga) return false
  const v =
    manga.autotranslateinprogress !== undefined
      ? manga.autotranslateinprogress
      : manga.AutoTranslateInProgress !== undefined
      ? manga.AutoTranslateInProgress
      : manga.autoTranslateInProgress !== undefined
      ? manga.autoTranslateInProgress
      : manga.auto_translate_in_progress
  if (v === true || v === 1) return true
  const s = String(v ?? '').trim().toLowerCase()
  return s === 'true' || s === '1' || s === 'yes'
}

export function resolveInitialTranslateStatus(manga: any, explicitStatus?: string): string {
  const trimmed = String(explicitStatus ?? '').trim()
  if (trimmed && trimmed !== 'รอเริ่ม') return trimmed
  return isAutoTranslateInProgress(manga) ? 'กำลังทำ' : 'รอเริ่ม'
}

export const TYPESET_DIFFICULTIES = [
  {
    id: "easy",
    label: "ลงคำง่าย",
    shortLabel: "ลงคำง่าย",
    badgeClass: "bg-emerald-500/20 text-emerald-300 border-emerald-500/40",
    activeCardClass: "border-emerald-500/70 bg-emerald-500/15 ring-1 ring-emerald-500/40 text-emerald-200",
    dotClass: "bg-emerald-400",
  },
  {
    id: "hard",
    label: "ลงคำยาก",
    shortLabel: "ลงคำยาก",
    badgeClass: "bg-rose-500/20 text-rose-300 border-rose-500/40",
    activeCardClass: "border-rose-500/70 bg-rose-500/15 ring-1 ring-rose-500/40 text-rose-200",
    dotClass: "bg-rose-400",
  },
] as const

export type TypesetDifficultyId = "easy" | "hard" | ""

const STORAGE_TYPESET_DIFF_KEY = "mangahub_typeset_difficulty_map"

export function normalizeTypesetDifficulty(val: any): TypesetDifficultyId {
  if (val === undefined || val === null) return ""
  const s = String(val).trim().toLowerCase()
  if (s === "easy" || s === "ลงคำง่าย" || s === "ง่าย") return "easy"
  if (s === "hard" || s === "ลงคำยาก" || s === "ยาก") return "hard"
  return ""
}

function getLocalTypesetDifficultyMap(): Record<string, TypesetDifficultyId> {
  try {
    if (typeof window === "undefined" || !window.localStorage) return {}
    const raw = window.localStorage.getItem(STORAGE_TYPESET_DIFF_KEY)
    if (!raw) return {}
    return JSON.parse(raw) || {}
  } catch {
    return {}
  }
}

export function setLocalTypesetDifficulty(mangaId: string | number | undefined | null, val: any) {
  try {
    if (mangaId === undefined || mangaId === null) return
    if (typeof window === "undefined" || !window.localStorage) return
    const key = String(mangaId).trim()
    if (!key) return
    const map = getLocalTypesetDifficultyMap()
    const normalized = normalizeTypesetDifficulty(val)
    map[key] = normalized
    window.localStorage.setItem(STORAGE_TYPESET_DIFF_KEY, JSON.stringify(map))
  } catch {
    // ignore storage errors
  }
}

export function getMangaTypesetDifficulty(manga: any): TypesetDifficultyId {
  if (!manga) return ""
  const raw =
    manga.typesetdifficulty !== undefined
      ? manga.typesetdifficulty
      : manga.TypesetDifficulty !== undefined
      ? manga.TypesetDifficulty
      : manga.typesetDifficulty !== undefined
      ? manga.typesetDifficulty
      : manga.typeset_difficulty

  if (raw !== undefined && raw !== null && String(raw).trim() !== "") {
    return normalizeTypesetDifficulty(raw)
  }

  // Fallback to localStorage override if GAS sheet hasn't returned the column yet
  const mid = manga.mangaid != null ? String(manga.mangaid).trim() : ""
  if (mid) {
    const map = getLocalTypesetDifficultyMap()
    if (mid in map) {
      return normalizeTypesetDifficulty(map[mid])
    }
  }
  return ""
}

export function getTypesetDifficultyMeta(mangaOrVal: any) {
  const diff: TypesetDifficultyId =
    typeof mangaOrVal === "object" && mangaOrVal !== null
      ? getMangaTypesetDifficulty(mangaOrVal)
      : normalizeTypesetDifficulty(mangaOrVal)
  if (!diff) return null
  return TYPESET_DIFFICULTIES.find((d) => d.id === diff) || null
}

export const TRANSLATION_MODES = [
  {
    id: "",
    label: "อัตโนมัติ",
    shortLabel: "อัตโนมัติ",
    badgeClass: "bg-slate-500/20 text-slate-300 border-slate-500/40",
    activeCardClass: "border-slate-400/70 bg-slate-500/15 ring-1 ring-slate-400/40 text-slate-100",
    dotClass: "bg-slate-400",
  },
  {
    id: "modern",
    label: "ปัจจุบัน",
    shortLabel: "ปัจจุบัน",
    badgeClass: "bg-sky-500/20 text-sky-300 border-sky-500/40",
    activeCardClass: "border-sky-500/70 bg-sky-500/15 ring-1 ring-sky-500/40 text-sky-200",
    dotClass: "bg-sky-400",
  },
  {
    id: "wuxia",
    label: "ย้อนยุค",
    shortLabel: "ย้อนยุค",
    badgeClass: "bg-amber-500/20 text-amber-300 border-amber-500/40",
    activeCardClass: "border-amber-500/70 bg-amber-500/15 ring-1 ring-amber-500/40 text-amber-200",
    dotClass: "bg-amber-400",
  },
] as const

export type TranslationModeId = "modern" | "wuxia" | ""

const STORAGE_TRANSLATION_MODE_KEY = "mangahub_translation_mode_map"

export function normalizeTranslationMode(val: any): TranslationModeId {
  if (val === undefined || val === null) return ""
  const s = String(val).trim().toLowerCase()
  if (s === "modern" || s === "ปัจจุบัน" || s === "สมัยใหม่" || s === "contemporary") return "modern"
  if (
    s === "wuxia" ||
    s === "ย้อนยุค" ||
    s === "จีนโบราณ" ||
    s === "กำลังภายใน" ||
    s === "historical" ||
    s === "murim" ||
    s === "xianxia"
  ) {
    return "wuxia"
  }
  return ""
}

function getLocalTranslationModeMap(): Record<string, TranslationModeId> {
  try {
    if (typeof window === "undefined" || !window.localStorage) return {}
    const raw = window.localStorage.getItem(STORAGE_TRANSLATION_MODE_KEY)
    if (!raw) return {}
    return JSON.parse(raw) || {}
  } catch {
    return {}
  }
}

export function setLocalTranslationMode(mangaId: string | number | undefined | null, val: any) {
  try {
    if (mangaId === undefined || mangaId === null) return
    if (typeof window === "undefined" || !window.localStorage) return
    const key = String(mangaId).trim()
    if (!key) return
    const map = getLocalTranslationModeMap()
    const normalized = normalizeTranslationMode(val)
    map[key] = normalized
    window.localStorage.setItem(STORAGE_TRANSLATION_MODE_KEY, JSON.stringify(map))
  } catch {
  }
}

export function getMangaTranslationMode(manga: any): TranslationModeId {
  if (!manga) return ""
  const raw =
    manga.translationmode !== undefined
      ? manga.translationmode
      : manga.TranslationMode !== undefined
      ? manga.TranslationMode
      : manga.translationMode !== undefined
      ? manga.translationMode
      : manga.translation_mode

  if (raw !== undefined && raw !== null) {
    return normalizeTranslationMode(raw)
  }

  const mid = manga.mangaid != null ? String(manga.mangaid).trim() : ""
  if (mid) {
    const map = getLocalTranslationModeMap()
    if (mid in map) {
      return normalizeTranslationMode(map[mid])
    }
  }
  return ""
}

export function getTranslationModeMeta(mangaOrVal: any) {
  const mode: TranslationModeId =
    typeof mangaOrVal === "object" && mangaOrVal !== null
      ? getMangaTranslationMode(mangaOrVal)
      : normalizeTranslationMode(mangaOrVal)
  return TRANSLATION_MODES.find((m) => m.id === mode) || TRANSLATION_MODES[0]
}

/**
 * Global Fallback Dictionary for unlisted/historical Manga IDs
 * Ensures that whenever a manga ID is not in live MangaList, the system can still resolve its true name.
 */
export const KNOWN_MANGA_ID_MAP: Record<string, string> = {
  "18": "ก๊อบลินกระจอกอย่างข้าจะไปสู่เทพก๊อบลินให้ดู!",
  "20": "ยอดหมอเหนือภพ",
  "31": "สีชาด",
  "33": "เกมเปลี่ยนโลกของช่างเหล็กในตำนาน",
  "43": "ชาวนา",
  "48": "เลือดหยดเดียวชั่วนิรันดร์",
  "49": "วันต้องสาปแห่งพันธนาการโลก",
  "50": "บังเกอร์",
  "51": "จ้าวสายฟ้าเกิดใหม่ในฐานะสตรีมเมอร์",
  "55": "Mr. Warː The Ultimate Ex-Soldier",
  "57": "พลังยุทธ์ขั้นสูง",
  "58": "Return of the Devourer",
  "61": "คารวะจอมมารแห่งยุทธภพ",
  "62": "The Zero Stats warrior",
  "65": "จุติใหม่มหาโจร พลิกโลกออนไลน์ สยบใต้หล้า",
  "66": "超级魔法学院的SS级新生",
  "68": "Absolute Domination at Level 0 with My Analysis Skill",
  "70": "Demonificationː Origin of the Returner",
  "71": "我在火葬场噬魂成神",
  "74": "The Rebel of the Tyrant Noble House"
};

/**
 * Resolves manga name reliably from mangaList, known fallback map, or cleans up "Manga #n"
 */
export function resolveMangaName(mangaId: any, currentName?: string, mangaList?: any[]): string {
  const mIdStr = mangaId != null ? String(mangaId).trim() : "";

  // 1. Try finding in live mangaList
  if (Array.isArray(mangaList) && mIdStr) {
    const found = mangaList.find(m => m.mangaid != null && String(m.mangaid).trim() === mIdStr);
    if (found && found.manganame && String(found.manganame).trim()) {
      return String(found.manganame).trim();
    }
  }

  // 2. Try looking up in KNOWN_MANGA_ID_MAP
  if (mIdStr && KNOWN_MANGA_ID_MAP[mIdStr]) {
    return KNOWN_MANGA_ID_MAP[mIdStr];
  }

  // 3. If currentName is given and NOT a fallback placeholder (not "Unknown", not "Manga #...")
  if (currentName && typeof currentName === 'string') {
    const trimmed = currentName.trim();
    const hashMatch = trimmed.match(/^manga\s*#\s*(\d+)$/i);
    if (hashMatch) {
      const extractedId = hashMatch[1];
      if (KNOWN_MANGA_ID_MAP[extractedId]) {
        return KNOWN_MANGA_ID_MAP[extractedId];
      }
      if (Array.isArray(mangaList)) {
        const found = mangaList.find(m => m.mangaid != null && String(m.mangaid).trim() === extractedId);
        if (found && found.manganame && String(found.manganame).trim()) {
          return String(found.manganame).trim();
        }
      }
    } else if (trimmed !== 'Unknown' && trimmed !== 'มังงะไม่ทราบชื่อ' && trimmed !== '') {
      return trimmed;
    }
  }

  // 4. Fallback if currentName has meaningful value
  if (currentName && currentName !== 'Unknown' && !/^manga\s*#/i.test(currentName)) {
    return currentName;
  }

  // 5. Friendly fallback label
  return mIdStr ? `เรื่องรหัส #${mIdStr}` : "มังงะไม่ทราบชื่อ";
}


export function parseQueueDate(dateStr: any): Date | null {
  if (!dateStr) return null
  if (dateStr instanceof Date) return isNaN(dateStr.getTime()) ? null : dateStr
  if (typeof dateStr === 'string' && dateStr.includes('/')) {
    const parts = dateStr.trim().split(' ')[0].split('/')
    if (parts.length === 3) {
      let yr = +parts[2]
      if (yr > 2400) yr -= 543
      const d = new Date(yr, +parts[1] - 1, +parts[0])
      return isNaN(d.getTime()) ? null : d
    }
  }
  const d = new Date(dateStr)
  return isNaN(d.getTime()) ? null : d
}

/**
 * Returns the true creation/start date of a queue item.
 * Uses QueueID millisecond timestamp if available, fallback to CreatedAt.
 */
export function getQueueItemDate(q: any): Date | null {
  if (!q) return null
  const idNum = typeof q.queueid === 'number' ? q.queueid : parseInt(q.queueid, 10)
  if (!isNaN(idNum) && idNum > 1000000000000 && idNum < 2500000000000) {
    return new Date(idNum)
  }
  return parseQueueDate(q.createdat)
}

export function getChapterCount(chapterStr: any, treatSingleAsCount = false): number {
  if (!chapterStr) return 0
  const s = chapterStr.toString().trim()
  if (s.includes('-')) {
    const parts = s.split('-').map((p: string) => parseFloat(p.trim()))
    if (parts.length >= 2 && !isNaN(parts[0]) && !isNaN(parts[1])) {
      const count = Math.abs(parts[1] - parts[0]) + 1
      return Math.max(0, count)
    }
  }
  const val = parseFloat(s)
  if (isNaN(val)) return 0
  return treatSingleAsCount ? val : 1
}

export function isStepDone(s: any): boolean {
  const str = (s || '').toString().trim()
  return str === 'เสร็จแล้ว' || str === 'Skipped' || str === 'ข้าม' || str.toLowerCase() === 'done' || str.toLowerCase() === 'skip'
}

export const QUEUE_STEPS = [
  "upload",
  "ocr",
  "extract",
  "translate",
  "typeset",
  "publish",
  "post",
] as const

export type QueueStepKey = (typeof QUEUE_STEPS)[number]

export function isQueueStepDone(q: any, step: string, manga?: any): boolean {
  if (!q) return false

  const rawStatus = q[step + "status"]
  const strStatus = String(rawStatus || "").trim()
  const isActivelyPending =
    strStatus === "กำลังทำ" ||
    strStatus === "กำลังดึง" ||
    strStatus === "รอแปล" ||
    strStatus === "รอเริ่ม" ||
    strStatus.toLowerCase() === "in progress" ||
    strStatus.toLowerCase() === "pending"

  const isPratchaya = String(
    q.translatorname || (manga && manga.lockedtranslator) || q.lockedtranslator || ""
  ).toLowerCase().includes("pratchaya")

  const extStr = String(q.extractorname || "").toLowerCase()
  const isKikExtractDone = (extStr.includes("kikuk") || extStr.includes("kik")) && String(q.extractstatus || "").trim() === "เสร็จแล้ว"

  const isTypesetOrDownstreamDone =
    isStepDone(q.typesetstatus) ||
    isStepDone(q.publishstatus) ||
    isStepDone(q.poststatus)

  switch (step) {
    case "upload":
      if (isTypesetOrDownstreamDone) return true
      return isStepDone(q.uploadstatus)
    case "ocr":
      if (isTypesetOrDownstreamDone) return true
      // If Kikkuk already extracted, OCR is considered skipped/done
      if (isKikExtractDone) return true
      // If Pratchaya, OCR is skipped unless actively running
      if (isPratchaya && strStatus !== "กำลังทำ") return true
      return isStepDone(q.ocrstatus)
    case "extract":
      if (isTypesetOrDownstreamDone) return true
      // If extract status is actively "รอเริ่ม" or "กำลังทำ", it is strictly NOT done (even if translator is Pratchaya)
      if (isActivelyPending) return false
      // If Pratchaya and not actively pending, extract is skipped/done
      if (isPratchaya) return true
      return isStepDone(q.extractstatus)
    case "translate":
      if (isTypesetOrDownstreamDone) return true
      return isStepDone(q.translatestatus)
    case "psd":
      if (isPratchaya && strStatus !== "กำลังทำ") return true
      if (isTypesetOrDownstreamDone) {
        return true
      }
      return isStepDone(q.psdstatus)
    case "typeset":
      return isStepDone(q.typesetstatus)
    case "publish":
      return isStepDone(q.publishstatus)
    case "post":
      return isStepDone(q.poststatus)
    default:
      return isStepDone(q[step + "status"])
  }
}

export function matchesStepFilter(q: any, stepFilter: string, manga?: any): boolean {
  if (stepFilter === "all") return true

  if (stepFilter === "publish_post") {
    const prevStepsDone =
      isQueueStepDone(q, "upload", manga) &&
      isQueueStepDone(q, "ocr", manga) &&
      isQueueStepDone(q, "extract", manga) &&
      isQueueStepDone(q, "translate", manga) &&
      isQueueStepDone(q, "typeset", manga)

    return prevStepsDone && !isQueueStepDone(q, "post", manga)
  }

  if (stepFilter === "psd") {
    const strPsd = String(q.psdstatus || "").trim()
    if (strPsd === "กำลังทำ") return true

    const prevStepsDone =
      isQueueStepDone(q, "upload", manga) &&
      isQueueStepDone(q, "ocr", manga) &&
      isQueueStepDone(q, "extract", manga) &&
      isQueueStepDone(q, "translate", manga)

    const downstreamDone =
      isQueueStepDone(q, "typeset", manga) ||
      isQueueStepDone(q, "publish", manga) ||
      isQueueStepDone(q, "post", manga)

    return prevStepsDone && !downstreamDone && !isQueueStepDone(q, "psd", manga)
  }

  if (stepFilter === "psd_done") {
    const strPsd = String(q.psdstatus || "").trim()
    const downstreamDone =
      isQueueStepDone(q, "typeset", manga) ||
      isQueueStepDone(q, "publish", manga) ||
      isQueueStepDone(q, "post", manga)

    return strPsd === "เสร็จแล้ว" && !downstreamDone
  }

  if (stepFilter === "translate") {
    // แปล (แม้ QC ยังไม่เสร็จ): ขั้นตอนอัป Raw เสร็จแล้ว, ยังไม่เสร็จขั้นตอนแปล (และงานยังไม่จบ)
    const uploadDone = isQueueStepDone(q, "upload", manga)
    const translateDone = isQueueStepDone(q, "translate", manga)
    const downstreamDone =
      isQueueStepDone(q, "typeset", manga) ||
      isQueueStepDone(q, "publish", manga) ||
      isQueueStepDone(q, "post", manga)

    return uploadDone && !translateDone && !downstreamDone
  }

  const stepIdx = QUEUE_STEPS.indexOf(stepFilter as QueueStepKey)
  if (stepIdx === -1) {
    return !isStepDone(q[stepFilter + "status"])
  }

  // 1. Target step must NOT be finished yet
  if (isQueueStepDone(q, stepFilter, manga)) {
    return false
  }

  // 2. All previous steps must ALREADY be finished (done or skipped)
  for (let i = 0; i < stepIdx; i++) {
    const prevStep = QUEUE_STEPS[i]
    if (!isQueueStepDone(q, prevStep, manga)) {
      return false
    }
  }

  return true
}

export function getQueueCurrentStep(q: any, mangaList?: any[]): string {
  if (!q) return 'finished'
  if (isStepDone(q.poststatus)) return 'finished'

  const manga = mangaList ? mangaList.find((m: any) => String(m.mangaid) === String(q.mangaid)) : null

  for (const step of QUEUE_STEPS) {
    if (!isQueueStepDone(q, step, manga)) {
      return step
    }
  }
  return 'finished'
}

export function formatDuration(startTime: any, endTime: any): string {
  if (!startTime || !endTime) return ""
  const start = new Date(startTime)
  const end = new Date(endTime)
  const diffMs = end.getTime() - start.getTime()
  if (isNaN(diffMs) || diffMs <= 0) return ""

  const diffHrs = diffMs / (1000 * 60 * 60)
  if (diffHrs < 1) {
    const mins = Math.round(diffMs / (1000 * 60))
    return `${mins} นาที`
  }
  if (diffHrs < 24) {
    return `${diffHrs.toFixed(1)} ชม.`
  }
  const days = Math.floor(diffHrs / 24)
  const remainingHrs = Math.round(diffHrs % 24)
  return `${days} วัน ${remainingHrs} ชม.`
}

export function timeSince(dateInput: any): string {
  if (!dateInput) return "-"
  const date = new Date(dateInput)
  if (isNaN(date.getTime())) return "-"
  const seconds = Math.floor((new Date().getTime() - date.getTime()) / 1000)
  let interval = Math.floor(seconds / 31536000)
  if (interval > 1) return interval + " ปีที่แล้ว"
  interval = Math.floor(seconds / 2592000)
  if (interval > 1) return interval + " เดือนที่แล้ว"
  interval = Math.floor(seconds / 86400)
  if (interval > 1) return interval + " วันที่แล้ว"
  if (interval === 1) return "เมื่อวานนี้"
  interval = Math.floor(seconds / 3600)
  if (interval > 1) return interval + " ชั่วโมงที่แล้ว"
  interval = Math.floor(seconds / 60)
  if (interval > 1) return interval + " นาทีที่แล้ว"
  return "เมื่อครู่"
}

export function extractStepLinks(worklink: string | undefined, stepLabel: string): string[] {
  if (!worklink) return []
  const lines = String(worklink).split('\n').filter(l => l.trim())
  const matched: string[] = []

  lines.forEach(linkStr => {
    const match = linkStr.match(/^\[(.*?)\]\s*(.*)$/)
    if (match) {
      const label = match[1].trim()
      const url = match[2].trim()
      if (label === stepLabel && url) {
        matched.push(url)
      }
    } else if (stepLabel === 'อัป Raw') {
      matched.push(linkStr.trim())
    }
  })

  return matched
}

/**
 * Safely parse a chapter number or count from any input:
 * - handles numbers, strings, Thai/Chinese/English text (e.g. "ตอนที่ 120", "Chapter 73", "共366篇正文", "第277话")
 * - guarantees NEVER returning NaN (returns 0 on failure or invalid input)
 */
export function parseChapterNumber(val: any): number {
  if (val == null) return 0
  if (typeof val === "number") {
    return isNaN(val) || !isFinite(val) ? 0 : val
  }
  const str = String(val).trim()
  if (!str || str.toLowerCase() === "nan" || str === "-" || str === "null" || str === "undefined") {
    return 0
  }
  // Direct parseFloat first
  const direct = parseFloat(str)
  if (!isNaN(direct) && isFinite(direct)) {
    return direct
  }
  // Regex extraction for strings like "ตอนที่ 120", "Chapter 73", "共366篇正文", "第277话"
  const match = str.match(/(\d+(?:\.\d+)?)/)
  if (match) {
    const num = parseFloat(match[1])
    return isNaN(num) || !isFinite(num) ? 0 : num
  }
  return 0
}

/**
 * Format chapter number or count for clean UI display
 * - If value is invalid, NaN, "NaN", null, undefined or <= 0 -> returns fallback (default "-")
 */
export function formatChapterDisplay(val: any, fallback: string = "-"): string {
  if (val == null) return fallback
  const str = String(val).trim()
  if (!str || str.toLowerCase() === "nan" || str === "-" || str === "null" || str === "undefined") {
    return fallback
  }
  if (str === "0") return "0"
  const num = parseChapterNumber(val)
  if (num > 0) {
    return Number.isInteger(num) ? String(num) : String(Math.round(num * 100) / 100)
  }
  if (!str.toLowerCase().includes("nan")) {
    return str
  }
  return fallback
}

/**
 * Sanitize status string to guarantee it NEVER displays "(+NaN ตอน)" or "NaN"
 */
export function sanitizeTrackerStatus(status?: string, safeDiff: number = 0): string {
  if (!status) return "เป็นปัจจุบัน"
  const s = String(status).trim()
  if (!s || s.toLowerCase() === "nan") return "เป็นปัจจุบัน"
  if (s.includes("NaN") || s.includes("nan")) {
    return safeDiff > 0 ? `มีตอนใหม่ (+${safeDiff} ตอน)` : "มีตอนใหม่"
  }
  return s
}

/**
 * Safely parse any date input (ISO string, standard date string, slash date, timestamp)
 * Handles "YYYY-MM-DD HH:mm:ss", ISO with Z, Buddhist era, etc.
 */
export function parseDateSafe(dateInput: any): Date | null {
  if (!dateInput) return null
  if (dateInput instanceof Date) return isNaN(dateInput.getTime()) ? null : dateInput
  if (typeof dateInput === "number") {
    const d = new Date(dateInput)
    return isNaN(d.getTime()) ? null : d
  }
  if (typeof dateInput === "string") {
    const s = dateInput.trim()
    if (!s) return null

    // Check for DD/MM/YYYY or DD/MM/BBBB (Buddhist era)
    if (s.includes("/")) {
      const parts = s.split(" ")[0].split("/")
      if (parts.length === 3) {
        let yr = +parts[2]
        if (yr > 2400) yr -= 543
        const d = new Date(yr, +parts[1] - 1, +parts[0])
        if (!isNaN(d.getTime())) return d
      }
    }

    // Check "YYYY-MM-DD HH:mm:ss" without timezone (replace space with T for cross-browser safety)
    const spaceMatch = s.match(/^(\d{4}-\d{2}-\d{2}) (\d{2}:\d{2}:\d{2})/)
    if (spaceMatch) {
      const d = new Date(`${spaceMatch[1]}T${spaceMatch[2]}`)
      if (!isNaN(d.getTime())) return d
    }

    // Standard new Date parse
    const d = new Date(s)
    if (!isNaN(d.getTime())) return d

    // Regex fallback for YYYY-MM-DD
    const isoDateMatch = s.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/)
    if (isoDateMatch) {
      const d2 = new Date(Number(isoDateMatch[1]), Number(isoDateMatch[2]) - 1, Number(isoDateMatch[3]))
      if (!isNaN(d2.getTime())) return d2
    }
  }
  return null
}

/**
 * Calculates inactivity recency label, days count, and badge styling.
 * Prevents stale dates (e.g. months ago) from ever being labeled as "วันนี้".
 * Accurately compares Year, Month, Day against the current date.
 */
export function getInactivityRecency(
  lastUpdatedStr?: string | null,
  fallbackDays?: number | null
): {
  days: number | null
  label: string
  badgeClass: string
} {
  const d = parseDateSafe(lastUpdatedStr)
  const now = new Date()

  let daysDiff: number | null = null

  if (d) {
    // Midnight comparison for calendar days
    const dYear = d.getFullYear()
    const dMonth = d.getMonth()
    const dDate = d.getDate()

    const nYear = now.getFullYear()
    const nMonth = now.getMonth()
    const nDate = now.getDate()

    const isSameDay = dYear === nYear && dMonth === nMonth && dDate === nDate

    if (isSameDay) {
      daysDiff = 0
    } else {
      const startOfNow = new Date(nYear, nMonth, nDate).getTime()
      const startOfTarget = new Date(dYear, dMonth, dDate).getTime()
      const rawDays = Math.round((startOfNow - startOfTarget) / (1000 * 60 * 60 * 24))
      daysDiff = Math.max(0, rawDays)
    }
  } else if (fallbackDays != null && !isNaN(fallbackDays)) {
    daysDiff = Math.max(0, Math.floor(fallbackDays))
  }

  if (daysDiff === null) {
    return {
      days: null,
      label: "-",
      badgeClass: "bg-slate-500/10 text-slate-400 border-slate-500/30",
    }
  }

  let label = ""
  let badgeClass = ""

  if (daysDiff === 0) {
    label = "วันนี้"
    badgeClass = "bg-emerald-500/10 text-emerald-400 border-emerald-500/30 font-medium"
  } else if (daysDiff === 1) {
    label = "เมื่อวาน"
    badgeClass = "bg-emerald-500/10 text-emerald-400 border-emerald-500/30 font-medium"
  } else if (daysDiff <= 7) {
    label = `${daysDiff} วันก่อน`
    badgeClass = "bg-emerald-500/10 text-emerald-400 border-emerald-500/30 font-medium"
  } else if (daysDiff <= 30) {
    label = `${daysDiff} วันก่อน`
    badgeClass = "bg-cyan-500/10 text-cyan-400 border-cyan-500/30"
  } else if (daysDiff <= 90) {
    label = `${daysDiff} วันก่อน`
    badgeClass = "bg-amber-500/10 text-amber-400 border-amber-500/30 font-medium"
  } else if (daysDiff > 365) {
    label = `> 1 ปี (${daysDiff}d)`
    badgeClass = "bg-rose-500/10 text-rose-400 border-rose-500/30"
  } else {
    label = `${daysDiff} วันก่อน`
    badgeClass = "bg-rose-500/10 text-rose-400 border-rose-500/30"
  }

  return { days: daysDiff, label, badgeClass }
}

export function isDashOrEmpty(val?: string | null): boolean {
  if (val === undefined || val === null) return true;
  const s = String(val).trim();
  return !s || s === '-' || s === '–' || s === '—' || s === '−' || s === '‑' || s === '_';
}

export function resolveTypesetterName(rawName?: string | null, defaultName = "Tilly"): string {
  return isDashOrEmpty(rawName) ? defaultName : String(rawName).trim();
}

export type GlossaryStatusTone = "pending" | "running" | "done"

export interface GlossaryStatusDisplay {
  text: string
  tone: GlossaryStatusTone
}

export function formatGlossaryStatusDisplay(
  glossaryStatus?: string,
  glossaryTime?: string | Date | number,
  translateStatus?: string
): GlossaryStatusDisplay | null {
  const status = String(glossaryStatus ?? "").trim()
  if (!status) {
    const trStatus = String(translateStatus || "").trim()
    if (trStatus === "รอเริ่ม" || trStatus === "กำลังทำ") {
      return { text: "รออัปเดต Glossary", tone: "pending" }
    }
    return null
  }
  if (status === "รออัปเดต") {
    return { text: "รออัปเดต Glossary", tone: "pending" }
  }
  if (status === "กำลังอัปเดต") {
    return { text: "กำลังอัปเดต Glossary", tone: "running" }
  }
  if (status === "เสร็จแล้ว" || status.toLowerCase() === "done") {
    const parsed = parseDateSafe(glossaryTime)
    if (parsed) {
      const parts = new Intl.DateTimeFormat("en-GB", {
        timeZone: "Asia/Bangkok",
        day: "2-digit",
        month: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
        hour12: false,
      }).formatToParts(parsed)
      const get = (type: string) => parts.find((p) => p.type === type)?.value || ""
      const hour = get("hour") === "24" ? "00" : get("hour")
      return {
        text: `Glossary ${get("day")}/${get("month")} ${hour}:${get("minute")}`,
        tone: "done",
      }
    }
    return { text: "อัปเดต Glossary แล้ว", tone: "done" }
  }
  return null
}

export function resolveActorAssigneeFilter(
  actorName: string | null | undefined,
  teamList: Array<{ name?: string; status?: string }> | null | undefined
): string {
  const trimmed = String(actorName ?? "").trim()
  if (!trimmed) return "all"
  const target = trimmed.toLowerCase()
  const matched = (teamList || []).find(
    (m) =>
      m?.status === "Active" &&
      String(m?.name || "").trim().toLowerCase() === target
  )
  return matched ? String(matched.name) : "all"
}

export const ACTOR_ROLE_OPTIONS = [
  { value: "", label: "-- ไม่ระบุตำแหน่ง (แสดงทุกขั้นตอน) --", shortLabel: "", step: "all" },
  { value: "Raw Provider/Uploader", label: "Raw Provider/Uploader (1. อัป Raw)", shortLabel: "อัป Raw", step: "upload" },
  { value: "Cleaner/Draft", label: "Cleaner/Draft (3. QC ดึงคำ)", shortLabel: "QC ดึงคำ", step: "extract" },
  { value: "Translator", label: "Translator (แปล)", shortLabel: "แปล", step: "translate" },
  { value: "Editor/Typesetter", label: "Editor/Typesetter (ลงคำ)", shortLabel: "ลงคำ", step: "typeset" },
  { value: "Publisher", label: "Publisher (Publish)", shortLabel: "Publish", step: "publish" },
  { value: "Poster", label: "Poster (โพสต์)", shortLabel: "โพสต์", step: "post" },
  { value: "Multi-role", label: "Multi-role (ทำได้ทุกอย่าง — ทั้งหมด)", shortLabel: "Multi-role", step: "all" },
] as const

export function resolveActorRoleStepFilter(actorRole: string | null | undefined): string {
  const normalized = String(actorRole ?? "").trim().toLowerCase()
  switch (normalized) {
    case "translator":
    case "translate":
      return "translate"
    case "editor/typesetter":
    case "typesetter":
    case "editor":
    case "typeset":
      return "typeset"
    case "raw provider/uploader":
    case "uploader":
    case "raw provider":
    case "upload":
      return "upload"
    case "cleaner/draft":
    case "extractor/draft":
    case "cleaner":
    case "extractor":
    case "extract":
      return "extract"
    case "publisher":
    case "publish":
      return "publish"
    case "poster":
    case "post":
      return "post"
    case "multi-role":
    case "":
    default:
      return "all"
  }
}

export function getActorRoleShortLabel(actorRole: string | null | undefined): string {
  const normalized = String(actorRole ?? "").trim().toLowerCase()
  if (!normalized) return ""
  const exact = ACTOR_ROLE_OPTIONS.find((opt) => opt.value.toLowerCase() === normalized)
  if (exact) return exact.shortLabel
  const step = resolveActorRoleStepFilter(normalized)
  if (step === "all") return ""
  const byStep = ACTOR_ROLE_OPTIONS.find((opt) => opt.step === step)
  return byStep ? byStep.shortLabel : ""
}

const BANGKOK_YMD_FORMATTER = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Bangkok",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
})

export function normalizeDateOnlyBangkok(val?: string | Date | null): string | null {
  if (val === undefined || val === null) return null
  if (typeof val === "string") {
    const trimmed = val.trim()
    if (!trimmed) return null
    if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return trimmed
    const parsed = new Date(trimmed)
    if (isNaN(parsed.getTime())) return null
    return BANGKOK_YMD_FORMATTER.format(parsed)
  }
  if (val instanceof Date) {
    if (isNaN(val.getTime())) return null
    return BANGKOK_YMD_FORMATTER.format(val)
  }
  return null
}

export function addDaysToYmd(ymd: string, days: number): string | null {
  if (typeof ymd !== "string" || !Number.isFinite(days)) return null
  const match = ymd.trim().match(/^(\d{4})-(\d{2})-(\d{2})$/)
  if (!match) return null
  const year = Number(match[1])
  const month = Number(match[2])
  const day = Number(match[3])
  const base = new Date(Date.UTC(year, month - 1, day))
  if (
    isNaN(base.getTime()) ||
    base.getUTCFullYear() !== year ||
    base.getUTCMonth() !== month - 1 ||
    base.getUTCDate() !== day
  ) {
    return null
  }
  const next = new Date(Date.UTC(year, month - 1, day + days))
  if (isNaN(next.getTime())) return null
  return `${next.getUTCFullYear()}-${String(next.getUTCMonth() + 1).padStart(2, "0")}-${String(next.getUTCDate()).padStart(2, "0")}`
}

function formatYmdToThaiBE(ymd: string): string {
  const [year, month, day] = ymd.split("-").map(Number)
  return `${day}/${month}/${year + 543}`
}

export interface PayoutClaimPeriod {
  start: Date
  end: Date
  startYmd: string
  endYmd: string
  label: string
}

export function resolvePayoutClaimPeriod(claim: {
  startdate?: string
  enddate?: string
  daterange?: string
}): PayoutClaimPeriod | null {
  if (!claim) return null
  let startYmd = normalizeDateOnlyBangkok(claim.startdate)
  let endYmd = normalizeDateOnlyBangkok(claim.enddate)

  if ((!startYmd || !endYmd) && claim.daterange) {
    const matches = String(claim.daterange).match(/\d{4}-\d{2}-\d{2}/g)
    if (matches && matches.length >= 2) {
      if (!startYmd) startYmd = matches[0]
      if (!endYmd) endYmd = matches[1]
    }
  }

  if (!startYmd || !endYmd) return null

  const start = new Date(`${startYmd}T00:00:00+07:00`)
  const end = new Date(`${endYmd}T23:59:59.999+07:00`)
  if (isNaN(start.getTime()) || isNaN(end.getTime())) return null

  return {
    start,
    end,
    startYmd,
    endYmd,
    label: `${formatYmdToThaiBE(startYmd)} - ${formatYmdToThaiBE(endYmd)}`,
  }
}
