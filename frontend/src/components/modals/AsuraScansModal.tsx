import * as React from "react"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import { callGasApi } from "@/api/gasClient"
import { toast } from "sonner"
import {
  ASURASCANS_DEFAULT_URL,
  formatAsuraChapterLabel,
  getStitchImageList,
  normalizeAsuraScansUrl,
  resolveChapterNavUrl,
} from "@/lib/asurascans"
import {
  AlertTriangle,
  BookOpen,
  ChevronLeft,
  ChevronRight,
  Clock,
  Crown,
  ExternalLink,
  FolderOpen,
  Image as ImageIcon,
  Layers,
  Lock,
  RefreshCw,
  Swords,
  Unlock,
  Zap,
} from "lucide-react"

export interface AsuraScansChapterSummary {
  number: string | number
  url: string
  isPremium?: boolean
  pageCount?: number
  timeAgo?: string
}

export interface AsuraScansSeriesResponse {
  ok?: boolean
  mode: "series"
  url: string
  seriesSlug?: string
  seriesName?: string
  title?: string
  coverUrl?: string
  totalChapters?: number
  latestChapter?: string | number | AsuraScansChapterSummary | null
  latestFreeChapter?: string | number | AsuraScansChapterSummary | null
  chapters?: AsuraScansChapterSummary[]
  error?: string
}

export interface AsuraScansChapterResponse {
  ok?: boolean
  mode: "chapter"
  url: string
  seriesSlug?: string
  seriesName?: string
  chapterNumber?: string | number
  chapterTitle?: string
  title?: string
  isLocked?: boolean
  isPremium?: boolean
  unlockTime?: string | null
  images?: string[]
  imageCount?: number
  prevChapter?: string | { url: string; number?: string | number } | null
  nextChapter?: string | { url: string; number?: string | number } | null
  chapters?: AsuraScansChapterSummary[]
  mangaId?: string | number
  thaiTitle?: string
  error?: string
}

type AsuraScansResponse = AsuraScansSeriesResponse | AsuraScansChapterResponse

interface AsuraScansModalProps {
  open: boolean
  onClose: () => void
  onSuccess?: () => void
  initialUrl?: string
  mangaList?: any[]
}

const DRIVE_ROOT_FOLDER_ID = "1hA_5XjT1gLnzrAOFpT-COVfIbuSfVG6_"
const proxyCache = new Map<string, string>()

function extractChapterNum(
  ch: string | number | AsuraScansChapterSummary | null | undefined
): string | number | null {
  if (ch === undefined || ch === null || ch === "") return null
  if (typeof ch === "object") {
    return ch.number !== undefined && ch.number !== null && ch.number !== ""
      ? ch.number
      : null
  }
  return ch
}

async function fetchAsuraProxiedDataUrl(
  url: string,
  onRetryNotice?: (text: string) => void
): Promise<string | null> {
  const cached = proxyCache.get(url)
  if (cached) return cached

  const maxAttempts = 3
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      if (onRetryNotice) {
        onRetryNotice(
          `กำลังโหลดภาพผ่าน GAS Proxy (ครั้งที่ ${attempt}/${maxAttempts})...`
        )
      }
      const proxyRes = await callGasApi<any>("PROXY_ASURASCANS_IMAGE", {
        imageUrl: url,
      })
      if (!proxyRes || !proxyRes.dataUrl) {
        throw new Error(proxyRes?.error || "Proxy API did not return dataUrl")
      }
      proxyCache.set(url, proxyRes.dataUrl)
      return proxyRes.dataUrl
    } catch {
      if (attempt < maxAttempts) {
        await new Promise((r) => setTimeout(r, 1000 * attempt))
      }
    }
  }
  return null
}

export async function loadAsuraScansImageElement(
  url: string,
  onRetryNotice?: (text: string) => void
): Promise<HTMLImageElement | null> {
  if (!url) return null

  const cachedDataUrl = proxyCache.get(url)
  if (cachedDataUrl) {
    try {
      return await new Promise<HTMLImageElement>((resolve, reject) => {
        const image = new Image()
        image.onload = () => resolve(image)
        image.onerror = () => reject(new Error("Cached Data URL failed"))
        image.src = cachedDataUrl
      })
    } catch {}
  }

  try {
    const directImg = await new Promise<HTMLImageElement>((resolve, reject) => {
      const image = new Image()
      image.crossOrigin = "anonymous"
      image.referrerPolicy = "no-referrer"

      const timer = setTimeout(() => {
        image.onload = null
        image.onerror = null
        reject(new Error("Timeout direct load"))
      }, 4000)

      image.onload = () => {
        clearTimeout(timer)
        if (image.naturalWidth > 0 && image.naturalHeight > 0) {
          resolve(image)
        } else {
          reject(new Error("Width is 0"))
        }
      }

      image.onerror = () => {
        clearTimeout(timer)
        reject(new Error("CORS or network error"))
      }

      image.src = url
    })
    return directImg
  } catch {}

  const dataUrl = await fetchAsuraProxiedDataUrl(url, onRetryNotice)
  if (!dataUrl) return null

  try {
    return await new Promise<HTMLImageElement>((resolve, reject) => {
      const image = new Image()
      const timer = setTimeout(() => {
        image.onload = null
        image.onerror = null
        reject(new Error("Timeout proxied image load"))
      }, 12000)

      image.onload = () => {
        clearTimeout(timer)
        if (image.naturalWidth > 0 && image.naturalHeight > 0) {
          resolve(image)
        } else {
          reject(new Error("Proxied image width is 0"))
        }
      }

      image.onerror = () => {
        clearTimeout(timer)
        reject(new Error("Proxied image onerror"))
      }

      image.src = dataUrl
    })
  } catch {
    return null
  }
}

