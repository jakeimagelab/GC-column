import type { ReactNode } from "react";
import type { ColumnArticleSection } from "@/content/types";
import styles from "@/app/column/[slug]/page.module.css";

// The comparison table of a column page. The editor draws the same table,
// with each cell turning into a text field when clicked.

function pointColor(name: string) {
  if (name.includes("세르프")) return "#e2897e";
  if (name.includes("써마지")) return "#4a2878";
  if (name.includes("울쎄라")) return "#f2c12e";
  return "#8c7b6b";
}

export function ColumnTable({ table, primary, hint, editField, caption }: { table: NonNullable<ColumnArticleSection["table"]>; primary: string; hint: string; editField?: (cell: { row: number; column: number; value: string; head: boolean }) => ReactNode; caption?: ReactNode }) {
  const cell = (value: string, row: number, column: number, head: boolean) => editField ? editField({ row, column, value, head }) : value.trim() ? value : "—";
  return <>
    <span className={styles.tableHint}>{hint}</span>
    <div className={styles.tableScroll}>
      <table>
        {caption !== undefined ? caption ? <caption>{caption}</caption> : null : table.caption?.trim() ? <caption>{table.caption}</caption> : null}
        <thead><tr>{table.head.map((value, index) => <th className={value.includes(primary) ? styles.primaryCell : ""} key={index} scope="col">{index > 0 && value.trim() ? <i style={{ background: pointColor(value) }} /> : null}{cell(value, -1, index, true)}</th>)}</tr></thead>
        <tbody>{table.rows.map((row, rowIndex) => <tr key={rowIndex}>{table.head.map((_, index) => index === 0
          ? <th key={index} scope="row">{cell(row[index] ?? "", rowIndex, index, false)}</th>
          : <td className={table.head[index]?.includes(primary) ? styles.primaryCell : ""} key={index}>{cell(row[index] ?? "", rowIndex, index, false)}</td>)}</tr>)}</tbody>
      </table>
    </div>
  </>;
}

