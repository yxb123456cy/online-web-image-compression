import { zip } from 'fflate'

import { dedupeNames } from './naming'

/** One file to place in the zip archive. */
export interface ZipFile {
  name: string
  data: Uint8Array
}

/**
 * Build a zip archive in memory. Duplicate names are renamed
 * (`-1`, `-2`, ... before the extension) so entries never overwrite each other.
 * Uses store-only entries because images are already compressed.
 */
export function createZip(files: readonly ZipFile[]): Promise<Uint8Array<ArrayBuffer>> {
  const names = dedupeNames(files.map((file) => file.name))
  const entries: Record<string, Uint8Array> = {}
  files.forEach((file, index) => {
    entries[names[index] ?? file.name] = file.data
  })
  return new Promise((resolve, reject) => {
    zip(entries, { level: 0 }, (error, data) => {
      if (error) {
        reject(error)
      } else {
        resolve(new Uint8Array(data))
      }
    })
  })
}
