export type ExtractionStage = 'loading' | 'recognizing' | 'grouping'

export type ExtractedTable = {
  original: string[] | null
  columns: string[]
  rows: Record<string, string>[]
  confidence: Record<string, 'high' | 'low'>
}

type OcrWord = {
  text: string
  confidence: number
  bbox: { x0: number; y0: number; x1: number; y1: number }
}

type Line = {
  words: OcrWord[]
  cells: OcrWord[][]
}

const uniqueHeaders = (headers: string[]) => {
  const used = new Set<string>()
  const names = headers.map((header, index) => header.trim() || `Column ${index + 1}`)
  const reserved = new Set(names)
  return names.map((base) => {
    let name = base
    let suffix = 2
    while (used.has(name) || (name !== base && reserved.has(name))) {
      name = `${base} ${suffix++}`
    }
    used.add(name)
    return name
  })
}

// Estimate a small page tilt from repeated, widely spaced word pairs.
// Bound the sample so large pages do not incur quadratic work.
function straighten(words: OcrWord[]) {
  const sample = words.slice(0, 160)
  const slopes: number[] = []
  for (const [i, { bbox: a }] of sample.entries()) {
    for (const { bbox: b } of sample.slice(i + 1)) {
      const dx = (b.x0 + b.x1 - a.x0 - a.x1) / 2
      if (Math.abs(dx) < 10 * (a.y1 - a.y0)) continue
      const slope = (b.y1 - a.y1) / dx
      if (Math.abs(slope) <= 0.06) slopes.push(slope)
    }
  }
  if (slopes.length < 4) return words
  slopes.sort((a, b) => a - b)
  const median = slopes[Math.floor(slopes.length / 2)]
  if (Math.abs(median) < 0.01) return words
  return words.map(({ bbox, ...word }) => {
    const offset = median * (bbox.x0 + bbox.x1) / 2
    return { ...word, bbox: { ...bbox, y0: bbox.y0 - offset, y1: bbox.y1 - offset } }
  })
}

const groupWordsIntoLines = (words: OcrWord[]) => {
  const sorted = [...words].sort((first, second) => first.bbox.y0 - second.bbox.y0 || first.bbox.x0 - second.bbox.x0)
  const averageHeight = sorted.reduce((total, word) => total + word.bbox.y1 - word.bbox.y0, 0) / Math.max(sorted.length, 1)
  const tolerance = Math.max(8, averageHeight * 0.65)
  const lines: OcrWord[][] = []

  for (const word of sorted) {
    const center = (word.bbox.y0 + word.bbox.y1) / 2
    let line: OcrWord[] | undefined
    for (let index = lines.length - 1; index >= 0; index -= 1) {
      const candidate = lines[index]
      const candidateCenter = candidate.reduce((total, item) => total + (item.bbox.y0 + item.bbox.y1) / 2, 0) / candidate.length
      if (Math.abs(candidateCenter - center) <= tolerance) {
        line = candidate
        break
      }
      if (candidateCenter < center - tolerance) break
    }
    if (line) line.push(word)
    else lines.push([word])
  }

  return lines
    .map((wordsInLine) => wordsInLine.sort((first, second) => first.bbox.x0 - second.bbox.x0))
    .sort((first, second) => first[0].bbox.y0 - second[0].bbox.y0)
}

const splitLineIntoCells = (words: OcrWord[]) => {
  if (words.length < 2) return [words]
  const heights = words.map((word) => word.bbox.y1 - word.bbox.y0)
  const averageHeight = heights.reduce((total, height) => total + height, 0) / heights.length
  const gapThreshold = Math.max(22, averageHeight * 1.65)
  const cells: OcrWord[][] = [[words[0]]]

  for (const word of words.slice(1)) {
    const previous = cells.at(-1)?.at(-1) ?? word
    const gap = word.bbox.x0 - previous.bbox.x1
    if (gap > gapThreshold) cells.push([word])
    else cells.at(-1)?.push(word)
  }
  return cells
}

const lineToCells = (words: OcrWord[]): Line => ({ words, cells: splitLineIntoCells(words) })

const cellPosition = (cell: OcrWord[]) => cell[0]?.bbox.x0 ?? 0

const columnAnchorsFor = (lines: Line[], columnCount: number, hasHeader: boolean) => {
  const referenceLine = hasHeader && lines[0].cells.length === columnCount
    ? lines[0]
    : lines.reduce((current, line) => line.cells.length > current.cells.length ? line : current, lines[0])
  const referenceAnchors = referenceLine.cells.map(cellPosition).sort((first, second) => first - second)
  if (referenceAnchors.length === columnCount) return referenceAnchors

  const allPositions = lines.flatMap((line) => line.cells.map(cellPosition)).sort((first, second) => first - second)
  return Array.from({ length: columnCount }, (_, index) => {
    const position = Math.round(index * (allPositions.length - 1) / Math.max(columnCount - 1, 1))
    return allPositions[position] ?? referenceAnchors[index] ?? 0
  })
}

const alignCellsToColumns = (cells: OcrWord[][], anchors: number[]) => {
  const usedColumns = new Set<number>()
  return cells.map((cell) => {
    const position = cellPosition(cell)
    let columnIndex = -1
    let distance = Infinity
    for (const [index, anchor] of anchors.entries()) {
      const gap = Math.abs(anchor - position)
      if (!usedColumns.has(index) && gap < distance) {
        columnIndex = index
        distance = gap
      }
    }
    usedColumns.add(columnIndex)
    return { cell, columnIndex }
  })
}

// Load the runtime in the page so a failed worker subrequest cannot hang initialization.
const runtime = new Map<string, ArrayBuffer>()

