// Tabela que vira lista de fichas no celular: cada célula leva o próprio rótulo.
export default function DataTable({ label, columns, rows, rowKey, empty, rowClassName }) {
  if (rows.length === 0) return <p className="empty-inline">{empty}</p>
  const visible = columns.filter(Boolean)
  return (
    <div className="table-wrap" role="region" aria-label={label} tabIndex={0}>
      <table className="data-table">
        <thead>
          <tr>{visible.map((column) => <th key={column.key} scope="col" className={column.className}>{column.label || <span className="sr-only">Ações</span>}</th>)}</tr>
        </thead>
        <tbody>
          {rows.map((row, index) => (
            <tr key={rowKey ? rowKey(row, index) : index} className={rowClassName?.(row)}>
              {visible.map((column) => <td key={column.key} className={column.className} data-label={column.label || undefined}>{column.render(row, index)}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
