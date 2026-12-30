import { describe, expect, it } from 'vitest'

import {
  detectImageFormat,
  extensionForFormat,
  formatLabel,
  mimeTypeForFormat,
  resolveOutputFormat,
} from './format'

const jpegBytes = () => new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10])
const pngBytes = () =>
  new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00])
const webpBytes = () =>
  new Uint8Array([
    0x52, 0x49, 0x46, 0x46, 0x24, 0x00, 0x00, 0x00, 0x57, 0x45, 0x42, 0x50, 0x56, 0x50, 0x38,
  ])

describe('detectImageFormat', () => {
  it('detects JPEG, PNG and WebP from magic bytes', () => {
    expect(detectImageFormat(jpegBytes())).toBe('jpeg')
    expect(detectImageFormat(pngBytes())).toBe('png')
    expect(detectImageFormat(webpBytes())).toBe('webp')
  })

  it('returns null for unsupported or non-image content', () => {
    const gif = new Uint8Array([0x47, 0x49, 0x46, 0x38, 0x39, 0x61])
    const text = new TextEncoder().encode('hello, not an image')
    expect(detectImageFormat(gif)).toBeNull()
    expect(detectImageFormat(text)).toBeNull()
  })

  it('does not rely on filename-like text in the content', () => {
    const mislabeled = new TextEncoder().encode('photo.jpg')
    expect(detectImageFormat(mislabeled)).toBeNull()
  })

  it('requires both RIFF and WEBP markers for WebP', () => {
    const riffOnly = new Uint8Array([0x52, 0x49, 0x46, 0x46, 0x00, 0x00, 0x00, 0x00, 0x41, 0x56, 0x49, 0x20])
    expect(detectImageFormat(riffOnly)).toBeNull()
    const webpOnly = new Uint8Array([0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x57, 0x45, 0x42, 0x50])
    expect(detectImageFormat(webpOnly)).toBeNull()
  })

  it('handles truncated input without throwing', () => {
    expect(detectImageFormat(new Uint8Array([]))).toBeNull()
    expect(detectImageFormat(new Uint8Array([0xff, 0xd8]))).toBeNull()
    expect(detectImageFormat(new Uint8Array([0x52, 0x49, 0x46, 0x46]))).toBeNull()
  })
})

describe('format metadata', () => {
  it('maps formats to MIME types', () => {
    expect(mimeTypeForFormat('jpeg')).toBe('image/jpeg')
    expect(mimeTypeForFormat('png')).toBe('image/png')
    expect(mimeTypeForFormat('webp')).toBe('image/webp')
  })

  it('maps formats to file extensions', () => {
    expect(extensionForFormat('jpeg')).toBe('jpg')
    expect(extensionForFormat('png')).toBe('png')
    expect(extensionForFormat('webp')).toBe('webp')
  })

  it('maps formats to display labels', () => {
    expect(formatLabel('jpeg')).toBe('JPEG')
    expect(formatLabel('png')).toBe('PNG')
    expect(formatLabel('webp')).toBe('WebP')
  })
})

describe('resolveOutputFormat', () => {
  it('keeps the input format when output is original', () => {
    expect(resolveOutputFormat('original', 'webp')).toBe('webp')
    expect(resolveOutputFormat('original', 'jpeg')).toBe('jpeg')
  })

  it('uses the chosen output format otherwise', () => {
    expect(resolveOutputFormat('png', 'jpeg')).toBe('png')
    expect(resolveOutputFormat('webp', 'png')).toBe('webp')
    expect(resolveOutputFormat('jpeg', 'png')).toBe('jpeg')
  })
})
