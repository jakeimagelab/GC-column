import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { PGlite } from "@electric-sql/pglite";
import sharp from "sharp";

const root = new URL("../", import.meta.url);
registerHooks({ resolve(specifier, context, next) {
  if (specifier === "server-only") return { url: "data:text/javascript,", shortCircuit: true };
  if (specifier.startsWith("@/")) return next(new URL(`${specifier.slice(2)}.ts`, root).href, context);
  if (specifier.startsWith(".") && context.parentURL?.startsWith("file:") && !path.extname(specifier)) {
    const candidate = new URL(`${specifier}.ts`, context.parentURL);
    if (existsSync(fileURLToPath(candidate))) return next(candidate.href, context);
  }
  return next(specifier, context);
} });

const { cardPhotos, discountOf, indexPromo, itemsLabel, listPrice, optionUses, PROMO_PHOTO_BYTES, PROMO_PHOTO_EDGE, promoRows, publicPromo, readPromoData, setOptionPrice, setRowPrice, tabFilters, withTabDefaults } = await import("../lib/promo.ts");
const { prepareAdminWebp } = await import("../lib/adminImageUpload.ts");
const { promoDiff } = await import("../lib/promoDiff.ts");
const { commonItems, editorReducer, findGroup, findRow, setRowItems, toggleItem } = await import("../app/admin/(canvas)/promo/promoEditorState.ts");

const initial = JSON.parse(readFileSync(new URL("content/promo-initial.json", root), "utf8"));
const fresh = () => structuredClone(initial);
const check = (data) => readPromoData(data, { isPhoto: () => false });
const label = (data, row) => itemsLabel(indexPromo(data), row.items);
const rowNamed = (data, name) => [...promoRows(data)].find(({ row }) => label(data, row) === name);
const shown = (data, name) => { const { row } = rowNamed(data, name); return discountOf(listPrice(indexPromo(data), row.items), row.price); };

test("the first values are the mockup's and pass the server's check", () => {
  assert.deepEqual(initial, JSON.parse(readFileSync(new URL("docs/mockups/promotion/08-promo-data.json", root), "utf8")));
  assert.deepEqual(check(fresh()), initial);
});

test("정가 is the single prices added up and the discount is rounded down", () => {
  assert.deepEqual(shown(initial, "울쎄라 400샷 + 써마지 600샷"), { list: 3_090_000, percent: 11 });
  assert.deepEqual(discountOf(1_000_000, 710_000), { list: 1_000_000, percent: 29 });
  assert.equal(discountOf(1_000_000, 1_000_000), null);
  assert.equal(discountOf(1_000_000, 1_200_000), null);
});

test("one missing single price hides 정가 and the discount", () => {
  const { row } = [...promoRows(initial)].find(({ row: { items } }) => items.some((item) => indexPromo(initial).options.get(item.option)?.option.price === null));
  assert.equal(listPrice(indexPromo(initial), row.items), 0);
  assert.equal(discountOf(0, row.price), null);
});

test("price list tab and single price are the same value, both ways", () => {
  const data = fresh(), { row } = rowNamed(data, "써마지 600샷");
  const list = [...promoRows(data)].find(({ tab, row: entry }) => tab.priceList && label(data, entry) === "써마지 600샷").row;
  const option = list.items[0].option;
  setRowPrice(data, list.id, 2_200_000);
  assert.equal(indexPromo(data).options.get(option).option.price, 2_200_000);
  assert.deepEqual(shown(data, "울쎄라 400샷 + 써마지 600샷"), { list: 3_300_000, percent: 16 });
  setOptionPrice(data, option, 1_990_000);
  assert.equal(list.price, 1_990_000);
  assert.notEqual(row, list);
  check(data);
  list.price = 1;
  assert.throws(() => check(data), /price list/);
});

