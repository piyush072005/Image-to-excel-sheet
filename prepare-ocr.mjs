import { mkdirSync, copyFileSync, readdirSync } from 'node:fs'
const target = 'public/ocr'
mkdirSync(target, { recursive: true })
const core = 'node_modules/tesseract.js-core'
for (const file of readdirSync(core)) {
  if (file.endsWith('-lstm.wasm.js')) copyFileSync(core + '/' + file, target + '/' + file)
}
copyFileSync('node_modules/tesseract.js/dist/worker.min.js', target + '/worker.min.js')
copyFileSync('node_modules/@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz', target + '/eng.traineddata.gz')
