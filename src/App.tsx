import { useCallback, useEffect, useRef, useState } from 'react'
import type { ChangeEvent, ClipboardEvent, DragEvent } from 'react'
import {
  AlertCircle, ArrowDownToLine, Check, ChevronDown, Clipboard, CloudUpload,
  Download, FileSpreadsheet, FileText, Image as ImageIcon, LoaderCircle,
  Maximize2, Plus, RotateCcw, RotateCw, ScanLine, Sparkles, Trash2, Undo2,
  ZoomIn, ZoomOut,
} from 'lucide-react'
import { extractTableFromImage } from './lib/tableExtraction'
import './App.css'

type Stage = 'ready' | 'uploading' | 'extracting' | 'review'
type TableRow = Record<string, string>

function App() {
  const [stage, setStage] = useState<Stage>('ready')
  const [activeTab, setActiveTab] = useState<'image' | 'table'>('image')
  const [columns, setColumns] = useState<string[]>([])
  const [rows, setRows] = useState<TableRow[]>([])
  const [tableConfidence, setTableConfidence] = useState<Record<string, 'high' | 'low'>>({})
  const [history, setHistory] = useState<{ columns: string[]; rows: TableRow[] }[]>([])
  const [future, setFuture] = useState<{ columns: string[]; rows: TableRow[] }[]>([])
  const [imageUrl, setImageUrl] = useState<string | null>(null)
  const [fileName, setFileName] = useState('No image selected')
  const [fileError, setFileError] = useState('')
  const [exported, setExported] = useState('')
  const [zoom, setZoom] = useState(100)
  const [progress, setProgress] = useState(0)
  const fileInput = useRef<HTMLInputElement>(null)
  const extractionAbort = useRef<AbortController | null>(null)
  const objectUrl = useRef<string | null>(null)

  const snapshot = () => ({ columns: [...columns], rows: rows.map((row) => ({ ...row })) })
  const commit = (nextColumns: string[], nextRows: TableRow[]) => {
    setHistory((current) => [...current, snapshot()].slice(-50))
    setFuture([])
    setColumns(nextColumns)
    setRows(nextRows)
  }

  useEffect(() => () => {
    extractionAbort.current?.abort()
    if (objectUrl.current) URL.revokeObjectURL(objectUrl.current)
  }, [])

  const processFile = useCallback(async (file: File) => {
    if (!file.type.startsWith('image/') || file.size > 12 * 1024 * 1024) {
      setFileError(file.size > 12 * 1024 * 1024 ? 'That image is over 12 MB. Choose a smaller file.' : 'Please choose a PNG, JPG, WEBP, or TIFF image.')
      return
    }
    extractionAbort.current?.abort()
    const controller = new AbortController()
    extractionAbort.current = controller
    setFileError('')
    setFileName(file.name)
    if (objectUrl.current) URL.revokeObjectURL(objectUrl.current)
    objectUrl.current = URL.createObjectURL(file)
    setImageUrl(objectUrl.current)
    setColumns([])
    setRows([])
    setTableConfidence({})
    setHistory([])
    setFuture([])
    setProgress(0)
    setStage('uploading')
    try {
      setStage('extracting')
      const table = await extractTableFromImage(file, (_, value) => setProgress(value), controller.signal)
      if (controller.signal.aborted) return
      setColumns(table.columns)
      setRows(table.rows)
      setTableConfidence(table.confidence)
      setStage('review')
      setActiveTab('table')
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') return
      setFileError(error instanceof Error ? error.message : 'Could not read this image. Try another file.')
      setStage('ready')
    }
  }, [])

  useEffect(() => {
    const onPaste = (event: ClipboardEvent) => {
      const image = Array.from(event.clipboardData.items).find((item) => item.type.startsWith('image/'))
      if (image) {
        event.preventDefault()
        const file = image.getAsFile()
        if (file) processFile(file)
      }
    }
    window.addEventListener('paste', onPaste as unknown as EventListener)
    return () => window.removeEventListener('paste', onPaste as unknown as EventListener)
  }, [processFile])

  const onFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    if (file) processFile(file)
  }
  const onDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault()
    const file = event.dataTransfer.files[0]
    if (file) processFile(file)
  }
  const updateCell = (rowIndex: number, column: string, value: string) => {
    commit(columns, rows.map((row, index) => index === rowIndex ? { ...row, [column]: value } : row))
  }
  const addRow = () => commit(columns, [...rows, Object.fromEntries(columns.map((column) => [column, '']))])
  const addColumn = () => {
    const name = `Column ${columns.length + 1}`
    commit([...columns, name], rows.map((row) => ({ ...row, [name]: '' })))
  }
  const removeRow = (rowIndex: number) => commit(columns, rows.filter((_, index) => index !== rowIndex))
  const resetTable = () => commit([], [])
  const undo = () => {
    const previous = history.at(-1)
    if (!previous) return
    setFuture((current) => [...current, snapshot()])
    setHistory((current) => current.slice(0, -1))
    setColumns(previous.columns)
    setRows(previous.rows)
  }
  const redo = () => {
    const next = future.at(-1)
    if (!next) return
    setHistory((current) => [...current, snapshot()])
    setFuture((current) => current.slice(0, -1))
    setColumns(next.columns)
    setRows(next.rows)
  }
  const download = async (format: 'xlsx' | 'csv') => {
    if (!columns.length || !rows.length) {
      setFileError('Extract a table before exporting.')
      return
    }
    const XLSX = await import('xlsx')
    const worksheet = XLSX.utils.json_to_sheet(rows, { header: columns })
    const workbook = XLSX.utils.book_new()
    XLSX.utils.book_append_sheet(workbook, worksheet, 'Extracted table')
    const baseName = fileName.replace(/\.[^/.]+$/, '') || 'converted-table'
    const outputName = `${baseName}.${format}`
    XLSX.writeFile(workbook, outputName, { bookType: format })
    setExported(outputName)
    window.setTimeout(() => setExported(''), 3500)
  }
  const copyTable = async () => {
    if (!columns.length || !rows.length) {
      setFileError('Extract a table before copying it.')
      return
    }
    await navigator.clipboard?.writeText([columns, ...rows.map((row) => columns.map((column) => row[column] || ''))].map((line) => line.join('\t')).join('\n'))
    setExported('Copied to clipboard')
    window.setTimeout(() => setExported(''), 2500)
  }
  const pasteImage = async () => {
    try {
      const items = await navigator.clipboard.read()
      const imageItem = items.find((item) => item.types.some((type) => type.startsWith('image/')))
      if (!imageItem) {
        setFileError('No image was found in the clipboard.')
        return
      }
      const imageType = imageItem.types.find((type) => type.startsWith('image/')) ?? 'image/png'
      const blob = await imageItem.getType(imageType)
      await processFile(new File([blob], 'pasted-table.png', { type: imageType }))
    } catch {
      setFileError('Clipboard access was unavailable. Use Ctrl + V or choose an image file.')
    }
  }
  const isProcessing = stage === 'uploading' || stage === 'extracting'
  const lowConfidenceCount = Object.values(tableConfidence).filter((value) => value === 'low').length
  const statusText = isProcessing ? `Extracting ${progress}%` : rows.length ? `Ready for review · ${rows.length} rows detected` : 'Upload an image to begin'

  return (
    <main className="app-shell">
      <header className="topbar">
        <div className="brand"><span className="brand-mark"><ScanLine size={17} /></span><span>Table<span className="brand-accent">craft</span></span></div>
        <div className="topbar-meta"><span className="privacy-dot" /> Files stay in your browser <button className="help-button" aria-label="Open help">?</button></div>
      </header>

      <section className="intro-row">
        <div><p className="eyebrow"><Sparkles size={14} /> IMAGE TO SPREADSHEET</p><h1>Make data <em>editable.</em></h1><p className="lede">Turn the tables hiding in screenshots and scans into clean, usable Excel files.</p></div>
        <div className="stats"><span><strong>01</strong> Upload</span><span><strong>02</strong> Review</span><span><strong>03</strong> Export</span></div>
      </section>

      <section className="workspace" aria-label="Image to spreadsheet workspace">
        <div className="workspace-toolbar">
          <div className="file-label"><span className="file-icon"><FileText size={17} /></span><div><strong>{fileName}</strong><small>{statusText}</small></div></div>
          <div className="toolbar-actions"><button className="icon-button" title="Undo" aria-label="Undo" onClick={undo} disabled={!history.length || isProcessing}><Undo2 size={16} /></button><button className="icon-button" title="Redo" aria-label="Redo" onClick={redo} disabled={!future.length || isProcessing}><RotateCw size={16} /></button><span className="toolbar-rule" /><button className="ghost-button" onClick={resetTable} disabled={!columns.length || isProcessing}><RotateCcw size={15} /> Reset</button><button className="export-button" onClick={() => download('xlsx')} disabled={!rows.length || isProcessing}><Download size={16} /> Export <ChevronDown size={14} /></button></div>
        </div>
        <div className="mobile-tabs" role="tablist"><button className={activeTab === 'image' ? 'active' : ''} onClick={() => setActiveTab('image')}><ImageIcon size={15} /> Image</button><button className={activeTab === 'table' ? 'active' : ''} onClick={() => setActiveTab('table')}><FileSpreadsheet size={15} /> Table</button></div>
        <div className="workspace-grid">
          <section className={`image-panel ${activeTab === 'image' ? 'mobile-visible' : ''}`}>
            <div className="panel-heading"><div><span className="panel-kicker">SOURCE IMAGE</span><h2>Original scan</h2></div><span className="image-status"><span /> {isProcessing ? 'Processing' : 'Synced'}</span></div>
            <div className="image-stage" onDragOver={(event) => event.preventDefault()} onDrop={onDrop}>
              {imageUrl ? <img src={imageUrl} alt="Uploaded source document" style={{ transform: `scale(${zoom / 100})` }} /> : <div className="empty-image"><ImageIcon size={28} /><strong>Upload a table image</strong><span>PNG, JPG, WEBP, or TIFF up to 12 MB</span><button className="paste-button" onClick={() => fileInput.current?.click()}><CloudUpload size={15} /> Choose image</button></div>}
              {isProcessing && <div className="processing-overlay"><LoaderCircle className="spin" size={30} /><strong>{stage === 'uploading' ? 'Preparing image' : 'Reading your table'}</strong><span>{stage === 'uploading' ? 'Starting the local OCR engine...' : `Recognizing rows and values · ${progress}%`}</span></div>}
            </div>
            <div className="image-footer"><div className="zoom-controls"><button title="Zoom out" aria-label="Zoom out" onClick={() => setZoom(Math.max(70, zoom - 10))}><ZoomOut size={15} /></button><span>{zoom}%</span><button title="Zoom in" aria-label="Zoom in" onClick={() => setZoom(Math.min(130, zoom + 10))}><ZoomIn size={15} /></button><button title="Fit image" aria-label="Fit image" onClick={() => setZoom(100)}><Maximize2 size={14} /></button></div><button className="replace-button" onClick={() => fileInput.current?.click()}><RotateCw size={14} /> Replace image</button></div>
            <input ref={fileInput} type="file" accept="image/png,image/jpeg,image/webp,image/tiff" onChange={onFileChange} hidden />
          </section>
          <section className={`table-panel ${activeTab === 'table' ? 'mobile-visible' : ''}`}>
            <div className="panel-heading table-heading"><div><span className="panel-kicker">EXTRACTED TABLE</span><h2>Review & edit</h2></div>{lowConfidenceCount > 0 && <div className="confidence"><span className="confidence-dot" /> {lowConfidenceCount} {lowConfidenceCount === 1 ? 'cell' : 'cells'} need a look</div>}</div>
            <div className="table-notice"><AlertCircle size={15} /><span>{rows.length ? <>We found <strong>{rows.length} rows</strong> and <strong>{columns.length} columns</strong>. {lowConfidenceCount > 0 ? 'Yellow cells have lower confidence.' : 'Review the extracted values before exporting.'}</> : 'Your extracted rows will appear here for review.'}</span>{lowConfidenceCount > 0 && <button onClick={() => document.querySelector('.low-confidence')?.scrollIntoView({ behavior: 'smooth', block: 'center' })}>Review</button>}</div>
            <div className="spreadsheet-wrap"><table><thead><tr><th className="row-number">#</th>{columns.map((column) => <th key={column}>{column}</th>)}{columns.length > 0 && <th className="action-head" />}</tr></thead><tbody>{rows.map((row, rowIndex) => <tr key={rowIndex}><td className="row-number">{String(rowIndex + 1).padStart(2, '0')}</td>{columns.map((column) => <td key={column} className={tableConfidence[`${rowIndex}-${column}`] === 'low' ? 'low-confidence' : ''}><input aria-label={`${column}, row ${rowIndex + 1}`} value={row[column] || ''} onChange={(event) => updateCell(rowIndex, column, event.target.value)} /></td>)}<td className="delete-cell"><button title="Delete row" aria-label={`Delete row ${rowIndex + 1}`} onClick={() => removeRow(rowIndex)}><Trash2 size={14} /></button></td></tr>)}</tbody></table></div>
            <div className="table-footer"><button className="add-button" onClick={addRow} disabled={!columns.length || isProcessing}><Plus size={15} /> Add row</button><button className="add-button" onClick={addColumn} disabled={!columns.length || isProcessing}><Plus size={15} /> Add column</button><span className="table-hint">{rows.length ? 'Tip: use Tab to move between cells' : 'Upload an image to create a table'}</span></div>
          </section>
        </div>
      </section>

      <section className="drop-zone" onDragOver={(event) => event.preventDefault()} onDrop={onDrop}><div className="drop-icon"><CloudUpload size={22} /></div><div><strong>Have another image?</strong><span>Drop it here or <button onClick={() => fileInput.current?.click()}>browse your files</button> · PNG, JPG, WEBP up to 12 MB</span></div><button className="paste-button" onClick={pasteImage}><Clipboard size={15} /> Paste image</button></section>
      <footer className="app-footer"><span><span className="footer-mark">✦</span> Private by default. Image data stays in this browser.</span><div><button onClick={() => download('csv')} disabled={!rows.length}><ArrowDownToLine size={14} /> CSV</button><button onClick={copyTable} disabled={!rows.length}><Clipboard size={14} /> Copy TSV</button></div></footer>
      {fileError && <div className="toast error"><AlertCircle size={16} /> {fileError}<button onClick={() => setFileError('')}>×</button></div>}
      {exported && <div className="toast success"><Check size={16} /> {exported}<button onClick={() => setExported('')}>×</button></div>}
    </main>
  )
}

export default App
