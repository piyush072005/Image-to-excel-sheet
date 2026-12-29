import type { ExtractedTable } from './tableExtraction'

let sequence = 0
export const cell = (value = '', flagged = false) => ({ id: ++sequence, value, flagged })
export type Cell = ReturnType<typeof cell>
export type Grid = Cell[][]

export function gridFrom(table: ExtractedTable): Grid {
  const header = table.columns.map((name, i) => cell(table.original?.[i] ?? name, !!table.original))
  const rows = table.rows.map((row, i) => table.columns.map(name =>
    cell(row[name], table.confidence[i + '-' + name] === 'low')))
  return [header, ...rows]
}

export function change(grid: Grid, id: number, value: string) {
  return grid.map(row => row.some(c => c.id === id)
    ? row.map(c => c.id === id ? { ...c, value, flagged: false } : c) : row)
}
