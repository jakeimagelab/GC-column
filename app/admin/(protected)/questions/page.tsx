import type { Metadata } from "next";
import { AdminCard, PageHeader } from "@/app/admin/ui";

export const metadata: Metadata = { title: "독자 질문" };

export default function QuestionsPage() {
  return <><PageHeader title="독자 질문" /><AdminCard heading="준비 중"><p>독자 질문 관리 화면을 준비 중입니다.</p></AdminCard></>;
}
