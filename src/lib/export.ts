export function delimited(matrix: string[][], separator: ',' | '\t') {
  return matrix.map(row => row.map(value => {
    const numeric = /^-?\d+(\.\d+)?$/.test(value)
    const safe = !numeric && /^[\s\p{Cc}]*[=+\-@＝＋－＠]/u.test(value) ? "'" + value : value
    return safe.includes(separator) || /["\r\n]/.test(safe)
      ? '"' + safe.replaceAll('"', '""') + '"' : safe
  }).join(separator)).join('\r\n')
}

export async function output(matrix: string[][], name: string, format: 'xlsx' | 'csv' | 'copy') {
  if (format === 'copy') {
    if (!navigator.clipboard?.writeText) throw new Error('Clipboard unavailable')
    await navigator.clipboard.writeText(delimited(matrix, '\t'))
    return
  }
  const base = name.replace(/\.[^.]+$/, '') || 'table'
  if (format === 'csv') {
    const link = document.createElement('a')
    link.href = URL.createObjectURL(new Blob(['\ufeff', delimited(matrix, ',')], { type: 'text/csv;charset=utf-8' }))
    link.download = base + '.csv'
    link.click()
    setTimeout(() => URL.revokeObjectURL(link.href), 30000)
    return
  }
  const { default: write } = await import('write-excel-file/browser')
  const columns = matrix[0].map((_, i) => ({
    width: matrix.reduce((width, row) => Math.max(width, Math.min(60, row[i].length + 3)), 14),
  }))
  await write(matrix.map(row => row.map(value => ({ type: String, value }))), { columns }).toFile(base + '.xlsx')
}
