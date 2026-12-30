/** Pixel dimensions. */
export interface Size {
  width: number
  height: number
}

/** Optional maximum bounds; `null` means unlimited. */
export interface SizeLimits {
  maxWidth: number | null
  maxHeight: number | null
}

/**
 * Compute the output dimensions for the given max width/height limits.
 * The aspect ratio is preserved, images are never upscaled, each side is at
 * least 1px, and when both limits are set the stricter one wins.
 */
export function computeTargetSize(width: number, height: number, limits: SizeLimits): Size {
  let scale = 1
  if (limits.maxWidth !== null && width > 0) {
    scale = Math.min(scale, limits.maxWidth / width)
  }
  if (limits.maxHeight !== null && height > 0) {
    scale = Math.min(scale, limits.maxHeight / height)
  }
  if (scale >= 1) return { width, height }
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  }
}

/** Size reduction in bytes and percent; negative values mean the output grew. */
export interface Savings {
  bytes: number
  percent: number
}

/** Compute how much space the output saved relative to the original size. */
export function computeSavings(originalSize: number, outputSize: number): Savings {
  const bytes = originalSize - outputSize
  const percent = originalSize > 0 ? (bytes / originalSize) * 100 : 0
  return { bytes, percent }
}
