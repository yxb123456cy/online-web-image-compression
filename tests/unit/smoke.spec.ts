import { describe, expect, it } from 'vitest'

// Placeholder test proving the Vitest setup works; real core tests arrive with tasks 2.x.
const clamp = (value: number, min: number, max: number) => Math.min(Math.max(value, min), max)

describe('vitest setup', () => {
  it('runs pure function tests', () => {
    expect(clamp(5, 1, 4)).toBe(4)
    expect(clamp(0, 1, 4)).toBe(1)
    expect(clamp(3, 1, 4)).toBe(3)
  })
})
