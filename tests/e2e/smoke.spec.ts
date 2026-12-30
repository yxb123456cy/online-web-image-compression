import { expect, test } from '@playwright/test'

test('homepage mounts the app', async ({ page }) => {
  await page.goto('/')
  await expect(page.locator('#app')).toBeVisible()
  await expect(page.locator('#app')).not.toBeEmpty()
})
