import { test, expect } from './live-checks.mjs'

test('private conversion, review, recovery and download', async ({ page, baseURL }, info) => {
  const external = []
  await page.context().route('**/*', route => {
    const url = new URL(route.request().url())
    if (url.protocol.startsWith('http') && url.origin !== new URL(baseURL).origin) {
      external.push(url.origin)
      return route.abort()
    }
    return route.continue()
  })
  page.on('pageerror', e => console.log(e.message))
  await page.goto('/')
  const button = name => page.getByRole('button', {name, exact:true})
  for (const width of [320,390,768,1024]) {
    await page.setViewportSize({ width, height:800 })
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width)
  }
  await button('Convert sample').click()
  await expect(button('Download Excel')).toBeVisible({timeout:60000})
  const cells = page.locator('td input')
  await expect(cells.nth(3)).toHaveValue('Notebook')
  await expect(cells).toHaveCount(15)
  await page.getByText('Next cell to check', { exact:false }).click()
  await expect(cells.first()).toBeFocused()
  await cells.nth(3).fill('00123')
  await cells.nth(4).fill('=1+2')
  await button('Delete row 1').click()
  await button('Undo').click()
  await expect(cells.nth(3)).toHaveValue('00123')
  await button('Use headers as data').click()
  await button('Undo').click()
  page.on('dialog', dialog => dialog.accept())
  await page.locator('input[type=file]').setInputFiles({ name:'bad.png', mimeType:'image/png', buffer: Buffer.from('bad') })
  await expect(page.getByRole('alert')).toBeVisible()
  await expect(cells.nth(3)).toHaveValue('00123')
  for (const width of [320,390,768,1024]) {
    await page.setViewportSize({ width, height:800 })
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width)
  }
  for (const format of ['CSV','Download Excel']) {
    const download = page.waitForEvent('download',{timeout:10000})
    await button(format).click()
    const result = await download
    await result.saveAs(info.outputPath(result.suggestedFilename()))
  }
  expect(external).toEqual([])
})

test('cancel, retry, mobile controls and clipboard denial', async ({ page }) => {
  await page.goto('/')
  await page.setViewportSize({width:390,height:800})
  await page.getByText('Convert sample').click()
  await page.getByRole('button',{name:'Cancel'}).click()
  await expect(page.getByRole('status')).toBeEmpty()
  await page.getByText('Convert sample').click()
  await expect(page.getByText('Review & edit')).toBeVisible({timeout:60000})
  await page.getByRole('button',{name:'Image',exact:true}).click()
  await page.getByLabel('Zoom in').click()
  await expect(page.getByText('125%')).toBeVisible()
  await page.getByRole('button',{name:'Table',exact:true}).click()
  await page.getByLabel('Mark reviewed, row 0, column 1',{exact:true}).click()
  await expect(page.getByText('Next cell to check (2)')).toBeVisible()
  await page.getByText('Clear rows').click()
  await expect(page.getByText('Download Excel')).toBeDisabled()
  await page.getByLabel('Undo').click()
  await expect(page.getByText('Download Excel')).toBeEnabled()
  await page.evaluate(() => Object.defineProperty(navigator, 'clipboard', {value:undefined}))
  await page.getByText('Copy TSV').click()
  await expect(page.getByRole('alert')).toContainText('Clipboard unavailable')
  await page.getByText('Help',{exact:true}).click()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog')).toBeHidden()
})

test('valid JPEG and WebP plus unsupported and oversized input', async ({page}) => {
  await page.goto('/')
  page.on('dialog', dialog => dialog.accept())
  const upload = page.locator('input[type=file]')
  for (const type of ['jpeg','webp']) {
    const data = await page.evaluate(format => {
      const canvas = document.createElement('canvas')
      canvas.width = 600
      canvas.height = 250
      const ctx = canvas.getContext('2d')
      ctx.fillStyle = 'white'
      ctx.fillRect(0,0,600,250)
      ctx.fillStyle = 'black'
      ctx.font = '36px Arial'
      for (const [i,v] of ['Item','Pens','Books'].entries()) {
        ctx.fillText(v,40,60+i*70)
        ctx.fillText(['Units','120','345'][i],350,60+i*70)
      }
      return canvas.toDataURL('image/' + format).split(',')[1]
    }, type)
    const name = 'supplies.' + type
    await upload.setInputFiles({name,mimeType:'image/' + type,buffer:Buffer.from(data,'base64')})
    await expect(page.getByText(name,{exact:true})).toBeVisible({timeout:60000})
    await expect(page.locator('td input').nth(3)).toHaveValue('120')
  }
  for (const file of [
    {name:'bad.tiff', mimeType:'image/tiff',buffer:Buffer.from('bad')},
    {name:'large.png',mimeType:'image/png',buffer:Buffer.alloc(12*1024*1024+1)},
  ]) {
    await upload.setInputFiles(file)
    await expect(page.getByRole('alert')).toContainText('12 MB')
    await page.getByLabel('Dismiss error').click()
    await expect(page.getByText('supplies.webp')).toBeVisible()
  }
})

test('a failed first OCR worker download recovers automatically', async ({page}) => {
  let downloads = 0
  await page.route('**/ocr/worker.min.js', route => {
    downloads++
    return downloads === 1 ? route.abort('failed') : route.continue()
  })
  await page.goto('/')
  await page.getByText('Convert sample').click()
  await expect(page.getByText('Review & edit')).toBeVisible({timeout:60000})
  expect(downloads).toBeGreaterThanOrEqual(2)
  await expect(page.locator('td input').nth(3)).toHaveValue('Notebook')
})