test("the server turns away broken data", () => {
  const broken = (change) => { const data = fresh(); change(data); return () => check(data); };
  for (const change of [
    (data) => { data.tabs = []; },
    (data) => { data.tabs[0].name = " "; },
    (data) => { data.tabs[0].photo = "https://example.com/a.webp"; },
    (data) => { data.tabs[0].groups[0].rows[0].price = 0; },
    (data) => { data.tabs[0].groups[0].rows[0].price = "100"; },
    (data) => { data.tabs[0].groups[0].rows[0].price = 1.5; },
    (data) => { data.tabs[0].groups[0].rows[0].items = []; },
    (data) => { data.tabs[0].groups[0].rows[0].items[0] = { option: "nothing" }; },
    (data) => { data.tabs[1].groups[1].id = data.tabs[1].groups[0].id; },
    (data) => { data.tabs[0].layout = "grid"; },
    (data) => { data.tabs[0].columns = 5; },
    (data) => { data.tabs[0].columns = "2"; },
    (data) => { data.tabs[0].photoPc = "https://example.com/a.webp"; },
    (data) => { data.tabs[0].photoMobile = ""; },
    (data) => { data.tabs[0].showDiscount = null; },
    (data) => { data.tabs[0].visible = 1; },
    (data) => { for (const tab of data.tabs) tab.visible = false; },
    (data) => { data.treatments[0].color = "red;}"; },
  ]) assert.throws(broken(change));
  const extra = fresh();
  extra.tabs[0].secret = "x";
  assert.deepEqual(check(extra), initial);
});

test("a page saved before the card design reads as the list it was", () => {
  const old = fresh();
  for (const tab of old.tabs) for (const field of ["layout", "columns", "photoPc", "photoMobile", "showDiscount", "visible"]) delete tab[field];
  for (const read of [withTabDefaults(old), check(old)]) {
    assert.equal(read.tabs.length, 4);
    for (const { layout, columns, photoPc, photoMobile, showDiscount, visible } of read.tabs) {
      assert.deepEqual({ layout, columns, photoPc, photoMobile, showDiscount, visible }, { layout: "list", columns: 2, photoPc: null, photoMobile: null, showDiscount: true, visible: true });
    }
  }
  assert.deepEqual(withTabDefaults(initial), initial);
  assert.deepEqual(promoDiff(withTabDefaults(old), withTabDefaults(structuredClone(old))), []);
});

test("patients are sent nothing of a hidden tab or a switched-off 정가", () => {
  const sent = publicPromo(initial), source = JSON.stringify(sent);
  assert.deepEqual(sent.tabs.map(({ name }) => name), ["신년 이벤트"]);
  for (const hidden of ["4주년", "첫 시술", "리프팅 금액 안내", "써마지", "시트팩", "1100000", "1990000"]) assert.ok(!source.includes(hidden), hidden);
  assert.deepEqual(sent.treatments.map(({ name, options }) => [name, options.map(({ label: size, price }) => [size, price])]), [["울쎄라", [["400샷", null]]], ["티타늄", [["80kJ", null]]]]);
  assert.equal(label(sent, sent.tabs[0].groups[0].rows[0]), "울쎄라 400샷");

  const open = fresh();
  for (const tab of open.tabs) tab.visible = true;
  const all = publicPromo(open);
  assert.deepEqual(shown(all, "울쎄라 400샷 + 써마지 600샷"), { list: 3_090_000, percent: 11 });
  assert.deepEqual(tabFilters(all, indexPromo(all), all.tabs[1]), tabFilters(open, indexPromo(open), open.tabs[1]));
  for (const tab of open.tabs) tab.visible = false;
  assert.equal(publicPromo(open), null);
});

test("the card photos: a phone without its own gets the PC one", () => {
  const [tab] = fresh().tabs;
  assert.deepEqual(cardPhotos(tab), { pc: "promo-newyear-pc.webp", mobile: "promo-newyear-mobile.webp" });
  assert.deepEqual(cardPhotos({ ...tab, photoPc: "a.webp", photoMobile: null }), { pc: "a.webp", mobile: "a.webp" });
});