function AsuraPreviewThumb({
  url,
  index,
  skipped,
}: {
  url: string
  index: number
  skipped?: boolean
}) {
  const [src, setSrc] = React.useState<string>(() => proxyCache.get(url) || url)
  const [loadingProxy, setLoadingProxy] = React.useState(false)
  const [failed, setFailed] = React.useState(false)
  const triedProxyRef = React.useRef(false)

  React.useEffect(() => {
    triedProxyRef.current = Boolean(proxyCache.get(url))
    setSrc(proxyCache.get(url) || url)
    setFailed(false)
    setLoadingProxy(false)
  }, [url])

  const handleError = async () => {
    if (triedProxyRef.current) {
      setFailed(true)
      return
    }
    triedProxyRef.current = true
    setLoadingProxy(true)
    const dataUrl = await fetchAsuraProxiedDataUrl(url)
    setLoadingProxy(false)
    if (dataUrl) {
      setSrc(dataUrl)
    } else {
      setFailed(true)
    }
  }

  return (
    <div
      className={`aspect-[3/4] rounded-lg border bg-[#0b0f19] overflow-hidden relative ${
        skipped ? "border-amber-500/60 opacity-45" : "border-[#26334d]"
      }`}
    >
      {failed ? (
        <div className="w-full h-full flex flex-col items-center justify-center text-[10px] text-slate-500 p-2 text-center">
          <ImageIcon className="h-4 w-4 mb-1" />
          โหลดภาพไม่ได้
        </div>
      ) : (
        <img
          src={src}
          alt={`Page ${index + 1}`}
          className="w-full h-full object-cover"
          referrerPolicy="no-referrer"
          onError={handleError}
        />
      )}
      {loadingProxy && (
        <div className="absolute inset-0 bg-black/60 flex items-center justify-center">
          <RefreshCw className="h-4 w-4 text-cyan-400 animate-spin" />
        </div>
      )}
      <span className="absolute bottom-1 right-1 rounded bg-black/75 px-1.5 py-0.5 text-[9px] text-white font-mono">
        #{index + 1}
      </span>
      {skipped && (
        <span className="absolute top-1 left-1 rounded bg-amber-500/90 px-1.5 py-0.5 text-[9px] text-slate-950 font-bold">
          ข้าม
        </span>
      )}
    </div>
  )
}

