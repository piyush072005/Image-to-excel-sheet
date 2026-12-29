import { test as base, expect } from '@playwright/test'

export { expect }
export const test = base.extend({
  page: async ({ page }, runTest) => {
    if (process.env.TABLECRAFT_URL) {
      page.on('response', response => {
        if (response.status() < 400) return
        const challenge = response.headers()['cf-mitigated'] === 'challenge'
        console.log(challenge ? 'Cloudflare challenge' : 'HTTP error', response.status(), new URL(response.url()).pathname)
      })
      page.on('requestfailed', request => {
        console.log('Request failed', new URL(request.url()).pathname, request.failure()?.errorText)
      })
    }
    await runTest(page)
  },
})
