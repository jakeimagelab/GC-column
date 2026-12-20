import { unzipSync, strFromU8 } from "fflate";
import { keywordVolume } from "./keywordQuestions";
import { MAX_KEYWORDS_PER_IMPORT, type KeywordVolume } from "./types";

const spreadsheetNamespace = "http://schemas.openxmlformats.org/spreadsheetml/2006/main";
const relationshipNamespace = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
export const MAX_WORKBOOK_BYTES = 12 * 1024 * 1024;

export type KeywordWorkbook = { seed: string; rows: KeywordVolume[] };

function xml(bytes: Uint8Array | undefined) {
  if (!bytes) return null;
  const document = new DOMParser().parseFromString(strFromU8(bytes), "application/xml");
  if (document.getElementsByTagName("parsererror").length) throw new Error("엑셀 문서를 읽을 수 없습니다.");
  return document;
}

function cells(element: Document | Element, tag: string) {
  return Array.from(element.getElementsByTagNameNS(spreadsheetNamespace, tag));
}

function richText(element: Element) {
  return cells(element, "t").map((node) => node.textContent ?? "").join("");
}

function columnIndex(reference: string) {
  const letters = /^[A-Z]+/i.exec(reference)?.[0]?.toUpperCase();
  return letters ? Array.from(letters).reduce((index, letter) => index * 26 + letter.charCodeAt(0) - 64, 0) - 1 : -1;
}

function sheetRows(document: Document, shared: string[]) {
  return cells(document, "row").map((row) => {
    const result: string[] = [];
    for (const cell of cells(row, "c")) {
      const index = columnIndex(cell.getAttribute("r") ?? "");
      if (index < 0 || index > 16383) continue;
      const value = cells(cell, "v")[0]?.textContent ?? "";
      const type = cell.getAttribute("t");
      result[index] = type === "s" ? shared[Number(value)] ?? "" : type === "inlineStr" ? richText(cell) : value;
    }
    return result;
  });
}

function headerText(value: string | undefined) {
  return (value ?? "").replace(/\s+/g, "").toLowerCase();
}

export function parseNaverWorkbook(bytes: ArrayBuffer | Uint8Array): KeywordWorkbook {
  const input = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  if (input.byteLength > MAX_WORKBOOK_BYTES) throw new Error("엑셀 파일은 12MB 이하로 올려 주세요.");
  let expanded = 0;
  const archive = unzipSync(input, { filter: ({ name, originalSize }) => {
    if (!/^xl\/(?:workbook\.xml|_rels\/workbook\.xml\.rels|sharedStrings\.xml|worksheets\/[^/]+\.xml)$/.test(name)) return false;
    expanded += originalSize;
    if (expanded > 40 * 1024 * 1024) throw new Error("엑셀 데이터가 너무 큽니다.");
    return true;
  } });
  const sharedDocument = xml(archive["xl/sharedStrings.xml"]);
  const shared = sharedDocument ? cells(sharedDocument, "si").map(richText) : [];
  const workbook = xml(archive["xl/workbook.xml"]);
  const relations = xml(archive["xl/_rels/workbook.xml.rels"]);
  if (!workbook || !relations) throw new Error("네이버 키워드 도구에서 받은 .xlsx 파일을 선택해 주세요.");
  const targets = new Map(Array.from(relations.getElementsByTagNameNS("*", "Relationship"), (node) => [node.getAttribute("Id"), node.getAttribute("Target")]));

  for (const sheet of cells(workbook, "sheet")) {
    const target = targets.get(sheet.getAttributeNS(relationshipNamespace, "id"));
    if (!target) continue;
    const path = target.startsWith("/") ? target.slice(1) : `xl/${target}`;
    const document = xml(archive[path]);
    if (!document) continue;
    const rows = sheetRows(document, shared);
    const first = rows.findIndex((row) => row.some((cell) => headerText(cell) === "연관키워드"));
    if (first < 0 || !rows[first + 1]) continue;
    const header = rows[first].map(headerText);
    const sub = rows[first + 1].map(headerText);
    const keywordIndex = header.indexOf("연관키워드");
    const pcIndex = sub.findIndex((cell) => /^(?:월간검색수\()?pc\)?$/.test(cell));
    const mobileIndex = sub.findIndex((cell) => /^(?:월간검색수\()?(?:모바일|mobile)\)?$/.test(cell));
    const competitionIndex = header.indexOf("경쟁정도");
    if (pcIndex < 0 || mobileIndex < 0) throw new Error("월간검색수 PC·모바일 헤더를 확인해 주세요.");

    const data: KeywordVolume[] = [];
    for (const [index, row] of rows.slice(first + 2).entries()) {
      if (!row[keywordIndex]?.trim()) continue;
      try {
        data.push(keywordVolume(row[keywordIndex], row[pcIndex], row[mobileIndex], row[competitionIndex]));
      } catch (error) {
        throw new Error(`${first + index + 3}행: ${error instanceof Error ? error.message : "데이터를 확인해 주세요."}`);
      }
      if (data.length > MAX_KEYWORDS_PER_IMPORT) throw new Error("한 번에 키워드 10,000개까지 올릴 수 있습니다.");
    }
    if (!data.length) throw new Error("엑셀에서 키워드를 찾지 못했습니다.");
    return { seed: data[0].keyword, rows: data };
  }
  throw new Error("네이버 키워드 도구 엑셀의 연관키워드 및 월간검색수 헤더를 찾지 못했습니다.");
}
