export type ExtractionStage = 'loading' | 'recognizing' | 'grouping'

export type ExtractedTable = {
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

const MIN_WORD_CONFIDENCE = 18

type OcrWorker = {
  recognize: (image: File | Blob, options?: object, output?: object) => Promise<{ data: { blocks?: OcrBlock[] } }>
  terminate: () => Promise<void>
}

type OcrBlock = {
  paragraphs: Array<{
    lines: Array<{
      words: OcrWord[]
    }>
  }>
}

let ocrWorker: OcrWorker | null = null
let ocrWorkerPromise: Promise<OcrWorker> | null = null
let extractionQueue: Promise<void> = Promise.resolve()

const getOcrWorker = (onProgress: (stage: ExtractionStage, progress: number) => void) => {
  if (!ocrWorkerPromise) {
    ocrWorkerPromise = import('tesseract.js').then(({ createWorker }) =>
      createWorker('eng', 1, {
        logger: (message) => {
          if (message.status === 'loading language' || message.status === 'initializing api') {
            onProgress('loading', Math.round((message.progress ?? 0) * 100))
          } else if (message.status === 'recognizing text') {
            onProgress('recognizing', Math.round((message.progress ?? 0) * 100))
          }
        },
      }),
    ).then((worker) => {
      ocrWorker = worker as unknown as OcrWorker
      return ocrWorker
    }).catch((error) => {
      ocrWorkerPromise = null
      throw error
    })
  }
  return ocrWorkerPromise
}

const checkCancelled = (signal?: AbortSignal) => {
  if (signal?.aborted) throw new DOMException('Extraction cancelled', 'AbortError')
}

const uniqueHeaders = (headers: string[]) => {
  const used = new Map<string, number>()
  return headers.map((header, index) => {
    const trimmed = header.trim()
    const normalized = trimmed.toLowerCase().replace(/[^a-z]/g, '')
    const base = normalized === 'ay' || normalized === 'qty' || normalized === 'quantity'
      ? 'Qty'
      : trimmed || `Column ${index + 1}`
    const count = used.get(base) ?? 0
    used.set(base, count + 1)
    return count ? `${base} ${count + 1}` : base
  })
}

const numericValue = (value: string) => {
  const parsed = Number(value.replace(/[^\d.-]/g, ''))
  return Number.isFinite(parsed) ? parsed : null
}

const correctReversedQuantityAndPrice = (
  headers: string[],
  rows: Record<string, string>[],
  confidence: Record<string, 'high' | 'low'>,
) => {
  const quantityColumn = headers.find((header) => /^(qty|quantity)$/i.test(header))
  const priceColumn = headers.find((header) => /price|amount|cost|rate/i.test(header))
  if (!quantityColumn || !priceColumn) return

  const candidateRows = rows.filter((row) => !/^(total|subtotal|sub-total)$/i.test(row[headers[0]]?.trim() ?? ''))
  const quantityValues = candidateRows.map((row) => numericValue(row[quantityColumn])).filter((value): value is number => value !== null)
  const priceValues = candidateRows.map((row) => numericValue(row[priceColumn])).filter((value): value is number => value !== null)
  if (quantityValues.length < 2 || priceValues.length < 2) return

  const median = (values: number[]) => [...values].sort((first, second) => first - second)[Math.floor(values.length / 2)]
  if (median(quantityValues) <= median(priceValues) * 3) return

  rows.forEach((row, rowIndex) => {
    if (/^(total|subtotal|sub-total)$/i.test(row[headers[0]]?.trim() ?? '')) return
    const quantity = row[quantityColumn]
    row[quantityColumn] = row[priceColumn]
    row[priceColumn] = quantity
    const quantityConfidence = confidence[`${rowIndex}-${quantityColumn}`]
    confidence[`${rowIndex}-${quantityColumn}`] = confidence[`${rowIndex}-${priceColumn}`] ?? 'low'
    confidence[`${rowIndex}-${priceColumn}`] = quantityConfidence ?? 'low'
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
    const columnIndex = anchors.reduce((closest, anchor, index) => {
      if (usedColumns.has(index)) return closest
        return Math.abs(anchor - position) < Math.abs(anchors[closest] - position) ? index : closest
    }, 0)
    usedColumns.add(columnIndex)
    return { cell, columnIndex }
  })
}

const prepareOcrImage = async (file: File): Promise<File | Blob> => {
  if (typeof createImageBitmap !== 'function') return file

  try {
    const bitmap = await createImageBitmap(file)
    const scale = Math.min(1, 2400 / Math.max(bitmap.width, bitmap.height))
    if (scale === 1) {
      bitmap.close()
      return file
    }
    const canvas = document.createElement('canvas')
    canvas.width = Math.max(1, Math.round(bitmap.width * scale))
    canvas.height = Math.max(1, Math.round(bitmap.height * scale))
    const context = canvas.getContext('2d', { alpha: false })
    if (!context) {
      bitmap.close()
      return file
    }
    context.fillStyle = '#fff'
    context.fillRect(0, 0, canvas.width, canvas.height)
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
    bitmap.close()
    const blob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob((result) => result ? resolve(result) : reject(new Error('Could not optimize the image.')), 'image/jpeg', 0.92)
    })
    return blob
  } catch {
    return file
  }
}

