import { findAdRuleWarnings } from "./adRules";
import { formatWon, indexPromo, itemsLabel, listPrice, promoRows, type PromoData, type PromoIndex, type PromoRow } from "./promo";

export type PromoChange = {
  name: string;
  /** Said instead of "이전 → 이후" when there is no earlier value to show. */
  label?: string;
  before?: string;
  after?: string;
  warnings: string[];
};

const wonText = (price: number | null) => price ? `${formatWon(price)}원` : "금액 없음";

function priceWarning(index: PromoIndex, row: PromoRow) {
  const list = listPrice(index, row.items);
  if (!list || row.price === list) return "";
  if (row.price > list) return "따로 받을 때보다 비쌉니다.";
  return row.price < list / 2 ? "정가의 절반보다 낮습니다. 금액을 다시 봐 주세요." : "";
}

const adWarnings = (...texts: string[]) => texts.flatMap((text) => findAdRuleWarnings(text).map(({ match, reason }) => `‘${match}’: ${reason}`));

/** Same members in a different order (added and removed ones do not count). */
function reordered(before: { id: string }[], after: { id: string }[]) {
  const now = new Set(after.map(({ id }) => id)), then = new Set(before.map(({ id }) => id));
  return before.filter(({ id }) => now.has(id)).map(({ id }) => id).join() !== after.filter(({ id }) => then.has(id)).map(({ id }) => id).join();
}

/** What saving would change, in the order the editor lists it. */
export function promoDiff(saved: PromoData, data: PromoData): PromoChange[] {
  const changes: PromoChange[] = [];
  const add = (change: Omit<PromoChange, "warnings">, ...warnings: string[]) => changes.push({ ...change, warnings: warnings.filter(Boolean) });
  const edited = (name: string, before: string, after: string) => {
    if (before !== after) add({ name, before: before || "없음", after: after || "없음" }, ...adWarnings(after));
  };
  const was = indexPromo(saved), is = indexPromo(data);

  const oldTreatments = new Map(saved.treatments.map((treatment) => [treatment.id, treatment]));
  const newTreatments = new Set(data.treatments.map(({ id }) => id));
  for (const treatment of data.treatments) {
    const before = oldTreatments.get(treatment.id);
    if (!before) add({ name: treatment.name, label: "새 시술" }, ...adWarnings(treatment.name));
    for (const option of treatment.options) {
      const old = was.options.get(option.id)?.option;
      const name = `${treatment.name} ${option.label}`.trim();
      if (old) {
        edited(`${treatment.name} 용량`, old.label, option.label);
        if (old.price !== option.price) add({ name: `${name} 단일 금액`, before: wonText(old.price), after: wonText(option.price) });
      } else if (before || option.label || option.price) {
        add({ name, label: "새 용량", after: wonText(option.price) }, ...adWarnings(option.label));
      }
    }
  }
  for (const treatment of saved.treatments) {
    if (!newTreatments.has(treatment.id)) { add({ name: treatment.name, label: "시술 삭제" }); continue; }
    for (const option of treatment.options) if (!is.options.has(option.id)) add({ name: `${treatment.name} ${option.label}`.trim(), label: "용량 삭제" });
  }
  for (const service of data.services) if (!was.services.has(service.id)) add({ name: service.name, label: "새 서비스" }, ...adWarnings(service.name));
  for (const service of saved.services) if (!is.services.has(service.id)) add({ name: service.name, label: "서비스 삭제" });

  const oldRows = new Map([...promoRows(saved)].map(({ row }) => [row.id, row]));
  const rowIds = new Set<string>();
  for (const { tab, row } of promoRows(data)) {
    rowIds.add(row.id);
    const old = oldRows.get(row.id), name = itemsLabel(is, row.items), warning = priceWarning(is, row);
    if (!old) { add({ name, label: "새로 추가", after: wonText(row.price) }, warning, ...adWarnings(row.note)); continue; }
    const oldName = itemsLabel(was, old.items);
    const recomposed = JSON.stringify(old.items) !== JSON.stringify(row.items);
    if (recomposed) add({ name: "시술 구성", before: oldName, after: name }, old.price === row.price ? warning : "");
    // A price list row says the same as the single price, listed above.
    if (old.price !== row.price && (!tab.priceList || recomposed)) add({ name, before: wonText(old.price), after: wonText(row.price) }, warning);
    else if (!recomposed && warning && warning !== priceWarning(was, old)) {
      add({ name: `${name} 정가`, before: wonText(listPrice(was, old.items)), after: wonText(listPrice(is, row.items)) }, warning);
    }
    edited(`${name} 설명`, old.note, row.note);
  }
  for (const [id, row] of oldRows) if (!rowIds.has(id)) add({ name: itemsLabel(was, row.items), label: "삭제" });

  const oldTabs = new Map(saved.tabs.map((tab) => [tab.id, tab]));
  const oldGroups = new Map(saved.tabs.flatMap((tab) => tab.groups).map((group) => [group.id, group]));
  const groupIds = new Set(data.tabs.flatMap((tab) => tab.groups).map(({ id }) => id));
  const included = (index: PromoIndex, ids: string[]) => ids.map((id) => index.services.get(id)?.name ?? "").join(", ");
  for (const tab of data.tabs) {
    const oldTab = oldTabs.get(tab.id);
    if (!oldTab) add({ name: tab.name, label: "새 탭" }, ...adWarnings(tab.name, tab.title, tab.note));
    else {
      edited("탭 이름", oldTab.name, tab.name);
      edited("제목", oldTab.title, tab.title);
      edited("기간, 안내 문구", oldTab.note, tab.note);
      if (oldTab.layout !== tab.layout) add({ name: tab.name, label: "디자인 변경", after: tab.layout === "card" ? "카드형" : "목록형" });
      if (oldTab.columns !== tab.columns) add({ name: tab.name, label: "한 줄에 카드 수", after: `${tab.columns}개` });
      if (oldTab.photo !== tab.photo || oldTab.photoPc !== tab.photoPc || oldTab.photoMobile !== tab.photoMobile) add({ name: tab.name, label: "사진 변경" });
      if (oldTab.showDiscount !== tab.showDiscount) add({ name: tab.name, label: "정가와 할인율", after: tab.showDiscount ? "보임" : "숨김" });
      if (oldTab.visible !== tab.visible) add({ name: tab.name, label: tab.visible ? "환자에게 보임" : "환자에게 숨김" });
      if (reordered(oldTab.groups, tab.groups)) add({ name: tab.name, label: "묶음 순서 변경" });
    }
    for (const group of tab.groups) {
      const old = oldGroups.get(group.id);
      if (!old) { add({ name: group.title, label: "새 묶음", ...(group.rows.length ? {} : { after: "아직 시술이 없습니다" }) }, ...adWarnings(group.title)); continue; }
      edited("묶음 이름", old.title, group.title);
      edited(`${group.title} 포함 서비스`, included(was, old.includedServices), included(is, group.includedServices));
      if (reordered(old.rows, group.rows)) add({ name: group.title, label: "시술 순서 변경" });
    }
  }
  for (const [id, group] of oldGroups) if (!groupIds.has(id)) add({ name: group.title, label: "묶음 삭제" });
  for (const [id, tab] of oldTabs) if (!data.tabs.some((entry) => entry.id === id)) add({ name: tab.name, label: "탭 삭제" });
  if (!changes.length && JSON.stringify(saved) !== JSON.stringify(data)) add({ name: "시술 목록", label: "변경" });
  return changes;
}
