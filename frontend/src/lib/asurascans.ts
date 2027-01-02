export const ASURASCANS_DEFAULT_URL =
  "https://asurascans.com/comics/blade-of-the-discarded-c987e2a8"

export interface ParsedAsuraScansUrl {
  kind: "series" | "chapter" | "unknown"
  url: string
  seriesSlug: string | null
  chapterNumber: string | null
}

export function isAsuraScansUrl(rawUrl: string): boolean {
  const value = (rawUrl || "").trim().toLowerCase()
  if (!value) return false
  return /(?:^https?:\/\/)?(?:www\.)?asurascans\.com(?:\/|$)/i.test(value)
}

export function normalizeAsuraScansUrl(rawUrl: string): string {
  const trimmed = (rawUrl || "").trim()
  if (!trimmed) return ""
  const withProtocol = /^https?:\/\//i.test(trimmed)
    ? trimmed
    : `https://${trimmed}`
  try {
    const parsed = new URL(withProtocol)
    parsed.hash = ""
    const cleanPath = parsed.pathname.replace(/\/+$/, "")
    return `${parsed.origin}${cleanPath}${parsed.search}`
  } catch {
    return withProtocol.replace(/\/+$/, "")
  }
}

export function parseAsuraScansUrl(rawUrl: string): ParsedAsuraScansUrl {
  const url = normalizeAsuraScansUrl(rawUrl)
  if (!url || !isAsuraScansUrl(url)) {
    return { kind: "unknown", url, seriesSlug: null, chapterNumber: null }
  }

  const chapterMatch = url.match(
    /\/comics\/([^/?#]+)\/chapter\/([^/?#]+)/i
  )
  if (chapterMatch) {
    return {
      kind: "chapter",
      url,
      seriesSlug: chapterMatch[1],
      chapterNumber: chapterMatch[2],
    }
  }

  const seriesMatch = url.match(/\/comics\/([^/?#]+)$/i)
  if (seriesMatch) {
    return {
      kind: "series",
      url,
      seriesSlug: seriesMatch[1],
      chapterNumber: null,
    }
  }

  return { kind: "unknown", url, seriesSlug: null, chapterNumber: null }
}

export function formatAsuraChapterLabel(
  chapterNumber?: string | number | null,
  fallback = "Chapter"
): string {
  if (chapterNumber === undefined || chapterNumber === null || chapterNumber === "") {
    return fallback
  }
  const str = String(chapterNumber).trim()
  if (/^chapter\s+/i.test(str)) return str
  return `Chapter ${str}`
}

export function resolveChapterNavUrl(
  nav: unknown
): { url: string; label?: string } | null {
  if (!nav) return null
  if (typeof nav === "string") {
    const trimmed = nav.trim()
    return trimmed ? { url: trimmed } : null
  }
  if (typeof nav === "object" && "url" in (nav as Record<string, unknown>)) {
    const obj = nav as { url?: string; number?: string | number; title?: string }
    if (obj.url && typeof obj.url === "string") {
      return {
        url: obj.url,
        label:
          obj.number !== undefined && obj.number !== null
            ? `Ch.${obj.number}`
            : obj.title,
      }
    }
  }
  return null
}

export function getStitchImageList(
  images: string[],
  skipFirstPage: boolean
): string[] {
  if (!Array.isArray(images) || images.length === 0) return []
  if (skipFirstPage && images.length > 1) {
    return images.slice(1)
  }
  return images
}
