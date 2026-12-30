/** Input/output image formats supported by the compressor. */
export type ImageFormat = 'jpeg' | 'png' | 'webp'

/** User-selected output format; `'original'` keeps the input format. */
export type OutputFormat = 'original' | ImageFormat

/** Global compression settings applied to every task. */
export interface CompressionSettings {
  format: OutputFormat
  /** 1–100; only affects lossy formats (JPEG, WebP). */
  quality: number
  /** Max output width in pixels; `null` means unlimited. Never upscales. */
  maxWidth: number | null
  /** Max output height in pixels; `null` means unlimited. Never upscales. */
  maxHeight: number | null
}

export const DEFAULT_SETTINGS: CompressionSettings = {
  format: 'original',
  quality: 80,
  maxWidth: null,
  maxHeight: null,
}

/** Result of processing a single image. */
export interface CompressionResult {
  blob: Blob
  size: number
  width: number
  height: number
  format: ImageFormat
}

/** Why an input file was rejected. */
export type RejectionReason = 'unsupported-format' | 'too-large'

/** A file that failed input validation, with the reason. */
export interface RejectedFile {
  file: File
  reason: RejectionReason
}

/** Outcome of validating a batch of input files. */
export interface ValidationResult {
  accepted: File[]
  rejected: RejectedFile[]
}

/** Image processing failure carrying a user-readable Chinese message. */
export class ImageCompressionError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'ImageCompressionError'
  }
}