async function runtimeFile(name: string, signal: AbortSignal) {
  const cached = runtime.get(name)
  if (cached) return cached
  const response = await fetch('/ocr/' + name, { signal })
  if (!response.ok || response.headers.get('content-type')?.includes('text/html')) {
    throw new Error('OCR download unavailable')
  }
  const data = await response.arrayBuffer()
  if (!data.byteLength) throw new Error('Empty OCR download')
  runtime.set(name, data)
  return data
}

export async function extractTableFromImage(
  file: Blob, progress: (stage: ExtractionStage, percent: number) => void, signal: AbortSignal,
) {
  signal.throwIfAborted()
  let workerUrl = ''
  let worker: import('tesseract.js').Worker | undefined
  let fail!: (reason: unknown) => void
  const stopped = new Promise<never>((_, reject) => { fail = reject })
  const cancel = () => fail(signal.reason)
  signal.addEventListener('abort', cancel)
  try {
    for (let attempt = 0; attempt < 3; attempt++) {
      signal.throwIfAborted()
      progress('loading', attempt)
      let abandoned = false
      let rejectLoad!: (reason: unknown) => void
      const failed = new Promise<never>((_, reject) => { rejectLoad = reject })
      const attemptController = new AbortController()
      const downloadSignal = AbortSignal.any([signal, attemptController.signal])
      const timer = setTimeout(() => {
        attemptController.abort()
        rejectLoad(new Error('OCR startup timed out'))
      }, 18000)
      try {
        const loading = Promise.all([
          import('tesseract.js'),
          runtimeFile('worker.min.js', downloadSignal),
          runtimeFile('tesseract-core-lstm.wasm.js', downloadSignal),
        ]).then(([{ createWorker }, script, core]) => {
          signal.throwIfAborted()
          if (abandoned) throw new Error('Expired OCR startup')
          const bundle = new Blob([core, '\n;\n', script], { type: 'application/javascript' })
          workerUrl = URL.createObjectURL(bundle)
          return createWorker('eng', 1, {
            workerPath: workerUrl, langPath: location.origin + '/ocr',
            workerBlobURL: false,
            errorHandler: error => {
              if (abandoned) return
              if (worker) fail(error)
              else rejectLoad(error)
            },
            logger(message) {
              if (!abandoned && !signal.aborted && message.status === 'recognizing text') {
                progress('recognizing', Math.round(message.progress * 100))
              }
            },
          })
        }).then(instance => {
          if (abandoned) void instance.terminate()
          return instance
        })
        worker = await Promise.race([loading, failed, stopped])
        break
      } catch {
        abandoned = true
        signal.throwIfAborted()
        if (attempt === 2) throw new Error('English OCR could not load. Check the connection and retry.')
      } finally {
        clearTimeout(timer)
        attemptController.abort()
        if (workerUrl) URL.revokeObjectURL(workerUrl)
      }
    }
    if (!worker) throw new Error('OCR unavailable')
    signal.throwIfAborted()
    progress('recognizing', 0)
    const result = await Promise.race([worker.recognize(file, {}, { blocks: true }), stopped])
    progress('grouping', 100)
    const words = (result.data.blocks ?? []).flatMap(block => block.paragraphs)
      .flatMap(paragraph => paragraph.lines).flatMap(line => line.words)
      .map(word => ({ ...word, text: word.text.trim() })).filter(word => word.text)
    return tableFromWords(words)
  } finally {
    signal.removeEventListener('abort', cancel)
    await worker?.terminate()
  }
}

export function tableFromWords(words: OcrWord[]): ExtractedTable {
  if (!words.length) throw new Error('No readable text was found in this image.')

  const tableLines = groupWordsIntoLines(straighten(words)).map(lineToCells)
  const columnCount = Math.max(...tableLines.map((line) => line.cells.length), 1)
  const hasHeader = tableLines.length > 1 && tableLines[0].cells.length >= 2 && tableLines[0].words.some(word => /[a-z]/i.test(word.text))
  const columnAnchors = columnAnchorsFor(tableLines, columnCount, hasHeader)
  const headerCells = hasHeader ? alignCellsToColumns(tableLines[0].cells, columnAnchors) : []
  const headers = uniqueHeaders(Array.from({ length: columnCount }, (_, index) => {
    const headerCell = headerCells.find((entry) => entry.columnIndex === index)?.cell
    return headerCell?.map((word) => word.text).join(' ') ?? `Column ${index + 1}`
  }))
  const dataLines = hasHeader ? tableLines.slice(1) : tableLines
  const rows: Record<string, string>[] = []
  const confidence: Record<string, 'high' | 'low'> = {}

  dataLines.forEach((line, rowIndex) => {
    const row = Object.fromEntries(headers.map((header) => [header, '']))
    alignCellsToColumns(line.cells, columnAnchors).forEach(({ cell, columnIndex }) => {
      if (columnIndex >= headers.length) return
      const text = cell.map((word) => word.text).join(' ')
      row[headers[columnIndex]] = text
      const uncertain = cell.some(word => word.confidence < 72) || line.cells.length !== columnCount
      confidence[`${rowIndex}-${headers[columnIndex]}`] = uncertain ? 'low' : 'high'
    })
    if (Object.values(row).some(Boolean)) rows.push(row)
  })

  if (!rows.length) throw new Error('No table rows could be detected. Try a clearer, front-facing image.')
  const original = headerCells.length ? headers.map((_, i) => headerCells.find(c => c.columnIndex === i)?.cell.map(w => w.text).join(' ') ?? '') : null
  return { columns: headers, rows, confidence, original }
}
