import { describe, expect, it } from 'vitest'

import { dedupeNames, downloadFileName } from './naming'

describe('downloadFileName', () => {
  it('uses -compressed with the output extension mapping', () => {
    expect(downloadFileName('photo.png', 'jpeg')).toBe('photo-compressed.jpg')
    expect(downloadFileName('banner.jpeg', 'webp')).toBe('banner-compressed.webp')
    expect(downloadFileName('graphic.webp', 'png')).toBe('graphic-compressed.png')
  })

  it('keeps dots inside the base name and drops only the last extension', () => {
    expect(downloadFileName('my.photo.v2.png', 'webp')).toBe('my.photo.v2-compressed.webp')
  })

  it('handles names without an extension', () => {
    expect(downloadFileName('photo', 'png')).toBe('photo-compressed.png')
  })

  it('strips directory prefixes from the original name', () => {
    expect(downloadFileName('a/photo.png', 'png')).toBe('photo-compressed.png')
    expect(downloadFileName('b\\photo.png', 'png')).toBe('photo-compressed.png')
  })
})

describe('dedupeNames', () => {
  it('leaves unique names untouched', () => {
    expect(dedupeNames(['a.png', 'b.png', 'c.png'])).toEqual(['a.png', 'b.png', 'c.png'])
  })

  it('appends -1, -2 for repeated duplicates', () => {
    expect(dedupeNames(['x.png', 'x.png', 'x.png'])).toEqual(['x.png', 'x-1.png', 'x-2.png'])
  })

  it('skips suffixes that are already taken by literal names', () => {
    expect(dedupeNames(['a-1.png', 'a.png', 'a.png'])).toEqual(['a-1.png', 'a.png', 'a-2.png'])
  })

  it('renames a literal name that collides with an earlier duplicate', () => {
    expect(dedupeNames(['a.png', 'a.png', 'a-1.png'])).toEqual(['a.png', 'a-1.png', 'a-1-1.png'])
  })

  it('inserts the suffix before the last extension for multi-dot names', () => {
    expect(dedupeNames(['my.photo-compressed.png', 'my.photo-compressed.png'])).toEqual([
      'my.photo-compressed.png',
      'my.photo-compressed-1.png',
    ])
  })

  it('handles names without an extension', () => {
    expect(dedupeNames(['file', 'file'])).toEqual(['file', 'file-1'])
  })

  it('handles the two-directory same-name scenario', () => {
    const names = [
      downloadFileName('a/photo.png', 'png'),
      downloadFileName('b/photo.png', 'png'),
    ]
    expect(dedupeNames(names)).toEqual(['photo-compressed.png', 'photo-compressed-1.png'])
  })
})
