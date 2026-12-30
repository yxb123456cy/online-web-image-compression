import { describe, expect, it } from 'vitest'

import { MAX_FILE_SIZE, rejectionMessage, validateFiles } from './validate'

const JPEG_HEADER = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46])
const PNG_HEADER = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
const WEBP_HEADER = new Uint8Array([
  0x52, 0x49, 0x46, 0x46, 0x24, 0x00, 0x00, 0x00, 0x57, 0x45, 0x42, 0x50, 0x56, 0x50, 0x38,
])
const GIF_HEADER = new Uint8Array([0x47, 0x49, 0x46, 0x38, 0x39, 0x61, 0x01, 0x00])
const BMP_HEADER = new Uint8Array([0x42, 0x4d, 0x36, 0x00, 0x00, 0x00, 0x00, 0x00])

function makeFile(
  name: string,
  content: Uint8Array<ArrayBuffer>,
  type = 'application/octet-stream',
): File {
  return new File([content], name, { type })
}

function sizedFile(name: string, size: number, header: Uint8Array<ArrayBuffer>): File {
  const content = new Uint8Array(size)
  content.set(header)
  return makeFile(name, content)
}

describe('validateFiles', () => {
  it('accepts JPEG, PNG and WebP files', async () => {
    const files = [
      makeFile('photo.jpg', JPEG_HEADER),
      makeFile('graphic.png', PNG_HEADER),
      makeFile('banner.webp', WEBP_HEADER),
    ]
    const result = await validateFiles(files)
    expect(result.accepted).toEqual(files)
    expect(result.rejected).toEqual([])
  })

  it('detects format from content, not the file extension', async () => {
    const result = await validateFiles([
      makeFile('renamed.txt', JPEG_HEADER),
      makeFile('actually-png.jpg', PNG_HEADER),
    ])
    expect(result.accepted.map((f) => f.name)).toEqual(['renamed.txt', 'actually-png.jpg'])
    expect(result.rejected).toEqual([])
  })

  it('rejects files whose content is not a supported image even with image extension', async () => {
    const text = new TextEncoder().encode('this is just text')
    const result = await validateFiles([makeFile('fake.jpg', text, 'image/jpeg')])
    expect(result.accepted).toEqual([])
    expect(result.rejected).toHaveLength(1)
    expect(result.rejected[0]?.file.name).toBe('fake.jpg')
    expect(result.rejected[0]?.reason).toBe('unsupported-format')
  })

  it('rejects GIF, BMP and empty files as unsupported format', async () => {
    const result = await validateFiles([
      makeFile('anim.gif', GIF_HEADER),
      makeFile('legacy.bmp', BMP_HEADER),
      makeFile('empty.png', new Uint8Array([])),
    ])
    expect(result.accepted).toEqual([])
    expect(result.rejected.map((r) => r.reason)).toEqual([
      'unsupported-format',
      'unsupported-format',
      'unsupported-format',
    ])
  })

  it('accepts a file of exactly 50MB', async () => {
    const result = await validateFiles([sizedFile('limit.jpg', MAX_FILE_SIZE, JPEG_HEADER)])
    expect(result.accepted).toHaveLength(1)
    expect(result.rejected).toEqual([])
  })

  it('rejects a file one byte over 50MB and a 60MB file', async () => {
    const result = await validateFiles([
      sizedFile('over.jpg', MAX_FILE_SIZE + 1, JPEG_HEADER),
      sizedFile('huge.jpg', 60 * 1024 * 1024, JPEG_HEADER),
    ])
    expect(result.accepted).toEqual([])
    expect(result.rejected.map((r) => r.file.name)).toEqual(['over.jpg', 'huge.jpg'])
    expect(result.rejected.map((r) => r.reason)).toEqual(['too-large', 'too-large'])
  })

  it('reports size limit before format for oversized unsupported files', async () => {
    const result = await validateFiles([sizedFile('huge.gif', 60 * 1024 * 1024, GIF_HEADER)])
    expect(result.rejected[0]?.reason).toBe('too-large')
  })

  it('partially accepts a mixed batch, preserving order and reporting per-file reasons', async () => {
    const text = new TextEncoder().encode('notes')
    const result = await validateFiles([
      makeFile('one.jpg', JPEG_HEADER),
      makeFile('two.png', PNG_HEADER),
      makeFile('notes.txt', text),
    ])
    expect(result.accepted.map((f) => f.name)).toEqual(['one.jpg', 'two.png'])
    expect(result.rejected).toHaveLength(1)
    expect(result.rejected[0]?.file.name).toBe('notes.txt')
    expect(result.rejected[0]?.reason).toBe('unsupported-format')
  })

  it('returns empty lists for empty input', async () => {
    const result = await validateFiles([])
    expect(result).toEqual({ accepted: [], rejected: [] })
  })
})

describe('rejectionMessage', () => {
  it('returns readable Chinese messages for each reason', () => {
    expect(rejectionMessage('unsupported-format')).toContain('不支持的格式')
    expect(rejectionMessage('too-large')).toContain('50MB')
  })
})
