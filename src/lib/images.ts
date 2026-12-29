import { imageSize } from 'image-size'

export const formats = ['image/png', 'image/jpeg', 'image/webp']
export const sample = [
  ['Product', 'Units', 'Price'],
  ['Notebook', '120', '15.00'],
  ['Markers', '240', '12.50'],
  ['Folders', '350', '18.00'],
  ['Labels', '480', '10.00'],
]

export function png(canvas: HTMLCanvasElement) {
  return new Promise<Blob>((resolve, reject) => canvas.toBlob(blob => {
    if (blob) resolve(blob)
    else reject(new Error('Image conversion failed. Please try a smaller image.'))
  }))
}

export async function example() {
  const canvas = document.createElement('canvas')
  canvas.width = 960
  canvas.height = 400
  const ctx = canvas.getContext('2d')!
  ctx.fillStyle = 'white'
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.fillStyle = '#171c18'
  ctx.font = '36px Arial'
  sample.forEach((row, i) => row.forEach((value, j) => ctx.fillText(value, [48, 430, 720][j], 64 + i * 68)))
  return new File([await png(canvas)], 'Supplies.png', {type: 'image/png'})
}

export async function prepare(file: File) {
  if (!formats.includes(file.type) || !file.size || file.size > 12 * 1024 * 1024) {
    throw new Error('Choose a PNG, JPEG or WebP image up to 12 MB.')
  }
  const invalid = new Error('Cannot read this image. Try a new PNG, JPEG or WebP.')
  const bytes = new Uint8Array(await file.arrayBuffer())
  let size
  try {
    size = imageSize(bytes)
  } catch {
    throw invalid
  }
  if ((size.type === 'jpg' ? 'image/jpeg' : 'image/' + size.type) !== file.type) throw invalid
  if (size.width * size.height > 24000000 || Math.max(size.width, size.height) > 12000) {
    throw new Error('Crop the table to 24 megapixels or fewer and at most 12,000 pixels per side.')
  }
  const bitmap = await createImageBitmap(file).catch(() => { throw invalid })
  try {
    const scale = Math.min(1, 2400 / Math.max(bitmap.width, bitmap.height))
    const canvas = document.createElement('canvas')
    canvas.width = Math.max(1, Math.round(bitmap.width * scale))
    canvas.height = Math.max(1, Math.round(bitmap.height * scale))
    const ctx = canvas.getContext('2d')!
    ctx.fillStyle = 'white'
    ctx.fillRect(0, 0, canvas.width, canvas.height)
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
    return await png(canvas)
  } finally {
    bitmap.close()
  }
}
