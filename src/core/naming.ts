import { extensionForFormat } from './format'
import type { ImageFormat } from './types'

function splitExtension(fileName: string): { stem: string; ext: string } {
  const dot = fileName.lastIndexOf('.')
  if (dot <= 0) return { stem: fileName, ext: '' }
  return { stem: fileName.slice(0, dot), ext: fileName.slice(dot) }
}

/** Base file name: no directory prefix, no last extension (`my.photo.v2.png` -> `my.photo.v2`). */
export function nameBase(originalName: string): string {
  const fileName = originalName.split(/[\\/]/).pop() || originalName
  return splitExtension(fileName).stem
}

/** Download file name for a compressed result: `{base}-compressed.{ext}`. */
export function downloadFileName(originalName: string, format: ImageFormat): string {
  return `${nameBase(originalName)}-compressed.${extensionForFormat(format)}`
}

/**
 * Make file names unique within a zip archive: later duplicates get `-1`,
 * `-2`, ... inserted before the extension, skipping any name already taken.
 */
export function dedupeNames(names: readonly string[]): string[] {
  const used = new Set<string>()
  return names.map((name) => {
    if (!used.has(name)) {
      used.add(name)
      return name
    }
    const { stem, ext } = splitExtension(name)
    let suffix = 1
    let candidate = `${stem}-${suffix}${ext}`
    while (used.has(candidate)) {
      suffix += 1
      candidate = `${stem}-${suffix}${ext}`
    }
    used.add(candidate)
    return candidate
  })
}
