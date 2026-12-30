import { describe, expect, it } from 'vitest'

import { formatBytes, formatPercent, formatSavings } from './display'
import { computeSavings } from './sizing'

describe('formatBytes', () => {
  it('formats bytes below 1000 as B', () => {
    expect(formatBytes(0)).toBe('0 B')
    expect(formatBytes(512)).toBe('512 B')
    expect(formatBytes(999)).toBe('999 B')
  })

  it('formats KB with one decimal below 10 and integers from 10 up', () => {
    expect(formatBytes(1000)).toBe('1.0 KB')
    expect(formatBytes(1500)).toBe('1.5 KB')
    expect(formatBytes(20_000)).toBe('20 KB')
    expect(formatBytes(300_000)).toBe('300 KB')
  })

  it('formats MB with one decimal below 10', () => {
    expect(formatBytes(1_000_000)).toBe('1.0 MB')
    expect(formatBytes(2_500_000)).toBe('2.5 MB')
    expect(formatBytes(12_000_000)).toBe('12 MB')
  })
})

describe('formatPercent', () => {
  it('rounds to integer percentages and keeps the sign', () => {
    expect(formatPercent(75)).toBe('75%')
    expect(formatPercent(-20)).toBe('-20%')
    expect(formatPercent(33.333)).toBe('33%')
    expect(formatPercent(0)).toBe('0%')
  })
})

describe('formatSavings', () => {
  it('shows saved percent and bytes when the output is smaller', () => {
    expect(formatSavings(computeSavings(1_000_000, 250_000))).toBe('节省 75%（750 KB）')
  })

  it('shows growth when the output is larger instead of a positive saving', () => {
    expect(formatSavings(computeSavings(100_000, 120_000))).toBe('增大 20%（20 KB）')
  })

  it('shows zero savings for equal sizes', () => {
    expect(formatSavings(computeSavings(5000, 5000))).toBe('节省 0%（0 B）')
  })
})
