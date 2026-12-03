import React from 'react'

export type Column<Row> = {
  key: string
  header: string
  render: (row: Row) => React.ReactNode
  /** Numeric columns align to the end and use tabular figures. */
  numeric?: boolean
  /** The identifying cell; rendered without a label in stacked mobile rows. */
  primary?: boolean
  actions?: boolean
  nowrap?: boolean
}

type Props<Row> = {
  columns: Column<Row>[]
  rows: Row[]
  rowKey: (row: Row) => string | number
  caption: string
  /** Render rows as stacked cards at ≤640px. */
  stack?: boolean
  bare?: boolean
}

export function DataTable<Row>({ columns, rows, rowKey, caption, stack = true, bare }: Props<Row>) {
  return (
    <div className={`os-table-wrap${bare ? '' : ' os-table-wrap--card'}`}>
      <table className={`os-table aos-table${stack ? ' os-table--stack' : ''}`}>
        <caption className="os-visually-hidden">{caption}</caption>
        <thead>
          <tr>
            {columns.map((col) => (
              <th
                key={col.key}
                scope="col"
                className={col.numeric ? 'is-numeric' : col.actions ? 'is-actions' : undefined}
              >
                {col.actions ? <span className="os-visually-hidden">{col.header}</span> : col.header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={rowKey(row)}>
              {columns.map((col) => {
                const classes = [
                  col.numeric ? 'is-numeric' : '',
                  col.primary ? 'is-primary-cell' : '',
                  col.actions ? 'is-actions' : '',
                  col.nowrap ? 'is-nowrap' : '',
                ]
                  .filter(Boolean)
                  .join(' ')
                return (
                  <td key={col.key} data-label={col.header} className={classes || undefined}>
                    {col.render(row)}
                  </td>
                )
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
