import assert from "node:assert/strict";
import test from "node:test";

const { titleLines } = await import("../lib/titleLines.ts");

const lines = (title) => titleLines(title).map((line) => line.chunks.map((chunk) => chunk.text));
const rejoin = (title) => titleLines(title).map((line) => line.chunks.map((chunk) => chunk.text + chunk.sep).join("") + line.sep).join("");
const words = (text) => text.trim().split(/\s+/).filter(Boolean).length;

const samples = [
  "세르프(XERF)와 써마지FLX의 차이, 누구에게 맞을까요?",
  "세르프와 써마지의 차이는\n에너지가 닿는 깊이입니다",
  "울쎄라 300샷과 400샷, 효과 차이?",
  "리프팅 시술 후 냉찜질에 대해서 궁금한 점",
  "울쎄라 써마지, 어떤 시술이 내게 잘 맞을까?",
  "울쎄라 볼패임이 생기는 이유와 예방법",
  "울쎄라, 몇 샷이 적당할까?",
  "써마지FLX(Thermage FLX), 1,000샷이면 충분할까요? 원장이 답합니다",
  "리프팅, 왜?",
  "  앞뒤 공백이 있는 제목, 그대로 둘까요?  ",
];

test("titleLines keeps the title text exactly", () => {
  for (const sample of samples) assert.equal(rejoin(sample), sample);
});

test("the XERF title breaks into the fixed meaning units", () => {
  assert.deepEqual(lines("세르프(XERF)와 써마지FLX의 차이, 누구에게 맞을까요?"), [
    ["세르프(XERF)와", "써마지FLX의 차이,"],
    ["누구에게 맞을까요?"],
  ]);
  assert.deepEqual(lines("세르프와 써마지의 차이는\n에너지가 닿는 깊이입니다"), [
    ["세르프와", "써마지의 차이는"],
    ["에너지가", "닿는 깊이입니다"],
  ]);
});

test("other titles split at commas and question marks", () => {
  assert.deepEqual(lines("울쎄라 300샷과 400샷, 효과 차이?"), [["울쎄라", "300샷과 400샷,"], ["효과 차이?"]]);
  assert.deepEqual(lines("울쎄라 써마지, 어떤 시술이 내게 잘 맞을까?"), [["울쎄라 써마지,"], ["어떤 시술이", "내게 잘 맞을까?"]]);
  assert.equal(lines("써마지FLX(Thermage FLX), 1,000샷이면 충분할까요? 원장이 답합니다").length, 3, "no break inside brackets or between digits");
});

test("no chunk or phrase line leaves a single word on its own", () => {
  for (const sample of samples) {
    const layout = titleLines(sample);
    if (layout.length > 1) for (const line of layout) assert.ok(words(line.chunks.map((chunk) => chunk.text + chunk.sep).join("")) > 1, `${sample}: single-word phrase line`);
    for (const line of layout) line.chunks.forEach((chunk, index) => {
      if (index > 0) assert.ok(words(chunk.text) > 1, `${sample}: "${chunk.text}" would sit alone on a line`);
    });
  }
});

test("attached words stay with their neighbour", () => {
  for (const line of titleLines("리프팅 시술 후 냉찜질에 대해서 궁금한 점")) {
    for (const chunk of line.chunks) {
      assert.ok(!/^(후|점)(\s|$)/.test(chunk.text), `chunk starts with an attached word: ${chunk.text}`);
    }
  }
  for (const line of titleLines("울쎄라 써마지, 어떤 시술이 내게 잘 맞을까?")) {
    for (const chunk of line.chunks) assert.ok(!/(^|\s)(어떤|잘)$/.test(chunk.text), `chunk ends with a modifier: ${chunk.text}`);
  }
});