test("switching the design keeps everything and is listed before saving", () => {
  const data = fresh(), tab = data.tabs[1];
  Object.assign(tab, { layout: "card", columns: 3, photoPc: "promo-newyear-pc.webp", showDiscount: false, visible: true });
  assert.deepEqual(promoDiff(initial, data).map(({ name, label: text, after }) => [name, text, after]), [
    ["4주년 이벤트", "디자인 변경", "카드형"], ["4주년 이벤트", "한 줄에 카드 수", "3개"], ["4주년 이벤트", "사진 변경", undefined],
    ["4주년 이벤트", "정가와 할인율", "숨김"], ["4주년 이벤트", "환자에게 보임", undefined],
  ]);
  assert.deepEqual(check(data).tabs[1].groups, initial.tabs[1].groups);
  assert.equal(check(data).tabs[1].photo, initial.tabs[1].photo);
});

test("promo photos are kept up to 2880px; every other upload stays at 1600px", async () => {
  const noise = randomBytes(3600 * 2400 * 3);
  const jpeg = await sharp(noise, { raw: { width: 3600, height: 2400, channels: 3 } }).resize(2880).jpeg({ quality: 75 }).toBuffer();
  const form = new FormData();
  form.set("photo", new File([jpeg], "photo.jpg", { type: "image/jpeg" }));
  assert.ok(jpeg.length > 1.7 * 1024 * 1024 && jpeg.length <= PROMO_PHOTO_BYTES, `${jpeg.length}`);
  await assert.rejects(prepareAdminWebp(form, "photo"), /Invalid image/);
  const large = await prepareAdminWebp(form, "photo", { maxBytes: PROMO_PHOTO_BYTES, maxEdge: PROMO_PHOTO_EDGE });
  const { width, height } = await sharp(large).metadata();
  assert.deepEqual([width, height], [2880, 1920]);
  assert.ok(large.length <= 4_194_304, `the bucket takes 4MB, got ${large.length}`);
  const small = new FormData();
  small.set("photo", new File([await sharp({ create: { width: 3000, height: 1000, channels: 3, background: "#b5a595" } }).jpeg().toBuffer()], "photo.jpg", { type: "image/jpeg" }));
  assert.equal((await sharp(await prepareAdminWebp(small, "photo")).metadata()).width, 1600);
});

test("changing a composition", () => {
  const data = fresh(), { row } = rowNamed(data, "울쎄라 400샷 + 써마지 600샷");
  const other = data.treatments.find(({ name }) => name === "온다");
  setRowItems(data, row.id, toggleItem(data, row.items, { treatment: other.id }));
  assert.equal(label(data, findRow(data, row.id).row), "울쎄라 400샷 + 써마지 600샷 + 온다 60kJ");
  assert.equal(findRow(data, row.id).row.price, 2_750_000);
  // In the price list tab the price follows the newly chosen treatment.
  const list = [...promoRows(data)].find(({ tab }) => tab.priceList).row;
  setRowItems(data, list.id, [{ option: other.options[0].id }]);
  assert.equal(findRow(data, list.id).row.price, other.options[0].price);
  check(data);
});

test("a service joins behind the treatments and leaves again", () => {
  const { row } = rowNamed(initial, "울쎄라 400샷 + 써마지 600샷"), service = initial.services[0].id;
  const added = toggleItem(initial, row.items, { service });
  assert.deepEqual(added.at(-1), { service });
  assert.deepEqual(toggleItem(initial, added, { service }), row.items);
});

test("a new row starts with what every row of its group shares", () => {
  const { group } = rowNamed(initial, "울쎄라 400샷 + 써마지 600샷");
  assert.equal(itemsLabel(indexPromo(initial), commonItems(group)), "울쎄라 400샷");
});

test("undo goes back one finished change at a time", () => {
  const first = { data: initial, last: initial, history: [] };
  const id = rowNamed(initial, "울쎄라 400샷 + 써마지 600샷").row.id;
  const price = (state) => findRow(state.data, id).row.price;
  const act = (state, ...actions) => actions.reduce(editorReducer, state);
  const set = (value) => ({ type: "update", recipe: (draft) => setRowPrice(draft, id, value) });
  const typed = act(first, set(2), set(26), set(2_600_000), { type: "commit" }, set(2_500_000), { type: "commit" }, { type: "commit" });
  assert.equal(typed.history.length, 2);
  const once = act(typed, { type: "undo" });
  assert.equal(price(once), 2_600_000);
  assert.deepEqual(act(once, { type: "undo" }).data, initial);
  assert.equal(price(first), 2_750_000);
});

