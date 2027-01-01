import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { PGlite } from "@electric-sql/pglite";

const root = new URL("../", import.meta.url);
registerHooks({ resolve(specifier, context, next) {
  if (specifier.startsWith("@/")) return next(new URL(`${specifier.slice(2)}.ts`, root).href, context);
  if (specifier.startsWith(".") && context.parentURL?.startsWith("file:") && !path.extname(specifier)) {
    const candidate = new URL(`${specifier}.ts`, context.parentURL);
    if (existsSync(fileURLToPath(candidate))) return next(candidate.href, context);
  }
  return next(specifier, context);
} });

const { discountOf, indexPromo, itemsLabel, listPrice, optionUses, promoRows, readPromoData, setOptionPrice, setRowPrice, tabFilters } = await import("../lib/promo.ts");
const { promoDiff } = await import("../lib/promoDiff.ts");
const { commonItems, editorReducer, findGroup, findRow, setRowItems, toggleItem } = await import("../app/admin/(canvas)/promo/promoEditorState.ts");

const initial = JSON.parse(readFileSync(new URL("content/promo-initial.json", root), "utf8"));
const fresh = () => structuredClone(initial);
const check = (data) => readPromoData(data, { isPhoto: () => false });
const label = (data, row) => itemsLabel(indexPromo(data), row.items);
const rowNamed = (data, name) => [...promoRows(data)].find(({ row }) => label(data, row) === name);
const shown = (data, name) => { const { row } = rowNamed(data, name); return discountOf(listPrice(indexPromo(data), row.items), row.price); };

test("the first values are the mockup's and pass the server's check", () => {
  assert.deepEqual(initial, JSON.parse(readFileSync(new URL("docs/mockups/promotion/05-promo-data.json", root), "utf8")));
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
    (data) => { data.tabs[0].groups[1].id = data.tabs[0].groups[0].id; },
    (data) => { data.treatments[0].color = "red;}"; },
  ]) assert.throws(broken(change));
  const extra = fresh();
  extra.tabs[0].secret = "x";
  assert.deepEqual(check(extra), initial);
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
  data.tabs[0].title = "최고의 이벤트";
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
  assert.deepEqual(tabFilters(initial, indexPromo(initial), initial.tabs[0]).map(({ family }) => family).slice(0, 3), ["울쎄라", "써마지", "세르프"]);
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
