import { indexPromo, isOptionItem, listPrice, priceListOption, promoRows, setOptionPrice, type PromoData, type PromoGroup, type PromoItem, type PromoRow } from "@/lib/promo";

/** What the panel is showing. */
export type Selection =
  | { type: "tab"; tabId: string }
  | { type: "group"; groupId: string }
  | { type: "row"; groupId: string; rowId: string }
  | { type: "new"; groupId: string; items: PromoItem[]; price: number; note: string; typed: boolean };

export type Recipe = (draft: PromoData) => void;
export type EditorState = { data: PromoData; last: PromoData; history: PromoData[] };
export type EditorAction = { type: "update"; recipe: Recipe } | { type: "commit" } | { type: "undo" };

const same = (a: PromoData, b: PromoData) => a === b || JSON.stringify(a) === JSON.stringify(b);

// `data` follows every key press; one undo step is what happened between two
// commits (a finished field, a button, a drop).
export function editorReducer(state: EditorState, action: EditorAction): EditorState {
  if (action.type === "update") {
    const data = structuredClone(state.data);
    action.recipe(data);
    return { ...state, data };
  }
  const committed = same(state.data, state.last) ? { ...state, data: state.last } : { data: state.data, last: state.data, history: [...state.history, state.last] };
  if (action.type === "commit") return committed;
  const previous = committed.history.at(-1);
  return previous ? { data: previous, last: previous, history: committed.history.slice(0, -1) } : committed;
}

export const newId = (kind: "t" | "o" | "v" | "c" | "s" | "r") => `${kind}-${crypto.randomUUID()}`;

export function findTab(data: PromoData, tabId: string) {
  return data.tabs.find((tab) => tab.id === tabId);
}

export function findGroup(data: PromoData, groupId: string) {
  for (const tab of data.tabs) {
    const at = tab.groups.findIndex((group) => group.id === groupId);
    if (at >= 0) return { tab, group: tab.groups[at], at };
  }
}

export function findRow(data: PromoData, rowId: string) {
  for (const { tab, group, row } of promoRows(data)) if (row.id === rowId) return { tab, group, row, at: group.rows.indexOf(row) };
}

export function move<T>(list: T[], from: number, to: number) {
  if (from < 0 || to < 0 || from >= list.length || to >= list.length) return;
  list.splice(to, 0, ...list.splice(from, 1));
}

/** New composition. In the price list tab its price follows the single price. */
export function setRowItems(draft: PromoData, rowId: string, items: PromoItem[]) {
  const found = findRow(draft, rowId);
  if (!found) return;
  const { tab, row } = found, index = indexPromo(draft);
  row.items = items;
  if (!tab.priceList) return;
  const option = priceListOption(tab, row), sum = listPrice(index, items);
  if (sum) row.price = sum;
  else if (option) setOptionPrice(draft, option, row.price);
}

/** Adds or takes away one treatment or service; treatments stay in front. */
export function toggleItem(data: PromoData, items: PromoItem[], pick: { treatment: string } | { service: string }): PromoItem[] {
  const index = indexPromo(data);
  const matches = (item: PromoItem) => "treatment" in pick
    ? isOptionItem(item) && index.options.get(item.option)?.treatment.id === pick.treatment
    : !isOptionItem(item) && item.service === pick.service;
  if (items.some(matches)) return items.filter((item) => !matches(item));
  let added: PromoItem;
  if ("service" in pick) added = { service: pick.service };
  else {
    const options = data.treatments.find(({ id }) => id === pick.treatment)?.options ?? [];
    added = { option: (options.find(({ price }) => price) ?? options[0]).id };
  }
  const next = [...items, added];
  return [...next.filter(isOptionItem), ...next.filter((item) => !isOptionItem(item))];
}

/** A new row starts with the treatments every row of the group already has. */
export function commonItems(group: PromoGroup): PromoItem[] {
  const [first, ...rest] = group.rows;
  if (!rest.length) return [];
  const has = (row: PromoRow, option: string) => row.items.some((item) => isOptionItem(item) && item.option === option);
  return first.items.filter((item) => isOptionItem(item) && rest.every((row) => has(row, item.option)));
}
