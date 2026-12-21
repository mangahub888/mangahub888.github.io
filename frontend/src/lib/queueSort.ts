import {
  getQueueCurrentStep,
  parseQueueDate,
  resolveMangaName,
} from "./utils.ts"

export type QueueSortMode = "by_series" | "timeline"

export const QUEUE_SORT_MODE_STORAGE_KEY = "mangahub_queue_sort_mode"

export function normalizeQueueSortMode(raw: unknown): QueueSortMode {
  return raw === "timeline" ? "timeline" : "by_series"
}

export function parseChapterSortValue(chapter: unknown): number {
  if (chapter == null) return Number.POSITIVE_INFINITY
  if (typeof chapter === "number") {
    return Number.isFinite(chapter) ? chapter : Number.POSITIVE_INFINITY
  }
  const str = String(chapter).trim()
  if (!str) return Number.POSITIVE_INFINITY
  const match = str.match(/(\d+(?:\.\d+)?)/)
  if (!match) return Number.POSITIVE_INFINITY
  const parsed = Number.parseFloat(match[1])
  return Number.isFinite(parsed) ? parsed : Number.POSITIVE_INFINITY
}

function compareAscendingNumber(a: number, b: number): number {
  if (a === b) return 0
  return a < b ? -1 : 1
}

function getCreatedAtTimestamp(item: Record<string, any>): number {
  const parsed = parseQueueDate(item.createdat)
  if (!parsed) return Number.POSITIVE_INFINITY
  const time = parsed.getTime()
  return Number.isFinite(time) ? time : Number.POSITIVE_INFINITY
}

function isPublishOrPostStep(item: Record<string, any>): boolean {
  const step = getQueueCurrentStep(item)
  return step === "publish" || step === "post"
}

export function sortQueueItems<T extends Record<string, any>>(
  items: readonly T[],
  mode: QueueSortMode,
  mangaList: any[],
  pushPublishPostBottom: boolean
): T[] {
  const decorated = items.map((item) => ({
    item,
    bottomBucket: pushPublishPostBottom && isPublishOrPostStep(item) ? 1 : 0,
    seriesName: resolveMangaName(item.mangaid, item.manganame, mangaList),
    chapterValue: parseChapterSortValue(item.chapter),
    createdAtTime: getCreatedAtTimestamp(item),
  }))

  decorated.sort((a, b) => {
    if (a.bottomBucket !== b.bottomBucket) {
      return a.bottomBucket - b.bottomBucket
    }

    if (mode === "timeline") {
      const timeDiff = compareAscendingNumber(a.createdAtTime, b.createdAtTime)
      if (timeDiff !== 0) return timeDiff
      const nameDiff = a.seriesName.localeCompare(b.seriesName, "th", {
        sensitivity: "base",
      })
      if (nameDiff !== 0) return nameDiff
      return compareAscendingNumber(a.chapterValue, b.chapterValue)
    }

    const nameDiff = a.seriesName.localeCompare(b.seriesName, "th", {
      sensitivity: "base",
    })
    if (nameDiff !== 0) return nameDiff
    const chapterDiff = compareAscendingNumber(a.chapterValue, b.chapterValue)
    if (chapterDiff !== 0) return chapterDiff
    return compareAscendingNumber(a.createdAtTime, b.createdAtTime)
  })

  return decorated.map((entry) => entry.item)
}
