export default function AgreementTables({ tables }) {
  if (!Array.isArray(tables)) return null;
  return tables.map((table, index) => (
    <div key={index} className="mt-5 min-w-0">
      {table.title ? <h4 className="mb-2 text-sm font-semibold text-[#47392e]">{table.title}</h4> : null}
      <div className="overflow-x-auto rounded-lg border border-[#e7dfd7]">
        <table className="w-full border-collapse text-left text-sm leading-6 text-[#54463c]">
          {table.headers?.length ? <thead className="bg-[#faf1e9]"><tr>{table.headers.map((header, i) => <th key={i} scope="col" className="border-b border-r border-[#e7dfd7] px-4 py-3 font-semibold last:border-r-0">{header}</th>)}</tr></thead> : null}
          <tbody>{(table.rows || []).map((row, i) => <tr key={i} className="even:bg-[#fdf9f6]">{Array.isArray(row) && row.map((cell, j) => <td key={j} className="border-b border-r border-[#eee5dc] px-4 py-3 align-top last:border-r-0">{cell}</td>)}</tr>)}</tbody>
        </table>
      </div>
    </div>
  ));
}
