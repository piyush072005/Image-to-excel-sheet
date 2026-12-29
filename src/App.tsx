import { useEffect, useRef, useState } from 'react'
import { ScanLine, ShieldCheck, Download, Trash2, Upload, Clipboard, Undo2, Redo2, ZoomIn, ZoomOut, Check, ArrowRight, X } from 'lucide-react'
import { extractTableFromImage } from './lib/tableExtraction'
import { cell, change, gridFrom, type Grid } from './lib/grid'
import { example, formats, prepare, sample } from './lib/images'
import { output } from './lib/export'
import './App.css'

function App() {
  const [grid, setGrid] = useState<Grid>([])
  const [past, setPast] = useState<Grid[]>([])
  const [future, setFuture] = useState<Grid[]>([])
  const [source, setSource] = useState({ name: '', url: '' })
  const [status, setStatus] = useState('')
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [zoom, setZoom] = useState(100)
  const [image, setImage] = useState(false)
  const [saving, setSaving] = useState(false)
  const picker = useRef<HTMLInputElement>(null)
  const help = useRef<HTMLDialogElement>(null)
  const active = useRef<AbortController | null>(null)
  const [retry, setRetry] = useState<File | null>(null)
  const editing = useRef(0)
  const cursor = useRef(0)
  const flagged = grid.flat().filter(c => c.flagged)
  const busy = !!status || saving

  useEffect(() => () => { if (source.url) URL.revokeObjectURL(source.url) }, [source.url])
  useEffect(() => () => active.current?.abort(), [])

  function reset(next: Grid, name = '', url = '') {
    setGrid(next)
    setSource({ name, url })
    setPast([])
    setFuture([])
    setZoom(100)
    setImage(false)
    setError('')
    setNotice('')
    setRetry(null)
    cursor.current = 0
  }

  function commit(next: Grid, edit = 0) {
    if (!edit || editing.current !== edit) setPast(items => [...items.slice(-49), grid])
    editing.current = edit
    setGrid(next)
    setFuture([])
    setNotice('')
  }

  async function load(file: File) {
    if (saving || help.current?.open) return
    if (grid.length && !window.confirm('Replace this table if the new image succeeds? Download any edits you want to keep first.')) return
    active.current?.abort()
    const job = new AbortController()
    active.current = job
    setRetry(file)
    setError('')
    setNotice('')
    setStatus('Checking image…')
    const timeout = setTimeout(() => job.abort('timeout'), 90000)
    try {
      const input = await prepare(file)
      job.signal.throwIfAborted()
      setStatus('Loading English OCR…')
      const table = await extractTableFromImage(input, (phase, percent) => {
        if (job === active.current && !job.signal.aborted) {
          if (phase === 'loading') {
            setStatus(percent ? 'Retrying English OCR (' + percent + '/2)…' : 'Loading English OCR…')
            return
          }
          setStatus(phase === 'grouping' ? 'Building table…' : 'Reading image · ' + percent + '%')
        }
      }, job.signal)
      if (job === active.current && !job.signal.aborted) reset(gridFrom(table), file.name, URL.createObjectURL(file))
    } catch (reason) {
      if (job !== active.current) return
      if (job.signal.reason === 'timeout') setError('Reading timed out. Check your connection or crop the image and retry.')
      else if (!job.signal.aborted) setError(reason instanceof Error ? reason.message : 'Reading failed. Check your connection and retry.')
    } finally {
      clearTimeout(timeout)
      if (job === active.current) {
        active.current = null
        setStatus('')
      }
    }
  }

  useEffect(() => {
    const paste = (event: ClipboardEvent) => {
      const file = event.clipboardData?.files[0]
      if (file) {
        event.preventDefault()
        void load(file)
      }
    }
    window.addEventListener('paste', paste)
    return () => window.removeEventListener('paste', paste)
  })

  async function clipboard() {
    try {
      const items = await navigator.clipboard.read()
      for (const item of items) {
        const type = item.types.find(t => formats.includes(t))
        if (type) return load(new File([await item.getType(type)], 'Clipboard.' + type.split('/')[1], { type }))
      }
      throw new Error()
    } catch {
      setRetry(null)
      setError('Paste an image with Ctrl or ⌘ + V, or choose a file instead.')
    }
  }

  async function save(format: 'csv' | 'xlsx' | 'copy') {
    setSaving(true)
    setNotice('')
    setError('')
    setRetry(null)
    try {
      await output(grid.map(row => row.map(c => c.value)), source.name, format)
      setNotice(format === 'copy' ? 'Table copied.' : 'Download requested.')
    } catch {
      setError(format === 'copy' ? 'Clipboard unavailable. Download Excel or CSV instead.' : 'Download failed. Try again or copy the table.')
    } finally {
      setSaving(false)
    }
  }

  function nextFlag() {
    const next = flagged.find(c => c.id > cursor.current) ?? flagged[0]
    cursor.current = next.id
    document.getElementById('cell-' + next.id)?.focus()
  }

  const choose = () => picker.current?.click()
  return <main onDragOver={e => e.preventDefault()} onDrop={e => {
    e.preventDefault()
    const file = e.dataTransfer.files[0]
    if (file) void load(file)
  }}>
    <header>
      <strong className="logo"><ScanLine/>Tablecraft</strong>
      <span><ShieldCheck/> On-device OCR</span>
      <button onClick={() => help.current?.showModal()}>Help</button>
    </header>
    <input hidden type="file" ref={picker} accept={formats.join(',')} onChange={e => {
      const file = e.target.files?.[0]
      e.target.value = ''
      if (file) void load(file)
    }}/>
    <div role="status" className="message">{status || notice}
      {status && <button onClick={() => { active.current?.abort(); setRetry(null) }}>Cancel</button>}
    </div>
    {error && <div className="error" role="alert">{error}
      {retry && <button onClick={() => load(retry)}>Retry</button>}
      <button aria-label="Dismiss error" onClick={() => setError('')}><X/></button>
    </div>}
    {!grid.length ? <section className="intro">
      <h1>Turn an image into <em>Excel.</em></h1>
      <p>Choose a clear English table, check the cells, then download your spreadsheet.</p>
      <div className="start">
        <div className="drop">
          <Upload size={34}/>
          <h2>Drop a table image here</h2>
          <p>PNG, JPEG or WebP · Up to 12 MB and 24 MP</p>
          <button className="primary" disabled={busy} onClick={choose}>Choose image</button>
          <button disabled={busy} onClick={clipboard}><Clipboard/>Paste image</button>
        </div>
        <div className="example">
          <h2>Try a sample</h2>
          <table><tbody>{sample.map(row => <tr key={row[0]}>{row.map(v => <td key={v}>{v}</td>)}</tr>)}</tbody></table>
          <button disabled={busy} onClick={async () => load(await example())}>Convert sample <ArrowRight/></button>
        </div>
      </div>
      <p className="privacy"><ShieldCheck/> Your image stays in this browser. English OCR files load on first use.</p>
    </section> : <fieldset disabled={busy}>
      <div className="bar">
        <strong title={source.name}>{source.name}</strong>
        <button onClick={choose}>Replace image</button>
        <button onClick={() => { if (confirm('Discard this image and all edits?')) reset([]) }}>Start over</button>
      </div>
      <div className="tabs">
        <button aria-pressed={image} onClick={() => setImage(true)}>Image</button>
        <button aria-pressed={!image} onClick={() => setImage(false)}>Table</button>
      </div>
      <div className="workspace">
        <section className={image ? '' : 'hidden-mobile'}>
          <div className="bar"><h2>Original</h2>
            <button aria-label="Zoom out" disabled={zoom <= 50} onClick={() => setZoom(zoom - 25)}><ZoomOut/></button>
            <button aria-label="Fit image" onClick={() => setZoom(100)}>{zoom}%</button>
            <button aria-label="Zoom in" disabled={zoom >= 400} onClick={() => setZoom(zoom + 25)}><ZoomIn/></button>
          </div>
          <div className="preview" tabIndex={0}><img alt="Original table" src={source.url} style={{width: zoom + '%'}}/></div>
        </section>
        <section className={image ? 'hidden-mobile' : ''}>
          <div className="bar"><h2>Review & edit</h2>
            <button aria-label="Undo" disabled={!past.length} onClick={() => {
              setFuture([...future, grid]); setGrid(past.at(-1)!); setPast(past.slice(0,-1))
            }}><Undo2/></button>
            <button aria-label="Redo" disabled={!future.length} onClick={() => {
              setPast([...past, grid]); setGrid(future.at(-1)!); setFuture(future.slice(0,-1))
            }}><Redo2/></button>
          </div>
          <div className="bar summary">{grid.length - 1} rows · {grid[0].length} columns
            {!!flagged.length && <button className="flag" onClick={nextFlag}>Next cell to check ({flagged.length})</button>}
          </div>
          <div className="scroll"><table aria-label="Recognized table"><tbody>
            {grid.map((row, i) => <tr key={row[0].id}>
              <td>{i || '#'}</td>
              {row.map((c, j) => <td key={c.id} className={c.flagged ? 'flag' : ''}>
                <div className="edit"><input id={'cell-' + c.id} aria-label={(i ? 'Row ' + i : 'Header') + ', column ' + (j+1) + (c.flagged ? ', check value' : '')}
                  value={c.value} onBlur={() => { editing.current = 0 }}
                  onChange={e => commit(change(grid, c.id, e.target.value), c.id)}/>
                  {c.flagged && <button title="Mark reviewed" aria-label={'Mark reviewed, row ' + i + ', column ' + (j+1)} onClick={() => commit(change(grid, c.id, c.value))}><Check/></button>}
                </div>
              </td>)}
              <td>{i > 0 && <button aria-label={'Delete row ' + i} onClick={() => commit(grid.filter(r => r !== row))}><Trash2/></button>}</td>
            </tr>)}
          </tbody></table></div>
          <div className="bar">
            <button onClick={() => commit([...grid, grid[0].map(() => cell())])}>+ Row</button>
            <button onClick={() => {
              let n = grid[0].length + 1
              while (grid[0].some(c => c.value === 'Column ' + n)) n++
              commit(grid.map((row,i) => [...row, cell(i ? '' : 'Column ' + n)]))
            }}>+ Column</button>
            <button onClick={() => commit([grid[0].map((_,i) => cell('Column ' + (i+1))), ...grid])}>Use headers as data</button>
            <button disabled={grid.length < 2} onClick={() => commit(grid.slice(1))}>Use first row as headers</button>
            <button disabled={grid.length < 2} onClick={() => commit([grid[0]])}>Clear rows</button>
          </div>
        </section>
      </div>
      <div className="bar exports"><span>Check values against the original before export.</span>
        <button disabled={grid.length < 2} onClick={() => save('copy')}>Copy TSV</button>
        <button disabled={grid.length < 2} onClick={() => save('csv')}>CSV</button>
        <button className="primary" disabled={grid.length < 2} onClick={() => save('xlsx')}><Download/>Download Excel</button>
      </div>
    </fieldset>}
    <dialog ref={help} aria-label="Help and privacy">
      <button className="close" aria-label="Close help" onClick={() => help.current?.close()}><X/></button>
      <h2>Help & privacy</h2>
      <p>Crop to one straight, printed English table with clear gaps between columns. Choose PNG, JPEG or WebP up to 12 MB, 24 MP and 12,000 pixels per side.</p>
      <p>Compare all values. Yellow cells need a check. Edit a value or press its check mark to confirm it. Use Undo to restore deleted rows. For a table without headings, choose Use headers as data.</p>
      <p>Excel preserves text and leading zeros. CSV and clipboard apps may reinterpret values. Formula-like text gets an apostrophe in those formats.</p>
      <p>This site serves the OCR software and may log web requests. Images and table contents stay in memory in this tab. Closing or refreshing clears edits. Browser caches can retain the English model.</p>
      <a href="https://github.com/piyush072005/Image-to-excel-sheet/issues" target="_blank" rel="noreferrer">Report a problem without attaching private data</a>
    </dialog>
  </main>
}
export default App
