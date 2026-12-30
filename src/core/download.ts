import { downloadFileName } from './naming'
import type { ImageFormat } from './types'
import { createZip } from './zip'

/** File name of the zip archive produced by "download all". */
export const ZIP_FILE_NAME = 'compressed-images.zip'

/** A completed result that can be downloaded. */
export interface DownloadableResult {
  originalName: string
  blob: Blob
  format: ImageFormat
}

/** Trigger a browser download for a blob through a temporary, immediately revoked object URL. */
export function triggerBlobDownload(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = fileName
  anchor.rel = 'noopener'
  document.body.appendChild(anchor)
  anchor.click()
  anchor.remove()
  URL.revokeObjectURL(url)
}

/** Download a single compressed result as `{base}-compressed.{ext}`. */
export function downloadSingleResult(result: DownloadableResult): void {
  triggerBlobDownload(result.blob, downloadFileName(result.originalName, result.format))
}

/** Zip all given results entirely in the browser and download `compressed-images.zip`. */
export async function downloadAllResults(results: readonly DownloadableResult[]): Promise<void> {
  if (results.length === 0) return
  const files = await Promise.all(
    results.map(async (result) => ({
      name: downloadFileName(result.originalName, result.format),
      data: new Uint8Array(await result.blob.arrayBuffer()),
    })),
  )
  const zipData = await createZip(files)
  triggerBlobDownload(new Blob([zipData], { type: 'application/zip' }), ZIP_FILE_NAME)
}