export function AsuraScansModal({
  open,
  onClose,
  onSuccess,
  initialUrl,
  mangaList = [],
}: AsuraScansModalProps) {
  const [targetUrl, setTargetUrl] = React.useState(
    initialUrl || ASURASCANS_DEFAULT_URL
  )
  const [loading, setLoading] = React.useState(false)
  const [result, setResult] = React.useState<AsuraScansResponse | null>(null)
  const [skipFirstPage, setSkipFirstPage] = React.useState(false)
  const [stitchMode, setStitchMode] = React.useState<"total20" | "slices20">(
    "total20"
  )
  const [stitching, setStitching] = React.useState(false)
  const [stitchProgress, setStitchProgress] = React.useState<{
    currentPart: number
    totalParts: number
    pageRange: string
    percent: number
    statusText: string
    folderUrl?: string
    liveCanvasPreview?: string
  } | null>(null)
  const [driveAuthError, setDriveAuthError] = React.useState<string | null>(
    null
  )

  React.useEffect(() => {
    if (open && initialUrl) {
      setTargetUrl(initialUrl)
    }
  }, [open, initialUrl])

  const matchedManga = React.useMemo(() => {
    if (!result || !mangaList.length) return null
    const slug = (result.seriesSlug || "").toLowerCase()
    const seriesName = (result.seriesName || result.title || "")
      .trim()
      .toLowerCase()
    return (
      mangaList.find((m) => {
        const origUrl = String(m.originalurl || "").toLowerCase()
        const mName = String(m.manganame || "").trim().toLowerCase()
        if (slug && origUrl.includes(slug)) return true
        if (seriesName && mName && mName === seriesName) return true
        return false
      }) || null
    )
  }, [result, mangaList])

  const handleFetch = async (overrideUrl?: string) => {
    const url = normalizeAsuraScansUrl(overrideUrl ?? targetUrl)
    if (!url) {
      toast.error("กรุณาระบุ URL ของ Asura Scans (หน้าเรื่อง หรือ หน้าตอน)")
      return
    }
    if (overrideUrl) {
      setTargetUrl(url)
    }

    setLoading(true)
    setDriveAuthError(null)
    setStitchProgress(null)

    try {
      const res = await callGasApi<AsuraScansResponse>(
        "TEST_ASURASCANS_CHAPTER",
        { url }
      )

      if (!res || res.ok === false || res.error) {
        toast.error(res?.error || "ไม่สามารถดึงข้อมูลจาก Asura Scans ได้")
        return
      }

      setResult(res)

      if (res.mode === "series") {
        toast.success(
          `ดึงรายการตอนสำเร็จ: ${res.seriesName || res.title || res.seriesSlug} (${
            res.totalChapters ?? res.chapters?.length ?? 0
          } ตอน)`
        )
      } else {
        const count = res.imageCount ?? res.images?.length ?? 0
        if (res.isLocked || res.isPremium) {
          toast.warning(
            `ตอนนี้ถูกล็อค (Premium)${
              res.unlockTime ? ` • ปลดล็อค: ${res.unlockTime}` : ""
            }`
          )
        } else if (count > 0) {
          toast.success(
            `สกัดภาพสำเร็จ! พบ ${count} ภาพ (${formatAsuraChapterLabel(
              res.chapterNumber,
              res.chapterTitle || res.title
            )})`
          )
        } else {
          toast.warning("ดึงหน้าตอนสำเร็จ แต่ไม่พบภาพในตอนนี้")
        }
      }
    } catch (err: any) {
      toast.error(err?.message || "เกิดข้อผิดพลาดในการเชื่อมต่อ Asura Scans")
    } finally {
      setLoading(false)
    }
  }

  const handleStitchAndUpload = async () => {
    if (!result || result.mode !== "chapter") {
      toast.error("กรุณาเลือกตอนที่ต้องการดึงภาพก่อน")
      return
    }

    const rawImages = Array.isArray(result.images) ? result.images : []
    const stitchUrls = getStitchImageList(rawImages, skipFirstPage)
    if (!stitchUrls.length) {
      toast.error("ไม่พบรายการภาพสำหรับเย็บ")
      return
    }

    const totalPages = stitchUrls.length
    const targetParts =
      stitchMode === "slices20" ? Math.ceil(totalPages / 20) : 20

    setStitching(true)
    setDriveAuthError(null)
    setStitchProgress({
      currentPart: 0,
      totalParts: targetParts,
      pageRange: `เตรียมการเย็บต่อเนื่อง ${targetParts} หน้า`,
      percent: 3,
      statusText: `กำลังดาวน์โหลดและวิเคราะห์ชิ้นภาพทั้งหมด ${totalPages} ชิ้น...`,
    })

    let uploadedCount = 0

    try {
      const loadedSlices = await Promise.all(
        stitchUrls.map((u, i) =>
          loadAsuraScansImageElement(u, (notice) => {
            setStitchProgress((prev) =>
              prev
                ? {
                    ...prev,
                    statusText: `ชิ้นที่ ${i + 1}/${totalPages}: ${notice}`,
                  }
                : null
            )
          })
        )
      )

      const validSlices: HTMLImageElement[] = []
      for (let i = 0; i < loadedSlices.length; i++) {
        const img = loadedSlices[i]
        if (!img) {
          throw new Error(
            `ไม่สามารถโหลดชิ้นภาพที่ ${i + 1} จากทั้งหมด ${totalPages} ชิ้นได้`
          )
        }
        validSlices.push(img)
      }

      const sampleIdx =
        validSlices.length >= 15 ? 14 : Math.floor(validSlices.length / 2)
      const standardWidth =
        validSlices[sampleIdx].naturalWidth ||
        validSlices[0].naturalWidth ||
        1280

      interface SliceLayout {
        img: HTMLImageElement
        scaledH: number
        yTop: number
        yBottom: number
        scale: number
      }

      let runningY = 0
      const sliceLayouts: SliceLayout[] = []

      for (const img of validSlices) {
        const scale = standardWidth / img.naturalWidth
        const scaledH = Math.round(img.naturalHeight * scale)
        sliceLayouts.push({
          img,
          scaledH,
          yTop: runningY,
          yBottom: runningY + scaledH,
          scale,
        })
        runningY += scaledH
      }

      const totalChapterHeight = runningY
      if (totalChapterHeight <= 0) {
        throw new Error("ความสูงรวมของมังงะเป็น 0 ไม่สามารถเย็บภาพได้")
      }

      const totalParts = targetParts
      const pageTargetHeight = Math.ceil(totalChapterHeight / totalParts)

      toast.info(
        `ความกว้างมาตรฐาน: ${standardWidth}px | ความสูงรวม: ${totalChapterHeight.toLocaleString()}px (${totalPages} ภาพ) ➔ ซอยเป็น ${totalParts} หน้า`
      )

      interface PreRenderedPage {
        partNum: number
        fileName: string
        mimeType: string
        base64Data: string
        canvasH: number
        thumbnailDataUrl?: string
      }

      const preRenderedPages: PreRenderedPage[] = []

      for (let partIdx = 0; partIdx < totalParts; partIdx++) {
        const partNum = partIdx + 1
        const yPageStart = partIdx * pageTargetHeight
        const yPageEnd = Math.min(
          (partIdx + 1) * pageTargetHeight,
          totalChapterHeight
        )
        const canvasH = yPageEnd - yPageStart
        if (canvasH <= 0) continue

        const partRange = `หน้า ${partNum}/${totalParts} (สูง ${canvasH.toLocaleString()}px)`
        setStitchProgress((prev) => ({
          currentPart: partNum,
          totalParts,
          pageRange: partRange,
          percent: Math.round(((partIdx + 1) / totalParts) * 25),
          statusText: `กำลังตัดเย็บและเรนเดอร์หน้า ${String(partNum).padStart(
            3,
            "0"
          )}.jpg (${partNum}/${totalParts})...`,
          liveCanvasPreview: prev?.liveCanvasPreview,
        }))

        const canvas = document.createElement("canvas")
        canvas.width = standardWidth
        canvas.height = canvasH
        const ctx = canvas.getContext("2d")
        if (!ctx) throw new Error("ไม่สามารถสร้าง 2D Canvas ได้")

        ctx.imageSmoothingEnabled = true
        ctx.imageSmoothingQuality = "high"

        for (const slice of sliceLayouts) {
          if (slice.yBottom <= yPageStart || slice.yTop >= yPageEnd) continue
          const yOverlapStart = Math.max(slice.yTop, yPageStart)
          const yOverlapEnd = Math.min(slice.yBottom, yPageEnd)
          const drawH = yOverlapEnd - yOverlapStart
          if (drawH <= 0) continue

          const dy = yOverlapStart - yPageStart
          const sliceTopOffset = yOverlapStart - slice.yTop
          const sy = sliceTopOffset / slice.scale
          const sh = drawH / slice.scale

          ctx.drawImage(
            slice.img,
            0,
            sy,
            slice.img.naturalWidth,
            sh,
            0,
            dy,
            standardWidth,
            drawH
          )
        }

        let thumbnailDataUrl: string | undefined
        try {
          const thumbCanvas = document.createElement("canvas")
          thumbCanvas.width = 160
          thumbCanvas.height = Math.round((canvasH / standardWidth) * 160)
          const thumbCtx = thumbCanvas.getContext("2d")
          if (thumbCtx) {
            thumbCtx.drawImage(
              canvas,
              0,
              0,
              thumbCanvas.width,
              thumbCanvas.height
            )
            thumbnailDataUrl = thumbCanvas.toDataURL("image/jpeg", 0.6)
          }
        } catch {}

        const fileName = `${String(partNum).padStart(3, "0")}.jpg`
        const mimeType = "image/jpeg"

        const blob = await new Promise<Blob>((resolve, reject) => {
          canvas.toBlob(
            (b) => (b ? resolve(b) : reject(new Error("สร้าง JPEG ไม่สำเร็จ"))),
            mimeType,
            0.88
          )
        })

        canvas.width = 0
        canvas.height = 0

        const base64Data = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader()
          reader.onloadend = () => resolve(reader.result as string)
          reader.onerror = reject
          reader.readAsDataURL(blob)
        })

        preRenderedPages.push({
          partNum,
          fileName,
          mimeType,
          base64Data,
          canvasH,
          thumbnailDataUrl,
        })
      }

      const actualTotalParts = preRenderedPages.length
      if (actualTotalParts === 0) {
        throw new Error("ไม่มีหน้าภาพที่เรนเดอร์สำเร็จ")
      }

      const targetMangaName =
        matchedManga?.manganame ||
        result.thaiTitle ||
        result.seriesName ||
        result.title ||
        result.seriesSlug ||
        "Asura Scans"
      const targetChapter = formatAsuraChapterLabel(
        result.chapterNumber,
        result.chapterTitle || "Chapter"
      )
      const resolvedMangaId = matchedManga?.mangaid || result.mangaId
      if (!resolvedMangaId) {
        const msg =
          "ไม่พบเรื่องนี้ในฐานข้อมูลมังงะ (กรุณาเพิ่มเรื่องหรือผูก URL ใน Raw Tracker ก่อนอัปโหลด)"
        toast.error(msg)
        setStitchProgress(null)
        return
      }
      const targetMangaId = String(resolvedMangaId)

      let lastFolderUrl = ""

      const p1 = preRenderedPages[0]
      setStitchProgress({
        currentPart: 1,
        totalParts: actualTotalParts,
        pageRange: `หน้า 1/${actualTotalParts}`,
        percent: 30,
        statusText: `[Phase A] กำลังอัปโหลด ${p1.fileName} เพื่อสร้างโฟลเดอร์ Google Drive...`,
        liveCanvasPreview: p1.thumbnailDataUrl,
      })

      const resP1 = await callGasApi<any>("UPLOAD_CHAPTER_STITCHED_PART", {
        mangaName: targetMangaName,
        chapter: targetChapter,
        partIndex: 1,
        totalParts: actualTotalParts,
        fileName: p1.fileName,
        mimeType: p1.mimeType,
        base64Data: p1.base64Data,
        isLastPart: actualTotalParts === 1,
        clearFolder: true,
        mangaId: targetMangaId,
        skipQueue: actualTotalParts > 1,
        ...(actualTotalParts === 1
          ? { uploadername: "Apt", uploadstatus: "เสร็จแล้ว" }
          : {}),
        isTest: false,
      })

      if (resP1 && resP1.error) throw new Error(resP1.error)
      lastFolderUrl = resP1?.data?.folderUrl || resP1?.folderUrl || ""
      uploadedCount++

      if (actualTotalParts > 2) {
        const middlePages = preRenderedPages.slice(1, actualTotalParts - 1)
        let middleUploaded = 0

        const uploadWorker = async (page: PreRenderedPage) => {
          let attempt = 1
          while (attempt <= 3) {
            try {
              const r = await callGasApi<any>("UPLOAD_CHAPTER_STITCHED_PART", {
                mangaName: targetMangaName,
                chapter: targetChapter,
                partIndex: page.partNum,
                totalParts: actualTotalParts,
                fileName: page.fileName,
                mimeType: page.mimeType,
                base64Data: page.base64Data,
                isLastPart: false,
                clearFolder: false,
                mangaId: targetMangaId,
                skipQueue: true,
                isTest: false,
                worklink: lastFolderUrl
                  ? `[อัป Raw] ${lastFolderUrl}`
                  : undefined,
              })
              if (r && r.error) throw new Error(r.error)
              middleUploaded++
              uploadedCount++
              setStitchProgress({
                currentPart: page.partNum,
                totalParts: actualTotalParts,
                pageRange: `หน้า ${page.partNum}/${actualTotalParts}`,
                percent:
                  30 + Math.round((middleUploaded / middlePages.length) * 55),
                statusText: `[Phase B] หน้า ${page.fileName} อัปโหลดสำเร็จ (${middleUploaded}/${middlePages.length})...`,
                liveCanvasPreview: page.thumbnailDataUrl,
              })
              return
            } catch (e) {
              attempt++
              if (attempt > 3) throw e
              await new Promise((r) => setTimeout(r, attempt * 1000))
            }
          }
        }

        const concurrency = 4
        const executing: Promise<void>[] = []
        for (const page of middlePages) {
          const p = uploadWorker(page).then(() => {
            const idx = executing.indexOf(p)
            if (idx !== -1) executing.splice(idx, 1)
          })
          executing.push(p)
          if (executing.length >= concurrency) {
            await Promise.race(executing)
          }
        }
        await Promise.all(executing)
      }

      if (actualTotalParts > 1) {
        const pLast = preRenderedPages[actualTotalParts - 1]
        setStitchProgress({
          currentPart: actualTotalParts,
          totalParts: actualTotalParts,
          pageRange: `หน้า ${actualTotalParts}/${actualTotalParts}`,
          percent: 92,
          statusText: `[Phase C] อัปโหลด ${pLast.fileName} และบันทึกลงคิวงาน WorkQueue...`,
          liveCanvasPreview: pLast.thumbnailDataUrl,
        })

        const resLast = await callGasApi<any>("UPLOAD_CHAPTER_STITCHED_PART", {
          mangaName: targetMangaName,
          chapter: targetChapter,
          partIndex: actualTotalParts,
          totalParts: actualTotalParts,
          fileName: pLast.fileName,
          mimeType: pLast.mimeType,
          base64Data: pLast.base64Data,
          isLastPart: true,
          clearFolder: false,
          mangaId: targetMangaId,
          skipQueue: false,
          uploadername: "Apt",
          uploadstatus: "เสร็จแล้ว",
          worklink: lastFolderUrl ? `[อัป Raw] ${lastFolderUrl}` : undefined,
          isTest: false,
        })

        if (resLast && resLast.error) throw new Error(resLast.error)
        lastFolderUrl =
          resLast?.data?.folderUrl || resLast?.folderUrl || lastFolderUrl
        uploadedCount++
      }

      if (uploadedCount === 0) {
        throw new Error("ไม่มีไฟล์ภาพที่อัปโหลดสำเร็จขึ้น Google Drive")
      }

      setStitchProgress({
        currentPart: actualTotalParts,
        totalParts: actualTotalParts,
        pageRange: `ครบทั้ง ${actualTotalParts} หน้าพอดี`,
        percent: 100,
        statusText: `เย็บแนวตั้งและซอยเป็น ${actualTotalParts} หน้ามาตรฐานเสร็จสิ้น! นำเข้า WorkQueue อัตโนมัติ`,
        folderUrl:
          lastFolderUrl ||
          `https://drive.google.com/drive/folders/${DRIVE_ROOT_FOLDER_ID}`,
      })

      toast.success(
        `เย็บต่อเนื่อง ${actualTotalParts} หน้า (${targetMangaName} - ${targetChapter}) และลงคิวงานสำเร็จ!`
      )
      if (onSuccess) onSuccess()
    } catch (err: any) {
      if (
        err?.message &&
        (err.message.includes("DriveApp") ||
          err.message.includes("คุณไม่ได้รับอนุญาต") ||
          err.message.includes("permission"))
      ) {
        setDriveAuthError(err.message)
      }
      toast.error(err?.message || "เกิดข้อผิดพลาดในการเย็บและอัปโหลด")
    } finally {
      setStitching(false)
    }
  }

  const chapterImages =
    result?.mode === "chapter" && Array.isArray(result.images)
      ? result.images
      : []
  const effectiveStitchImages = getStitchImageList(chapterImages, skipFirstPage)
  const prevNav =
    result?.mode === "chapter" ? resolveChapterNavUrl(result.prevChapter) : null
  const nextNav =
    result?.mode === "chapter" ? resolveChapterNavUrl(result.nextChapter) : null

  return (
    <Dialog open={open} onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="max-w-4xl max-h-[92vh] overflow-y-auto bg-[#0d1322] border-cyan-500/40 text-slate-100">
        <DialogHeader>
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#26334d] pb-3">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-cyan-500/20 border border-cyan-500/40 text-cyan-400">
                <Swords className="h-5 w-5" />
              </div>
              <div>
                <DialogTitle className="text-lg font-bold text-white flex items-center gap-2 flex-wrap">
                  Asura Scans Connector
                  <Badge className="bg-cyan-500/20 text-cyan-300 border-cyan-500/40 text-xs">
                    asurascans.com
                  </Badge>
                </DialogTitle>
                <p className="text-xs text-slate-400 mt-0.5">
                  รองรับทั้งลิงก์หน้าเรื่อง (Series) และลิงก์ตอน (Chapter) • เย็บแนวตั้ง 20 หน้าลง Google Drive + WorkQueue
                </p>
              </div>
            </div>
            <a
              href="https://asurascans.com"
              target="_blank"
              rel="noreferrer"
              className="text-xs text-cyan-400 hover:underline inline-flex items-center gap-1 pr-6"
            >
              เปิด asurascans.com <ExternalLink className="h-3.5 w-3.5" />
            </a>
          </div>
        </DialogHeader>

        <div className="space-y-4 mt-2">
          <div className="rounded-xl border border-[#26334d] bg-[#151d2f]/70 p-4 space-y-3">
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-slate-300 flex items-center gap-1.5">
                <BookOpen className="h-3.5 w-3.5 text-cyan-400" />
                วางลิงก์เรื่อง (Series URL) หรือ ลิงก์ตอน (Chapter URL) บน Asura Scans:
              </label>
              <div className="flex flex-col sm:flex-row gap-2">
                <Input
                  value={targetUrl}
                  onChange={(e) => setTargetUrl(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !loading && !stitching) {
                      handleFetch()
                    }
                  }}
                  placeholder={ASURASCANS_DEFAULT_URL}
                  className="bg-[#0b0f19] border-[#26334d] text-xs font-mono text-slate-100 flex-1"
                />
                <Button
                  size="sm"
                  onClick={() => handleFetch()}
                  disabled={loading || stitching}
                  className="bg-cyan-600 hover:bg-cyan-500 text-white font-bold text-xs shrink-0 cursor-pointer"
                >
                  <Zap
                    className={`h-3.5 w-3.5 mr-1.5 ${
                      loading ? "animate-spin" : ""
                    }`}
                  />
                  {loading ? "กำลังดึงข้อมูล..." : "ดึงข้อมูล (Fetch)"}
                </Button>
              </div>
            </div>
          </div>

          {result && result.mode === "series" && (
            <div className="rounded-xl border border-[#26334d] bg-[#151d2f]/40 p-4 space-y-4">
              <div className="flex items-start gap-4 border-b border-[#26334d] pb-4">
                {result.coverUrl && (
                  <img
                    src={result.coverUrl}
                    alt={result.seriesName || result.title || "Cover"}
                    className="h-24 w-18 rounded-lg object-cover border border-[#26334d] shrink-0"
                    referrerPolicy="no-referrer"
                  />
                )}
                <div className="space-y-1.5 min-w-0 flex-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h3 className="text-sm font-bold text-white">
                      {result.seriesName || result.title || result.seriesSlug}
                    </h3>
                    <Badge className="bg-cyan-500/20 text-cyan-300 border-cyan-500/40 text-xs">
                      {result.totalChapters ?? result.chapters?.length ?? 0} ตอน
                    </Badge>
                    {extractChapterNum(result.latestFreeChapter) !== null && (
                      <Badge
                        variant="outline"
                        className="border-emerald-500/40 bg-emerald-500/10 text-emerald-300 text-xs"
                      >
                        ตอนฟรีล่าสุด: Ch.{extractChapterNum(result.latestFreeChapter)}
                      </Badge>
                    )}
                    {extractChapterNum(result.latestChapter) !== null && (
                      <Badge
                        variant="outline"
                        className="border-amber-500/40 bg-amber-500/10 text-amber-300 text-xs"
                      >
                        ล่าสุด: Ch.{extractChapterNum(result.latestChapter)}
                      </Badge>
                    )}
                  </div>
                  <p className="text-xs text-slate-400">
                    คลิกเลือกตอนฟรีด้านล่างเพื่อโหลดภาพและเย็บ 20 หน้าลง Google Drive ทันที
                  </p>
                </div>
              </div>

              {Array.isArray(result.chapters) && result.chapters.length > 0 ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 max-h-80 overflow-y-auto pr-1">
                  {result.chapters.map((ch) => {
                    const isPrem = Boolean(ch.isPremium)
                    return (
                      <button
                        key={`${ch.number}-${ch.url}`}
                        type="button"
                        disabled={isPrem || loading}
                        onClick={() => handleFetch(ch.url)}
                        className={`flex items-center justify-between gap-2 rounded-lg border px-3 py-2 text-left transition-colors ${
                          isPrem
                            ? "border-amber-500/20 bg-amber-950/15 text-slate-400 cursor-not-allowed opacity-70"
                            : "border-[#26334d] bg-[#0b0f19] hover:border-cyan-400 text-slate-100 cursor-pointer"
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-bold font-mono flex items-center gap-1.5">
                            <span>Ch.{ch.number}</span>
                            {ch.pageCount ? (
                              <span className="text-[10px] font-normal text-slate-400">
                                ({ch.pageCount}p)
                              </span>
                            ) : null}
                          </div>
                          {ch.timeAgo && (
                            <div className="text-[10px] text-slate-500 flex items-center gap-1 mt-0.5">
                              <Clock className="h-2.5 w-2.5" />
                              {ch.timeAgo}
                            </div>
                          )}
                        </div>
                        {isPrem ? (
                          <Badge
                            variant="outline"
                            className="border-amber-500/40 bg-amber-500/15 text-amber-300 text-[10px] shrink-0 gap-1"
                          >
                            <Crown className="h-2.5 w-2.5" />
                            Premium
                          </Badge>
                        ) : (
                          <Badge
                            variant="outline"
                            className="border-emerald-500/40 bg-emerald-500/10 text-emerald-300 text-[10px] shrink-0 gap-1"
                          >
                            <Unlock className="h-2.5 w-2.5" />
                            Free
                          </Badge>
                        )}
                      </button>
                    )
                  })}
                </div>
              ) : (
                <div className="text-xs text-slate-400 py-4 text-center">
                  ไม่พบรายการตอนในหน้านี้
                </div>
              )}
            </div>
          )}

          {result && result.mode === "chapter" && (
            <div className="rounded-xl border border-[#26334d] bg-[#151d2f]/40 p-4 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 border-b border-[#26334d] pb-3">
                <div className="space-y-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-sm font-bold text-white">
                      {matchedManga?.manganame ||
                        result.seriesName ||
                        result.title ||
                        result.seriesSlug}
                    </span>
                    <Badge className="bg-cyan-500/20 text-cyan-300 border-cyan-500/40 text-xs">
                      {formatAsuraChapterLabel(
                        result.chapterNumber,
                        result.chapterTitle || "Chapter"
                      )}
                    </Badge>
                    {result.isLocked || result.isPremium ? (
                      <Badge
                        variant="destructive"
                        className="text-[10px] flex items-center gap-1"
                      >
                        <Lock className="h-3 w-3" />
                        Premium / Locked
                        {result.unlockTime ? ` (${result.unlockTime})` : ""}
                      </Badge>
                    ) : (
                      <Badge className="bg-emerald-500/20 text-emerald-300 border-emerald-500/40 text-[10px] flex items-center gap-1">
                        <Unlock className="h-3 w-3" />
                        Free / Unlocked
                      </Badge>
                    )}
                  </div>
                  <p className="text-xs text-slate-400">
                    พบภาพต้นฉบับ:{" "}
                    <strong className="text-cyan-300">
                      {result.imageCount ?? chapterImages.length} ภาพ
                    </strong>
                    {skipFirstPage && chapterImages.length > 1 && (
                      <span>
                        {" "}
                        • หลังข้ามหน้าแรกเหลือ{" "}
                        <strong className="text-amber-300">
                          {effectiveStitchImages.length} ภาพ
                        </strong>
                      </span>
                    )}
                  </p>
                </div>

                {(prevNav || nextNav) && (
                  <div className="flex items-center gap-1.5 shrink-0">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={!prevNav || loading || stitching}
                      onClick={() => prevNav && handleFetch(prevNav.url)}
                      className="h-7 px-2 border-[#26334d] bg-[#0b0f19] text-slate-200 text-xs cursor-pointer"
                    >
                      <ChevronLeft className="h-3.5 w-3.5 mr-0.5" />
                      {prevNav?.label || "ตอนก่อนหน้า"}
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={!nextNav || loading || stitching}
                      onClick={() => nextNav && handleFetch(nextNav.url)}
                      className="h-7 px-2 border-[#26334d] bg-[#0b0f19] text-slate-200 text-xs cursor-pointer"
                    >
                      {nextNav?.label || "ตอนถัดไป"}
                      <ChevronRight className="h-3.5 w-3.5 ml-0.5" />
                    </Button>
                  </div>
                )}
              </div>

              {chapterImages.length > 0 && (
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 rounded-lg border border-[#26334d] bg-[#0b0f19]/70 p-3">
                  <label className="inline-flex items-center gap-2 text-xs text-slate-200 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={skipFirstPage}
                      onChange={(e) => setSkipFirstPage(e.target.checked)}
                      disabled={stitching}
                      className="h-4 w-4 rounded border-slate-600 bg-[#0b0f19] accent-cyan-500 cursor-pointer"
                    />
                    <span>
                      ข้ามหน้า 1 (ป้ายเครดิต Asura Scans) ก่อนเย็บภาพ
                    </span>
                  </label>

                  <div className="flex items-center gap-2 flex-wrap">
                    <div className="flex items-center rounded-lg border border-[#26334d] bg-[#0b0f19] p-0.5 text-[11px]">
                      <button
                        type="button"
                        onClick={() => setStitchMode("total20")}
                        className={`px-2.5 py-1 rounded-md transition-colors cursor-pointer ${
                          stitchMode === "total20"
                            ? "bg-cyan-600 text-white font-bold"
                            : "text-slate-400 hover:text-slate-200"
                        }`}
                      >
                        ซอย 20 หน้ามาตรฐาน
                      </button>
                      <button
                        type="button"
                        onClick={() => setStitchMode("slices20")}
                        className={`px-2.5 py-1 rounded-md transition-colors cursor-pointer ${
                          stitchMode === "slices20"
                            ? "bg-cyan-600 text-white font-bold"
                            : "text-slate-400 hover:text-slate-200"
                        }`}
                      >
                        ไฟล์ละ 20 ชิ้น
                      </button>
                    </div>

                    <Button
                      size="sm"
                      onClick={handleStitchAndUpload}
                      disabled={stitching || effectiveStitchImages.length === 0}
                      className="bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs gap-1.5 cursor-pointer"
                    >
                      <Layers
                        className={`h-3.5 w-3.5 ${
                          stitching ? "animate-spin" : ""
                        }`}
                      />
                      {stitching
                        ? "กำลังเย็บ & อัปโหลด..."
                        : "เย็บ 20 หน้า & ส่งขึ้น Drive + ลงคิวงาน"}
                    </Button>
                  </div>
                </div>
              )}

              {chapterImages.length > 0 ? (
                <div className="space-y-2">
                  <span className="text-xs font-semibold text-slate-300 flex items-center gap-1.5">
                    <ImageIcon className="h-3.5 w-3.5 text-slate-400" />
                    ตัวอย่างภาพที่ดึงได้ (แสดง {Math.min(12, chapterImages.length)}{" "}
                    จาก {chapterImages.length} หน้า):
                  </span>
                  <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
                    {chapterImages.slice(0, 12).map((imgUrl, idx) => (
                      <AsuraPreviewThumb
                        key={`${idx}-${imgUrl}`}
                        url={imgUrl}
                        index={idx}
                        skipped={skipFirstPage && idx === 0}
                      />
                    ))}
                  </div>
                </div>
              ) : (
                <div className="rounded-lg border border-amber-500/30 bg-amber-950/20 p-3 text-xs text-amber-200">
                  ไม่พบภาพในตอนนี้ (อาจเป็นตอน Premium ที่ยังถูกล็อค)
                </div>
              )}
            </div>
          )}

          {stitchProgress && (
            <div className="rounded-xl border border-cyan-500/40 bg-cyan-950/20 p-4 space-y-3">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-cyan-300 flex items-center gap-1.5">
                  <Layers
                    className={`h-4 w-4 text-cyan-400 ${
                      stitchProgress.percent < 100 ? "animate-spin" : ""
                    }`}
                  />
                  {stitchProgress.pageRange}
                </span>
                <span className="font-mono font-bold text-amber-300">
                  {stitchProgress.percent}%
                </span>
              </div>
              <div className="h-2.5 w-full rounded-full bg-slate-800 overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-cyan-500 via-sky-500 to-emerald-500 transition-all duration-300"
                  style={{ width: `${stitchProgress.percent}%` }}
                />
              </div>
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-[11px] text-slate-300">
                <span>{stitchProgress.statusText}</span>
                {stitchProgress.folderUrl && (
                  <a
                    href={stitchProgress.folderUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-emerald-400 hover:underline font-semibold shrink-0"
                  >
                    <FolderOpen className="h-3.5 w-3.5" />
                    เปิดโฟลเดอร์ Google Drive
                    <ExternalLink className="h-3 w-3" />
                  </a>
                )}
              </div>
            </div>
          )}

          {driveAuthError && (
            <div className="rounded-xl border border-red-500/40 bg-red-950/20 p-4 text-xs text-red-300 space-y-1">
              <div className="flex items-center gap-2 font-bold text-red-200">
                <AlertTriangle className="h-4 w-4 text-red-400" />
                เกิดข้อผิดพลาดสิทธิ์ Google Drive
              </div>
              <p>{driveAuthError}</p>
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  )
}
