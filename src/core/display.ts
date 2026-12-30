import type { Savings } from './sizing'

function formatUnit(value: number): string {
  return Math.abs(value) >= 10 ? `${Math.round(value)}` : value.toFixed(1)
}

/** Format a byte count with decimal units, e.g. `512 B`, `1.5 KB`, `300 KB`, `1.0 MB`. */
export function formatBytes(bytes: number): string {
  const abs = Math.abs(bytes)
  if (abs < 1000) return `${Math.round(bytes)} B`
  if (abs < 1_000_000) return `${formatUnit(bytes / 1000)} KB`
  return `${formatUnit(bytes / 1_000_000)} MB`
}

/** Format a percentage with a rounded integer value, e.g. `75%` or `-20%`. */
export function formatPercent(percent: number): string {
  return `${Math.round(percent)}%`
}

/** Format size savings as `节省 75%（750 KB）` or, when the output grew, `增大 20%（20 KB）`. */
export function formatSavings(savings: Savings): string {
  const size = formatBytes(Math.abs(savings.bytes))
  if (savings.bytes >= 0) return `节省 ${formatPercent(savings.percent)}（${size}）`
  return `增大 ${formatPercent(-savings.percent)}（${size}）`
}
