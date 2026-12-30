import { describe, expect, it } from 'vitest'

import { checkCapabilities } from './capabilities'

const available = { createImageBitmap: () => {}, OffscreenCanvas: class {} }

describe('checkCapabilities', () => {
  it('reports supported when both APIs are functions', () => {
    expect(checkCapabilities(available)).toEqual({ supported: true, missing: [] })
  })

  it('reports OffscreenCanvas missing', () => {
    expect(checkCapabilities({ createImageBitmap: () => {} })).toEqual({
      supported: false,
      missing: ['OffscreenCanvas'],
    })
  })

  it('reports createImageBitmap missing', () => {
    expect(checkCapabilities({ OffscreenCanvas: class {} })).toEqual({
      supported: false,
      missing: ['createImageBitmap'],
    })
  })

  it('reports both missing for an empty environment', () => {
    const report = checkCapabilities({})
    expect(report.supported).toBe(false)
    expect(report.missing).toEqual(['createImageBitmap', 'OffscreenCanvas'])
  })

  it('treats non-function values as missing', () => {
    const report = checkCapabilities({ createImageBitmap: null, OffscreenCanvas: 'nope' })
    expect(report.supported).toBe(false)
    expect(report.missing).toEqual(['createImageBitmap', 'OffscreenCanvas'])
  })
})
