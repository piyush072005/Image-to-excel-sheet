import assert from 'node:assert/strict'
import test from 'node:test'
import { tableFromWords } from '../src/lib/tableExtraction.ts'

function line(y, values, positions) {
  return values.map((text, i) => ({
    text, confidence: 95,
    bbox: { x0: positions[i], x1: positions[i] + 12, y0: y, y1: y + 10 },
  }))
}

test('bulk quantities remain under the printed header', () => {
  const positions = [0, 100, 200]
  const table = tableFromWords([
    ...line(0, ['Item', 'Quantity', 'Price'], positions),
    ...line(30, ['Pen', '100', '2'], positions),
    ...line(60, ['Pad', '200', '3'], positions),
  ])
  assert.deepEqual(table.rows, [
    { Item: 'Pen', Quantity: '100', Price: '2' },
    { Item: 'Pad', Quantity: '200', Price: '3' },
  ])
})

test('a duplicate header and an existing suffixed header keep three distinct cells', () => {
  const table = tableFromWords([
    ...line(0, ['A', 'A', 'A 2'], [0, 100, 200]),
    ...line(30, ['one', 'two', 'three'], [0, 100, 200]),
  ])
  assert.deepEqual(table.columns, ['A', 'A 3', 'A 2'])
  assert.deepEqual(table.rows[0], { A: 'one', 'A 3': 'two', 'A 2': 'three' })
})

test('nearby detected cells cannot overwrite the same anchor', () => {
  const table = tableFromWords([
    ...line(0, ['Left', 'Right'], [0, 200]),
    ...line(30, ['alpha', 'beta'], [0, 50]),
  ])
  assert.deepEqual(table.rows, [{ Left: 'alpha', Right: 'beta' }])
})
import { delimited } from '../src/lib/export.ts'
import { gridFrom, change } from '../src/lib/grid.ts'

test('numeric IDs, sparse lines and low-confidence text survive grouping', () => {
  const table = tableFromWords([
    ...line(0, ['Item', 'Amount'], [100,200]),
    ...line(30, ['001','Pen','2'], [0,100,200]),
    ...line(60, ['002','Book','4'], [0,100,200]),
    ...line(90, ['Note'], [100]),
    ...line(120, ['Total','6'], [100,200]),
  ])
  const grid = gridFrom(table)
  assert.deepEqual(grid.slice(1).map(row => row.map(c => c.value)), [
    ['001','Pen','2'],['002','Book','4'],['','Note',''],['','Total','6'],
  ])
  const note = grid[3][1]
  assert.equal(note.flagged, true)
  const edited = change(grid.slice(1),note.id,'Notes')
  assert.equal(edited[2][1].flagged,false)
  assert.equal(note.flagged,true)
})

test('numeric first rows stay in the data', () => {
  const table = tableFromWords([...line(0,['100','2'],[0,100]),...line(30,['200','3'],[0,100])])
  assert.equal(table.rows.length,2)
  assert.equal(table.original,null)
})

test('CSV and TSV preserve quotes, tabs, signed numbers and literal formulas', () => {
  assert.equal(delimited([['=1+2','-2.50','a,b','a"b']],','), "'=1+2,-2.50,\"a,b\",\"a\"\"b\"")
  assert.equal(delimited([['a\tb',' @item','a\nb']], '\t'), "\"a\tb\"\t' @item\t\"a\nb\"")
})
