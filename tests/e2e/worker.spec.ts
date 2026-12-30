import { expect, test } from '@playwright/test'

test.describe('compression worker protocol', () => {
  test('returns a result for valid input and a readable failure for corrupt input', async ({
    page,
  }) => {
    const pageErrors: string[] = []
    page.on('pageerror', (error) => pageErrors.push(error.message))
    await page.goto('/')

    const outcome = await page.evaluate(async () => {
      const worker = new Worker('/src/core/worker/compressor.worker.ts', { type: 'module' })
      const settings = { format: 'webp', quality: 70, maxWidth: 60, maxHeight: null }

      const canvas = new OffscreenCanvas(120, 80)
      const context = canvas.getContext('2d')!
      context.fillStyle = '#ff8800'
      context.fillRect(0, 0, 120, 80)
      const good = await canvas.convertToBlob({ type: 'image/png' })
      const corrupt = new Blob([new Uint8Array([1, 2, 3, 4, 5])], { type: 'image/jpeg' })

      const waitFor = (taskId: string) =>
        new Promise<Record<string, unknown>>((resolve) => {
          const onMessage = (event: MessageEvent) => {
            const data = event.data as Record<string, unknown>
            if (data.taskId === taskId) {
              worker.removeEventListener('message', onMessage)
              resolve(data)
            }
          }
          worker.addEventListener('message', onMessage)
        })

      const okPromise = waitFor('ok-task')
      worker.postMessage({ taskId: 'ok-task', generation: 1, data: good, inputFormat: 'png', settings })
      const okResponse = await okPromise

      const failPromise = waitFor('bad-task')
      worker.postMessage({
        taskId: 'bad-task',
        generation: 2,
        data: corrupt,
        inputFormat: 'jpeg',
        settings,
      })
      const failResponse = await failPromise

      worker.terminate()

      const okResult = okResponse.result as {
        format: string
        width: number
        height: number
        size: number
        blob: Blob
      }
      return {
        ok: {
          taskId: okResponse.taskId,
          generation: okResponse.generation,
          success: okResponse.ok,
          format: okResult.format,
          width: okResult.width,
          height: okResult.height,
          size: okResult.size,
          blobType: okResult.blob.type,
        },
        fail: failResponse,
      }
    })

    expect(outcome.ok).toMatchObject({
      taskId: 'ok-task',
      generation: 1,
      success: true,
      format: 'webp',
      width: 60,
      height: 40,
      blobType: 'image/webp',
    })
    expect(outcome.ok.size).toBeGreaterThan(0)

    expect(outcome.fail).toMatchObject({ taskId: 'bad-task', generation: 2, ok: false })
    expect(String(outcome.fail.error)).toContain('无法解码图片')
    expect(pageErrors).toEqual([])
  })
})
