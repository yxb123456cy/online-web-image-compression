import { expect, test } from '@playwright/test'

test.describe('image processing engine (real browser)', () => {
  test('processes JPEG, PNG and WebP inputs with resize and original format', async ({ page }) => {
    await page.goto('/')
    const results = await page.evaluate(async () => {
      const mod = await new Function('return import("/src/core/engine.ts")')()
      const engine = mod as {
        processImage: (
          source: Blob,
          inputFormat: string,
          settings: unknown,
        ) => Promise<{ blob: Blob; size: number; width: number; height: number; format: string }>
      }
      const makeBlob = async (type: string, width: number, height: number) => {
        const canvas = new OffscreenCanvas(width, height)
        const context = canvas.getContext('2d')!
        const gradient = context.createLinearGradient(0, 0, width, height)
        gradient.addColorStop(0, '#3366cc')
        gradient.addColorStop(1, '#cc3366')
        context.fillStyle = gradient
        context.fillRect(0, 0, width, height)
        return canvas.convertToBlob({ type, quality: 0.9 })
      }
      const settings = { format: 'original', quality: 80, maxWidth: 200, maxHeight: null }
      const outputs: Array<{
        inputFormat: string
        outputFormat: string
        width: number
        height: number
        size: number
        blobType: string
        inputSize: number
      }> = []
      for (const [type, inputFormat] of [
        ['image/jpeg', 'jpeg'],
        ['image/png', 'png'],
        ['image/webp', 'webp'],
      ] as const) {
        const source = await makeBlob(type, 400, 200)
        const result = await engine.processImage(source, inputFormat, settings)
        outputs.push({
          inputFormat,
          outputFormat: result.format,
          width: result.width,
          height: result.height,
          size: result.size,
          blobType: result.blob.type,
          inputSize: source.size,
        })
      }
      return outputs
    })

    const expectedTypes: Record<string, string> = {
      jpeg: 'image/jpeg',
      png: 'image/png',
      webp: 'image/webp',
    }
    for (const result of results) {
      expect(result.outputFormat).toBe(result.inputFormat)
      expect(result.blobType).toBe(expectedTypes[result.inputFormat])
      expect(result.width).toBe(200)
      expect(result.height).toBe(100)
      expect(result.size).toBeGreaterThan(0)
    }
  })

  test('converts formats and leaves dimensions unchanged when no limits are set', async ({ page }) => {
    await page.goto('/')
    const result = await page.evaluate(async () => {
      const mod = await new Function('return import("/src/core/engine.ts")')()
      const engine = mod as {
        processImage: (
          source: Blob,
          inputFormat: string,
          settings: unknown,
        ) => Promise<{ blob: Blob; size: number; width: number; height: number; format: string }>
      }
      const canvas = new OffscreenCanvas(320, 240)
      const context = canvas.getContext('2d')!
      context.fillStyle = '#22aa66'
      context.fillRect(0, 0, 320, 240)
      const source = await canvas.convertToBlob({ type: 'image/png' })
      const png = await engine.processImage(source, 'png', {
        format: 'webp',
        quality: 60,
        maxWidth: null,
        maxHeight: null,
      })
      const jpg = await engine.processImage(source, 'png', {
        format: 'jpeg',
        quality: 60,
        maxWidth: null,
        maxHeight: null,
      })
      return {
        png: { format: png.format, type: png.blob.type, width: png.width, height: png.height, size: png.size },
        jpg: { format: jpg.format, type: jpg.blob.type, width: jpg.width, height: jpg.height, size: jpg.size },
      }
    })

    expect(result.png).toMatchObject({ format: 'webp', type: 'image/webp', width: 320, height: 240 })
    expect(result.jpg).toMatchObject({ format: 'jpeg', type: 'image/jpeg', width: 320, height: 240 })
    expect(result.png.size).toBeGreaterThan(0)
    expect(result.jpg.size).toBeGreaterThan(0)
  })
})
