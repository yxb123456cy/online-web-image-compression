/** Browser APIs required for in-browser image compression. */
export type RequiredCapability = 'createImageBitmap' | 'OffscreenCanvas'

/** Result of checking the required browser capabilities. */
export interface CapabilityReport {
  supported: boolean
  missing: RequiredCapability[]
}

/** Environment to probe; defaults to the current global scope (injectable for tests). */
export interface CapabilityEnvironment {
  createImageBitmap?: unknown
  OffscreenCanvas?: unknown
}

/** Check whether the given environment provides the APIs image compression needs. */
export function checkCapabilities(env: CapabilityEnvironment = globalThis): CapabilityReport {
  const missing: RequiredCapability[] = []
  if (typeof env.createImageBitmap !== 'function') missing.push('createImageBitmap')
  if (typeof env.OffscreenCanvas !== 'function') missing.push('OffscreenCanvas')
  return { supported: missing.length === 0, missing }
}
