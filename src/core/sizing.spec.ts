import { describe, expect, it } from 'vitest'

import { computeSavings, computeTargetSize } from './sizing'

describe('computeTargetSize', () => {
  it('scales down proportionally when width exceeds maxWidth', () => {
    expect(computeTargetSize(4000, 2000, { maxWidth: 1920, maxHeight: null })).toEqual({
      width: 1920,
      height: 960,
    })
  })

  it('scales down proportionally when height exceeds maxHeight', () => {
    expect(computeTargetSize(2000, 4000, { maxWidth: null, maxHeight: 1920 })).toEqual({
      width: 960,
      height: 1920,
    })
  })

  it('uses the stricter constraint when both limits are set', () => {
    expect(computeTargetSize(4000, 3000, { maxWidth: 1920, maxHeight: 1920 })).toEqual({
      width: 1920,
      height: 1440,
    })
    expect(computeTargetSize(4000, 3000, { maxWidth: 3000, maxHeight: 1000 })).toEqual({
      width: 1333,
      height: 1000,
    })
  })

  it('never upscales when the image already fits', () => {
    expect(computeTargetSize(800, 600, { maxWidth: 1920, maxHeight: 1920 })).toEqual({
      width: 800,
      height: 600,
    })
  })

  it('keeps the original size when no limits are set', () => {
    expect(computeTargetSize(1234, 5678, { maxWidth: null, maxHeight: null })).toEqual({
      width: 1234,
      height: 5678,
    })
  })

  it('rounds non-integer results to whole pixels', () => {
    expect(computeTargetSize(1000, 333, { maxWidth: 500, maxHeight: null })).toEqual({
      width: 500,
      height: 167,
    })
  })

  it('keeps each side at least 1px', () => {
    expect(computeTargetSize(10000, 10, { maxWidth: 10, maxHeight: null })).toEqual({
      width: 10,
      height: 1,
    })
  })
})

describe('computeSavings', () => {
  it('reports positive savings as bytes and percent', () => {
    expect(computeSavings(1_000_000, 250_000)).toEqual({ bytes: 750_000, percent: 75 })
  })

  it('reports negative savings when the output grows', () => {
    const savings = computeSavings(100_000, 120_000)
    expect(savings.bytes).toBe(-20_000)
    expect(savings.percent).toBeCloseTo(-20)
  })

  it('reports zero savings for identical sizes', () => {
    expect(computeSavings(5000, 5000)).toEqual({ bytes: 0, percent: 0 })
  })

  it('returns zero percent when the original size is zero', () => {
    expect(computeSavings(0, 100)).toEqual({ bytes: -100, percent: 0 })
  })
})
