import type { Metadata } from "next";
import Link from "next/link";
import { ColumnPreviewFrame } from "@/app/admin/columnControls";
import styles from "@/app/admin/columnEditor.module.css";
import { getAdminColumn } from "@/lib/adminColumnStore";

export const metadata: Metadata = { title: "칼럼 미리보기" };

export default async function PreviewColumn({ params }: { params: Promise<{ id: string }> }) {
  const { row } = await getAdminColumn((await params).id);
  return (
    <main className={styles.preview}>
      <header><Link href={`/admin/columns/${row.id}/edit`}>← 편집으로 돌아가기</Link><h1>칼럼 미리보기</h1></header>
      <ColumnPreviewFrame src={`/admin/columns/${row.id}/preview/frame`} />
    </main>
  );
}