export async function extractTableFromImage(
  file: File,
  onProgress?: (stage: ExtractionStage, progress: number) => void,
  signal?: AbortSignal,
): Promise<ExtractedTable> {
  checkCancelled(signal)
  const previousExtraction = extractionQueue
  let releaseExtraction = () => {}
  extractionQueue = new Promise<void>((resolve) => {
    releaseExtraction = resolve
  })
  await previousExtraction

  try {
    checkCancelled(signal)
    const worker = await getOcrWorker((stage, progress) => onProgress?.(stage, progress))
    checkCancelled(signal)
    onProgress?.('recognizing', 0)
    const ocrInput = await prepareOcrImage(file)
    checkCancelled(signal)
    const result = await worker.recognize(ocrInput, {}, { blocks: true })
    checkCancelled(signal)
    onProgress?.('grouping', 15)

    const words = (result.data.blocks ?? [])
      .flatMap((block) => block.paragraphs)
      .flatMap((paragraph) => paragraph.lines)
      .flatMap((line) => line.words as OcrWord[])
      .map((word) => ({ ...word, text: word.text.trim() }))
      .filter((word) => word.text && word.confidence >= MIN_WORD_CONFIDENCE)
    if (!words.length) throw new Error('No readable text was found in this image.')

    const lines = groupWordsIntoLines(words).map(lineToCells)
    const structuredLines = lines.filter((line) => line.cells.length >= 2)
    const sourceLines = structuredLines.length >= 2 ? structuredLines : lines
    const dataLinesWithNumbers = sourceLines.slice(1)
    const numericGutterCount = dataLinesWithNumbers.filter((line) => /^\d+$/.test(line.cells[0]?.map((word) => word.text).join(' ').trim() ?? '')).length
    const hasRowNumberGutter = sourceLines[0].cells.length < Math.max(...sourceLines.map((line) => line.cells.length))
      && numericGutterCount >= Math.max(2, Math.ceil(dataLinesWithNumbers.length * 0.6))
    const tableLines = hasRowNumberGutter
      ? sourceLines.map((line, index) => index === 0 ? line : { ...line, cells: line.cells.slice(1) })
      : sourceLines
    const columnCount = Math.max(...tableLines.map((line) => line.cells.length), 1)
    const hasHeader = structuredLines.length >= 2 && tableLines[0].cells.length >= 2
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
      const firstCellText = line.cells[0]?.map((word) => word.text).join(' ').trim() ?? ''
      const summaryHeader = headers[0]
      const amountHeader = headers.find((header) => /price|amount|cost|rate/i.test(header))
      if (/^(total|subtotal|sub-total)$/i.test(firstCellText) && line.cells.length <= 2 && summaryHeader && amountHeader) {
        row[summaryHeader] = firstCellText
        const amountCell = line.cells[1]
        row[amountHeader] = amountCell?.map((word) => word.text).join(' ') ?? ''
        confidence[`${rowIndex}-${summaryHeader}`] = 'high'
        confidence[`${rowIndex}-${amountHeader}`] = amountCell?.length && amountCell.some((word) => word.confidence < 72) ? 'low' : 'high'
        rows.push(row)
        return
      }
      alignCellsToColumns(line.cells, columnAnchors).forEach(({ cell, columnIndex }) => {
        if (columnIndex >= headers.length) return
        const text = cell.map((word) => word.text).join(' ')
        row[headers[columnIndex]] = text
        const averageConfidence = cell.reduce((total, word) => total + word.confidence, 0) / cell.length
        confidence[`${rowIndex}-${headers[columnIndex]}`] = averageConfidence < 72 ? 'low' : 'high'
      })
      if (Object.values(row).some(Boolean)) rows.push(row)
    })

    if (!rows.length) throw new Error('No table rows could be detected. Try a clearer, front-facing image.')
    correctReversedQuantityAndPrice(headers, rows, confidence)
    onProgress?.('grouping', 100)
    return { columns: headers, rows, confidence }
  } finally {
    releaseExtraction()
  }
}
