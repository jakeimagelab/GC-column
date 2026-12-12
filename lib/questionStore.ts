import "server-only";

import { readFile, rename, writeFile } from "node:fs/promises";
import path from "node:path";
import type { NewReaderQuestion, ReaderQuestion } from "@/content/question-types";
import { createSupabasePublicClient } from "@/lib/supabase/server";

const questionsPath = path.join(process.cwd(), "content", "questions.json");

export async function readQuestions(): Promise<ReaderQuestion[]> {
  return JSON.parse(await readFile(questionsPath, "utf8")) as ReaderQuestion[];
}
export async function readPublishedQuestions(columnSlug?: string | null) {
  const client = createSupabasePublicClient();
  if (client) {
    let query = client.from("reader_questions")
      .select("id, column_slug, question, created_at, status, consent_privacy, consent_public, answer, answered_at, answered_by, approved_by_doctor, source_columns, tags")
      .eq("status", "published")
      .eq("consent_public", true)
      .not("answer", "is", null)
      .order("created_at");
    if (columnSlug === null) query = query.is("column_slug", null);
    else if (columnSlug !== undefined) query = query.eq("column_slug", columnSlug);
    const { data, error } = await query;
    if (error) throw new Error("공개 질문을 불러오지 못했습니다.", { cause: error });
    return data.filter((item) => item.answer).map((item): ReaderQuestion => ({
      id: item.id,
      columnSlug: item.column_slug,
      question: item.question,
      createdAt: item.created_at,
      status: "published",
      consentPrivacy: true,
      consentPublic: true,
      answer: item.answer,
      answeredBy: item.answered_by === "대표원장 이호" ? item.answered_by : null,
      answeredAt: item.answered_at,
      approvedByDoctor: item.approved_by_doctor,
      sourceColumns: item.source_columns,
      tags: item.tags,
    }));
  }
  const questions = await readQuestions();
  return questions.filter((item) =>
    item.status === "published" &&
    item.consentPublic &&
    Boolean(item.answer) &&
    (columnSlug === undefined || item.columnSlug === columnSlug),
  );
}

export async function saveQuestion(input: NewReaderQuestion) {
  const client = createSupabasePublicClient();
  if (client) {
    const { error } = await client.from("reader_questions").insert({
      column_slug: input.columnSlug,
      question: input.question,
      consent_privacy: input.consentPrivacy,
      consent_public: input.consentPublic,
      source_columns: input.columnSlug ? [input.columnSlug] : [],
    });
    if (error) {
      console.error("Supabase question insert failed", error.code);
      throw new Error("질문을 접수하지 못했습니다.");
    }
    return;
  }
  if (process.env.NODE_ENV !== "development") throw new Error("질문 접수는 현재 준비 중입니다.");
  const questions = await readQuestions();
  const question: ReaderQuestion = {
    id: crypto.randomUUID(),
    columnSlug: input.columnSlug,
    question: input.question.trim(),
    createdAt: new Date().toISOString(),
    status: "pending",
    consentPrivacy: true,
    consentPublic: input.consentPublic,
    answer: null,
    answeredBy: null,
    answeredAt: null,
    approvedByDoctor: false,
    sourceColumns: input.columnSlug ? [input.columnSlug] : [],
    tags: [],
  };
  const temporaryPath = `${questionsPath}.tmp`;
  await writeFile(temporaryPath, `${JSON.stringify([...questions, question], null, 2)}\n`, "utf8");
  await rename(temporaryPath, questionsPath);
}
