// @vitest-environment happy-dom
import { strFromU8, strToU8, unzipSync } from 'fflate'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import {
  ZIP_FILE_NAME,
  downloadAllResults,
  downloadSingleResult,
  triggerBlobDownload,
} from './download'
import type { DownloadableResult } from './download'

interface Clicked {
  href: string
  download: string
}

let clicked: Clicked[]
let createdBlobs: Blob[]
let createdUrls: string[]
let revokedUrls: string[]

beforeEach(() => {
  clicked = []
  createdBlobs = []
  createdUrls = []
  revokedUrls = []

  vi.spyOn(URL, 'createObjectURL').mockImplementation((obj: Blob | MediaSource) => {
    createdBlobs.push(obj as Blob)
    const url = `blob:mock-${createdUrls.length + 1}`
    createdUrls.push(url)
    return url
  })
  vi.spyOn(URL, 'revokeObjectURL').mockImplementation((url: string) => {
    revokedUrls.push(url)
  })
  vi.spyOn(HTMLElement.prototype, 'click').mockImplementation(function (this: HTMLElement) {
    const anchor = this as HTMLAnchorElement
    clicked.push({ href: anchor.href, download: anchor.download })
  })
})

afterEach(() => {
  vi.restoreAllMocks()
  document.body.innerHTML = ''
})

describe('triggerBlobDownload', () => {
  it('clicks a temporary anchor with the download name and revokes the URL', () => {
    const blob = new Blob(['data'])
    triggerBlobDownload(blob, 'report.bin')

    expect(clicked).toEqual([{ href: 'blob:mock-1', download: 'report.bin' }])
    expect(createdBlobs[0]).toBe(blob)
    expect(revokedUrls).toEqual(['blob:mock-1'])
    expect(document.querySelector('a')).toBeNull()
  })
})

describe('downloadSingleResult', () => {
  it('names the file {base}-compressed.{ext} according to the output format', () => {
    downloadSingleResult({
      originalName: 'my.photo.v2.png',
      blob: new Blob(['jpg-bytes']),
      format: 'jpeg',
    })
    expect(clicked.map((item) => item.download)).toEqual(['my.photo.v2-compressed.jpg'])

    downloadSingleResult({
      originalName: 'banner.jpeg',
      blob: new Blob(['webp-bytes']),
      format: 'webp',
    })
    expect(clicked.map((item) => item.download)).toEqual([
      'my.photo.v2-compressed.jpg',
      'banner-compressed.webp',
    ])
  })
})

describe('downloadAllResults', () => {
  it('does nothing when there are no results', async () => {
    await downloadAllResults([])
    expect(clicked).toEqual([])
    expect(createdUrls).toEqual([])
  })

  it('zips all results locally with deduplicated names and downloads compressed-images.zip', async () => {
    const results: DownloadableResult[] = [
      { originalName: 'a/photo.png', blob: new Blob([strToU8('one')]), format: 'png' },
      { originalName: 'b/photo.png', blob: new Blob([strToU8('two')]), format: 'png' },
      { originalName: 'banner.jpeg', blob: new Blob([strToU8('three')]), format: 'webp' },
    ]
    await downloadAllResults(results)

    expect(clicked).toHaveLength(1)
    expect(clicked[0]?.download).toBe(ZIP_FILE_NAME)
    expect(createdBlobs[0]?.type).toBe('application/zip')
    expect(revokedUrls).toEqual(['blob:mock-1'])

    const archive = new Uint8Array(await createdBlobs[0]!.arrayBuffer())
    const entries = unzipSync(archive)
    expect(Object.keys(entries).sort()).toEqual([
      'banner-compressed.webp',
      'photo-compressed-1.png',
      'photo-compressed.png',
    ])
    expect(strFromU8(entries['photo-compressed.png']!)).toBe('one')
    expect(strFromU8(entries['photo-compressed-1.png']!)).toBe('two')
    expect(strFromU8(entries['banner-compressed.webp']!)).toBe('three')
  })
})
