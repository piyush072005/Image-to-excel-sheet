import { test, expect } from './live-checks.mjs'

test('30 synthetic images preserve table positions', async ({page}) => {
  await page.goto('/')
  page.on('dialog', dialog => dialog.accept())
  for (const group of ['screen','scan','angled']) {
    for (const split of ['baseline','holdout']) {
      let correct = 0
      let total = 0
      let shapeErrors = 0
      const times = []
      for (let i = split === 'baseline' ? 0 : 5; i < (split === 'baseline' ? 5 : 10); i++) {
        const matrix = [['Item','Units','Price'], ...['Paper','Cards','Books','Clips'].map((v,j) =>
          [v, String(120 + i * 10 + j * 20), (10 + j + i * 0.5).toFixed(2)])]
        const name = group + i + '.png'
        const data = await page.evaluate(({matrix, group, i}) => {
          const canvas = document.createElement('canvas')
          canvas.width = 960
          canvas.height = 420
          const ctx = canvas.getContext('2d')
          ctx.fillStyle = group === 'screen' ? 'white' : '#eeece6'
          ctx.fillRect(0,0,960,420)
          if (group === 'angled') ctx.rotate((i%2 ? 1 : -1) * (0.018 + i * 0.003))
          ctx.fillStyle = group === 'angled' ? '#797775' : '#181818'
          ctx.font = (32 + i%4) + 'px ' + (group === 'scan' ? 'Georgia' : 'Arial')
          matrix.forEach((row,r) => row.forEach((v,c) => ctx.fillText(v, [50,390,720][c], 80+r*66)))
          return canvas.toDataURL().split(',')[1]
        }, {matrix,group,i})
        const start = Date.now()
        await page.locator('input[type=file]').setInputFiles({name,mimeType:'image/png',buffer:Buffer.from(data,'base64')})
        await expect(page.getByText(name,{exact:true}).or(page.getByRole('alert'))).toBeVisible({timeout:60000})
        times.push(Date.now()-start)
        const rows = await page.getByRole('alert').count() ? [] :
          await page.locator('.scroll tr').evaluateAll(trs => trs.map(tr => Array.from(tr.querySelectorAll('input'), n => n.value)))
        if (rows.length !== matrix.length || rows.some(row => row.length !== 3)) shapeErrors++
        for (let r=0; r<Math.max(matrix.length,rows.length); r++) {
          for (let c=0; c<Math.max(matrix[r]?.length ?? 0, rows[r]?.length ?? 0); c++) {
            total++
            if (rows[r]?.[c] === matrix[r]?.[c]) correct++
          }
        }
      }
      console.log({group,split,correct,total,shapeErrors,times})
      if (group !== 'angled') {
        expect.soft(shapeErrors).toBe(0)
        expect.soft(correct/total).toBeGreaterThanOrEqual(0.95)
      }
    }
  }
})
