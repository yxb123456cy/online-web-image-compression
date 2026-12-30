import { expect, test } from '@playwright/test'

test.describe('workspace flow (real browser)', () => {
  test('drop an image, compress it and show the comparison viewer', async ({ page }) => {
    await page.goto('/')
    await expect(page.getByRole('heading', { name: '在线图片压缩' })).toBeVisible()
    await expect(page.getByTestId('privacy-notice')).toBeVisible()
    await expect(page.getByTestId('privacy-notice')).toContainText('不会上传到服务器')

    // Generate a PNG in the page and drop it onto the drop zone as a real DragEvent.
    await page.evaluate(async () => {
      const canvas = new OffscreenCanvas(160, 120)
      const context = canvas.getContext('2d')!
      context.fillStyle = '#3366cc'
      context.fillRect(0, 0, 160, 120)
      const blob = await canvas.convertToBlob({ type: 'image/png' })
      const file = new File([blob], 'sample.png', { type: 'image/png' })
      const dataTransfer = new DataTransfer()
      dataTransfer.items.add(file)
      const zone = document.querySelector('[data-testid="dropzone"]')!
      zone.dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer }))
    })

    const item = page.getByTestId('task-item')
    await expect(item).toHaveCount(1)
    await expect(item.getByTestId('task-status')).toHaveText('已完成', { timeout: 30_000 })

    await expect(page.getByTestId('task-summary')).toBeVisible()
    await expect(page.getByTestId('output-dimensions')).toHaveText('160x120')
    await expect(page.getByTestId('output-format')).toHaveText('PNG')
    await expect(page.getByTestId('compare-viewer')).toBeVisible()
    await expect(page.getByTestId('compare-title')).toHaveText('sample.png')
    await expect(page.getByTestId('original-image')).toBeVisible()
    await expect(page.getByTestId('result-image')).toBeVisible()

    await page.getByTestId('mode-slider').click()
    await expect(page.getByTestId('slider-view')).toBeVisible()
    await page.getByTestId('compare-slider').fill('80')
    await expect(page.getByTestId('slider-result-layer')).toHaveAttribute(
      'style',
      /clip-path: inset\(0px 20% 0px 0px\)/,
    )
  })
})