test("the list before saving says what changed and warns without blocking", () => {
  assert.deepEqual(promoDiff(initial, fresh()), []);
  const data = fresh(), { row } = rowNamed(data, "울쎄라 400샷 + 써마지 600샷");
  setRowPrice(data, row.id, 1_000_000);
  data.tabs[1].title = "최고의 이벤트";
  const [price, title] = promoDiff(initial, data);
  assert.deepEqual([price.before, price.after], ["2,750,000원", "1,000,000원"]);
  assert.match(price.warnings[0], /절반보다 낮습니다/);
  assert.deepEqual([title.before, title.after], ["4주년 기념 이벤트", "최고의 이벤트"]);
  assert.ok(title.warnings.length);
  setRowPrice(data, row.id, 4_000_000);
  assert.match(promoDiff(initial, data)[0].warnings[0], /비쌉니다/);
  check(data);
});

test("added, copied, deleted and moved things are all listed", () => {
  const data = fresh(), { group } = rowNamed(data, "울쎄라 400샷 + 써마지 600샷");
  group.rows.splice(1, 0, { ...structuredClone(group.rows[0]), id: "r-copy" });
  const removed = group.rows.pop();
  group.rows.reverse();
  const labels = promoDiff(initial, data).map((change) => change.label);
  for (const wanted of ["새로 추가", "삭제", "시술 순서 변경"]) assert.ok(labels.includes(wanted), wanted);
  assert.equal(findGroup(data, group.id).group.rows.includes(removed), false);
});

test("treatments in use are counted, and the filters follow the rows", () => {
  const { row } = rowNamed(initial, "울쎄라 400샷 + 써마지 600샷");
  assert.ok(optionUses(initial, row.items[0].option) > 1);
  assert.deepEqual(tabFilters(initial, indexPromo(initial), initial.tabs[1]).map(({ family }) => family).slice(0, 3), ["울쎄라", "써마지", "세르프"]);
});

test("0016: saving, conflicts, the last 20 saves, and who may read", async () => {
  const db = new PGlite();
  await db.exec("create role anon; create role authenticated; create role service_role bypassrls; grant usage on schema public to anon, authenticated, service_role;");
  await db.exec(readFileSync(new URL("supabase/migrations/0016_promo_page.sql", root), "utf8"));
  const as = (role) => db.exec(`reset role; set role ${role}`);
  const manage = async (operation, version, data, published) =>
    (await db.query("select public.manage_promo_page($1, $2, $3, $4) as r", [operation, version, data && JSON.stringify(data), published])).rows[0].r;

  await as("service_role");
  assert.equal((await manage("publish", null, null, true)).result, "invalid");
  let { result, updated_at: version } = await manage("save", null, { n: 0 }, null);
  assert.equal(result, "saved");
  assert.equal((await manage("save", null, { n: 9 }, null)).result, "conflict");
  for (const role of ["anon", "authenticated"]) {
    await as(role);
    assert.equal((await db.query("select * from public.promo_page")).rows.length, 0, "private page");
  }
  await as("service_role");
  const published = await manage("publish", version, null, true);
  assert.deepEqual(published, { result: "saved", updated_at: version });
  for (let n = 1; n <= 25; n++) {
    const saved = await manage("save", version, { n }, null);
    assert.equal(saved.result, "saved");
    assert.equal((await manage("save", version, { n: -1 }, null)).result, "conflict");
    version = saved.updated_at;
  }
  const revisions = (await db.query("select (data->>'n')::int as n from public.promo_page_revisions order by id")).rows.map(({ n }) => n);
  assert.deepEqual(revisions, Array.from({ length: 20 }, (_, at) => at + 5));

  for (const role of ["anon", "authenticated"]) {
    await as(role);
    assert.deepEqual((await db.query("select data, published from public.promo_page")).rows, [{ data: { n: 25 }, published: true }]);
    await assert.rejects(db.query("update public.promo_page set published = false"), /permission denied/);
    await assert.rejects(db.query("select * from public.promo_page_revisions"), /permission denied/);
    await assert.rejects(manage("save", version, { n: 1 }, null), /permission denied/);
  }
});
