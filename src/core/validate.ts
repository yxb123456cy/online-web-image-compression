import { detectImageFormat } from './format'
import type { ImageFormat, RejectedFile, RejectionReason, ValidationResult } from './types'

/** Maximum accepted size for a single input file: 50MB (50 * 1024 * 1024 bytes). */
export const MAX_FILE_SIZE = 50 * 1024 * 1024

/** Bytes read from the start of a file to detect its format. */
const HEADER_BYTES = 16

/** User-facing Chinese messages for each rejection reason. */
export const REJECTION_MESSAGES: Record<RejectionReason, string> = {
  'unsupported-format': '不支持的格式（仅支持 JPEG、PNG、WebP）',
  'too-large': '文件超过 50MB 大小上限',
}

/** Message shown for a rejected file, given its reason. */
export function rejectionMessage(reason: RejectionReason): string {
  return REJECTION_MESSAGES[reason]
}

/** Read the first bytes of a blob and detect its image format (`null` if unsupported). */
export async function detectFileFormat(file: Blob): Promise<ImageFormat | null> {
  const header = new Uint8Array(await file.slice(0, HEADER_BYTES).arrayBuffer())
  return detectImageFormat(header)
}

async function checkFile(file: File): Promise<RejectionReason | null> {
  if (file.size > MAX_FILE_SIZE) return 'too-large'
  return (await detectFileFormat(file)) ? null : 'unsupported-format'
}

/**
 * Validate files for input: size limit first, then format detected from the
 * file's actual bytes (not its extension). Legal files keep their input order.
 */
export async function validateFiles(files: readonly File[]): Promise<ValidationResult> {
  const accepted: File[] = []
  const rejected: RejectedFile[] = []

  for (const file of files) {
    const reason = await checkFile(file)
    if (reason === null) {
      accepted.push(file)
    } else {
      rejected.push({ file, reason })
    }
  }

  return { accepted, rejected }
}
