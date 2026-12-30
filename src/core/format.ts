import type { ImageFormat, OutputFormat } from './types'

const JPEG_SIGNATURE = [0xff, 0xd8, 0xff] as const
const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47] as const
const RIFF_SIGNATURE = [0x52, 0x49, 0x46, 0x46] as const // "RIFF"
const WEBP_SIGNATURE = [0x57, 0x45, 0x42, 0x50] as const // "WEBP" at offset 8

const MIME_BY_FORMAT: Record<ImageFormat, string> = {
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
}

const EXTENSION_BY_FORMAT: Record<ImageFormat, string> = {
  jpeg: 'jpg',
  png: 'png',
  webp: 'webp',
}

const LABEL_BY_FORMAT: Record<ImageFormat, string> = {
  jpeg: 'JPEG',
  png: 'PNG',
  webp: 'WebP',
}

function matchesAt(bytes: Uint8Array, offset: number, signature: readonly number[]): boolean {
  if (bytes.length < offset + signature.length) return false
  return signature.every((value, index) => bytes[offset + index] === value)
}

/** Detect the image format from the file's magic bytes (not its filename). */
export function detectImageFormat(bytes: Uint8Array): ImageFormat | null {
  if (matchesAt(bytes, 0, JPEG_SIGNATURE)) return 'jpeg'
  if (matchesAt(bytes, 0, PNG_SIGNATURE)) return 'png'
  if (matchesAt(bytes, 0, RIFF_SIGNATURE) && matchesAt(bytes, 8, WEBP_SIGNATURE)) return 'webp'
  return null
}

/** MIME type for a supported image format. */
export function mimeTypeForFormat(format: ImageFormat): string {
  return MIME_BY_FORMAT[format]
}

/** File extension (without dot) for a supported image format. */
export function extensionForFormat(format: ImageFormat): string {
  return EXTENSION_BY_FORMAT[format]
}

/** Human-readable display label (JPEG / PNG / WebP). */
export function formatLabel(format: ImageFormat): string {
  return LABEL_BY_FORMAT[format]
}

/** Resolve the user's output format choice against the actual input format. */
export function resolveOutputFormat(output: OutputFormat, input: ImageFormat): ImageFormat {
  return output === 'original' ? input : output
}
