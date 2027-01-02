// The promo page (docs/mockups/promotion/03~08): its data, the prices worked
// out from it and the checks made before saving. Everything refers to
// everything else by id, never by name or position. Prices are numbers (원).

export type PromoOption = { id: string; label: string; price: number | null };
export type PromoTreatment = {
  id: string;
  name: string;
  kind: "lifting" | "other";
  family: string;
  color: string | null;
  chipText: string | null;
  onDark: string | null;
  options: PromoOption[];
};
export type PromoService = { id: string; name: string };
export type PromoItem = { option: string } | { service: string };
export type PromoRow = { id: string; items: PromoItem[]; price: number; note: string };
export type PromoGroup = { id: string; title: string; includedServices: string[]; rows: PromoRow[] };
export type PromoLayout = "card" | "list";
export type PromoTab = {
  id: string; name: string; title: string; note: string; priceList: boolean; groups: PromoGroup[];
  layout: PromoLayout;
  /** Cards in a row on a PC; a phone always has one. */
  columns: number;
  /** The list design's photo. */
  photo: string;
  /** The card design's photos, each shown whole. Null: see cardPhotos. */
  photoPc: string | null;
  photoMobile: string | null;
  /** 정가 and the discount beside each price. */
  showDiscount: boolean;
  /** A hidden tab is only in the editor: publicPromo leaves it out. */
  visible: boolean;
};
export type PromoData = { treatments: PromoTreatment[]; services: PromoService[]; filterOrder: string[]; tabs: PromoTab[] };

export const promoPhotos = ["promo-lobby.webp", "promo-reception.webp", "promo-waiting.webp"] as const;
const PHOTO_PC = "promo-newyear-pc.webp", PHOTO_MOBILE = "promo-newyear-mobile.webp";
export const PROMO_COLUMNS = [1, 2, 3, 4] as const;
/** A photo at the top of the page: its longer side, and the largest upload (server actions take 4MB). */
export const PROMO_PHOTO_EDGE = 2880;
export const PROMO_PHOTO_BYTES = 3.5 * 1024 * 1024;
export const PROMO_MAX_TABS = 8;
export const PROMO_MAX_PRICE = 999_999_999;
/** The longest each text may be: in the editor's fields and on the server. */
export const promoLimits = { tabName: 40, title: 80, note: 120, group: 80, name: 60, option: 40 } as const;
export const PROMO_PLAIN_DOT = "#cbbfb1";

const won = new Intl.NumberFormat("ko-KR");
export const formatWon = (price: number) => won.format(price);
export const parseWon = (text: string) => Number(text.replace(/\D/g, "").slice(0, 9));

export const isOptionItem = (item: PromoItem): item is { option: string } => "option" in item;
export const isDefaultPhoto = (photo: string) => (promoPhotos as readonly string[]).includes(photo);
/** Any photo that comes with the site, for either design. */
export const isSitePhoto = (photo: string) => isDefaultPhoto(photo) || photo === PHOTO_PC || photo === PHOTO_MOBILE;
export const promoPhotoSrc = (photo: string) => isSitePhoto(photo) ? `/uploads/promotion/${photo}` : photo;

/** What the card design shows: a phone without its own photo gets the PC one. */
export const cardPhotos = (tab: PromoTab) => ({ pc: tab.photoPc ?? PHOTO_PC, mobile: tab.photoMobile ?? tab.photoPc ?? PHOTO_MOBILE });

/** What a tab saved before the card design existed is read as. */
const tabDefaults = { layout: "list", columns: 2, photoPc: null, photoMobile: null, showDiscount: true, visible: true } satisfies Partial<PromoTab>;
export const withTabDefaults = (data: PromoData): PromoData => ({ ...data, tabs: data.tabs.map((tab) => ({ ...tabDefaults, ...tab })) });

export type PromoIndex = {
  options: Map<string, { treatment: PromoTreatment; option: PromoOption }>;
  services: Map<string, PromoService>;
};

export function indexPromo(data: PromoData): PromoIndex {
  return {
    options: new Map(data.treatments.flatMap((treatment) => treatment.options.map((option) => [option.id, { treatment, option }] as const))),
    services: new Map(data.services.map((service) => [service.id, service])),
  };
}

export function itemTreatment(index: PromoIndex, item: PromoItem) {
  return isOptionItem(item) ? index.options.get(item.option)?.treatment : undefined;
}

export function itemLabel(index: PromoIndex, item: PromoItem) {
  if (!isOptionItem(item)) return `${index.services.get(item.service)?.name ?? ""} 포함`;
  const found = index.options.get(item.option);
  return found ? `${found.treatment.name} ${found.option.label}`.trim() : "";
}

export const itemsLabel = (index: PromoIndex, items: PromoItem[]) => items.map((item) => itemLabel(index, item)).join(" + ");

/** 정가: the single prices added up, or 0 when any of them is missing. */
export function listPrice(index: PromoIndex, items: PromoItem[]) {
  const prices = items.filter(isOptionItem).map((item) => index.options.get(item.option)?.option.price);
  return prices.length && prices.every(Boolean) ? prices.reduce<number>((sum, price) => sum + (price ?? 0), 0) : 0;
}

/** What is shown beside a price: nothing unless 정가 is known and higher. */
export function discountOf(list: number, price: number) {
  // Whole numbers only: 1 - price / list can land just under the real percent.
  return list > price && price > 0 ? { list, percent: Math.floor(((list - price) * 100) / list) } : null;
}

export function rowFamilies(index: PromoIndex, row: PromoRow) {
  return [...new Set(row.items.flatMap((item) => itemTreatment(index, item)?.family ?? []))];
}

/** A group whose rows all start with the same coloured treatment takes its colour. */
export function groupColor(index: PromoIndex, group: PromoGroup) {
  const leads = new Set(group.rows.map((row) => {
    const first = row.items.find(isOptionItem);
    return first ? itemTreatment(index, first)?.family : undefined;
  }));
  if (leads.size !== 1) return null;
  const family = [...leads][0];
  return [...index.options.values()].find(({ treatment }) => treatment.family === family)?.treatment.onDark ?? null;
}

export type PromoFilter = { family: string; color: string | null; chipText: string | null };

export function tabFilters(data: PromoData, index: PromoIndex, tab: PromoTab): PromoFilter[] {
  const used = new Set(tab.groups.flatMap((group) => group.rows.flatMap((row) => rowFamilies(index, row))));
  const order = [...data.filterOrder.filter((family) => used.has(family)), ...[...used].filter((family) => !data.filterOrder.includes(family))];
  return order.map((family) => {
    const treatment = data.treatments.find((entry) => entry.family === family);
    return { family, color: treatment?.color ?? null, chipText: treatment?.chipText ?? null };
  });
}

/** "4주년 기념 이벤트" → big 4, 주년, then the bold second line. */
export function titleParts(title: string) {
  const [first = "", ...rest] = title.split(" ");
  const number = /^(\d+)(.*)$/.exec(first);
  return { number: number?.[1] ?? "", first: number ? number[2] : first, rest: rest.join(" ") };
}

export function* promoRows(data: PromoData) {
  for (const tab of data.tabs) for (const group of tab.groups) for (const row of group.rows) yield { tab, group, row };
}

/**
 * What patients are sent: the visible tabs and only what those need. The
 * single prices say what a hidden price list or a switched-off 정가 says, so
 * they stay on the server too. Null when no tab is visible.
 */
export function publicPromo(data: PromoData): PromoData | null {
  const tabs = data.tabs.filter((tab) => tab.visible);
  if (!tabs.length) return null;
  const options = new Set<string>(), priced = new Set<string>(), services = new Set<string>();
  for (const { tab, group, row } of promoRows({ ...data, tabs })) {
    for (const id of group.includedServices) services.add(id);
    for (const item of row.items) {
      if (!isOptionItem(item)) { services.add(item.service); continue; }
      options.add(item.option);
      if (tab.showDiscount) priced.add(item.option);
    }
  }
  const treatments = data.treatments.flatMap((treatment) => {
    const used = treatment.options.filter(({ id }) => options.has(id));
    return used.length ? [{ ...treatment, options: used.map((option) => priced.has(option.id) ? option : { ...option, price: null }) }] : [];
  });
  const families = new Set(treatments.map(({ family }) => family));
  return { tabs, treatments, services: data.services.filter(({ id }) => services.has(id)), filterOrder: data.filterOrder.filter((family) => families.has(family)) };
}

// ---- Changes. These write to a copy the caller has already made. ----

/** The option whose single price this row shows, when it is a price list row. */
export function priceListOption(tab: PromoTab, row: PromoRow) {
  const options = row.items.filter(isOptionItem);
  return tab.priceList && options.length === 1 ? options[0].option : null;
}

/** 단일 금액 = the price list tab's price: both always change together. */
export function setOptionPrice(draft: PromoData, optionId: string, price: number | null) {
  const found = indexPromo(draft).options.get(optionId);
  if (!found) return;
  found.option.price = price || null;
  if (!price) return;
  for (const { tab, row } of promoRows(draft)) if (priceListOption(tab, row) === optionId) row.price = price;
}

export function setRowPrice(draft: PromoData, rowId: string, price: number) {
  for (const { tab, row } of promoRows(draft)) {
    if (row.id !== rowId) continue;
    row.price = price;
    const option = priceListOption(tab, row);
    if (option) setOptionPrice(draft, option, price);
    return;
  }
}

export function optionUses(data: PromoData, optionId: string) {
  return [...promoRows(data)].filter(({ row }) => row.items.some((item) => isOptionItem(item) && item.option === optionId)).length;
}

export function serviceUses(data: PromoData, serviceId: string) {
  return [...promoRows(data)].filter(({ row }) => row.items.some((item) => !isOptionItem(item) && item.service === serviceId)).length
    + data.tabs.flatMap((tab) => tab.groups).filter((group) => group.includedServices.includes(serviceId)).length;
}

// ---- Checks on the server before anything is stored. ----

type Check = { isPhoto: (photo: string) => boolean };

/** Returns a clean copy with only the known fields, or throws. */
export function readPromoData(value: unknown, { isPhoto }: Check): PromoData {
  const fail = (what: string): never => { throw new Error(`Invalid promo data: ${what}`); };
  const ids = new Set<string>();
  const object = (entry: unknown, what: string) =>
    entry && typeof entry === "object" && !Array.isArray(entry) ? entry as Record<string, unknown> : fail(what);
  const list = (entry: unknown, max: number, what: string) => Array.isArray(entry) && entry.length <= max ? entry as unknown[] : fail(what);
  const text = (entry: unknown, max: number, what: string, required = false) => {
    if (typeof entry !== "string" || entry.length > max || /[\0\r\n]/.test(entry)) return fail(what);
    const clean = entry.trim();
    return required && !clean ? fail(what) : clean;
  };
  const id = (entry: unknown, what: string) => {
    if (typeof entry !== "string" || !/^[A-Za-z0-9-]{1,60}$/.test(entry) || ids.has(entry)) return fail(what);
    ids.add(entry);
    return entry;
  };
  const price = (entry: unknown, what: string) =>
    typeof entry === "number" && Number.isInteger(entry) && entry > 0 && entry <= PROMO_MAX_PRICE ? entry : fail(what);
  const color = (entry: unknown) => entry === null ? null
    : typeof entry === "string" && /^#[0-9a-f]{6}$/i.test(entry) ? entry : fail("color");

  const root = object(value, "root");
  const treatments = list(root.treatments, 200, "treatments").map((entry): PromoTreatment => {
    const row = object(entry, "treatment");
    const options = list(row.options, 30, "options").map((option): PromoOption => {
      const cell = object(option, "option");
      return { id: id(cell.id, "option id"), label: text(cell.label, promoLimits.option, "option label"), price: cell.price === null ? null : price(cell.price, "option price") };
    });
    if (!options.length) fail("options");
    return {
      id: id(row.id, "treatment id"), name: text(row.name, promoLimits.name, "treatment name", true),
      kind: row.kind === "lifting" || row.kind === "other" ? row.kind : fail("kind"),
      family: text(row.family, 60, "family", true),
      color: color(row.color), chipText: color(row.chipText), onDark: color(row.onDark), options,
    };
  });
  const services = list(root.services, 60, "services").map((entry): PromoService => {
    const row = object(entry, "service");
    return { id: id(row.id, "service id"), name: text(row.name, promoLimits.name, "service name", true) };
  });
  const optionIds = new Set(treatments.flatMap((treatment) => treatment.options.map((option) => option.id)));
  const serviceIds = new Set(services.map((service) => service.id));

  const tabs = list(root.tabs, PROMO_MAX_TABS, "tabs").map((entry): PromoTab => {
    const tab = object(entry, "tab");
    const photo = (entry: unknown) => typeof entry === "string" && (isSitePhoto(entry) || isPhoto(entry)) ? entry : fail("photo");
    // Left out by pages saved before the card design; anything else must be right.
    const { layout, columns, photoPc, photoMobile, showDiscount, visible } = { ...tabDefaults, ...Object.fromEntries(Object.entries(tab).filter(([, entry]) => entry !== undefined)) } as Record<string, unknown>;
    const flag = (entry: unknown, what: string) => typeof entry === "boolean" ? entry : fail(what);
    return {
      id: id(tab.id, "tab id"), name: text(tab.name, promoLimits.tabName, "tab name", true), title: text(tab.title, promoLimits.title, "title", true),
      note: text(tab.note, promoLimits.note, "tab note"), photo: photo(tab.photo),
      layout: layout === "card" || layout === "list" ? layout : fail("layout"),
      columns: PROMO_COLUMNS.find((count) => count === columns) ?? fail("columns"),
      photoPc: photoPc === null ? null : photo(photoPc), photoMobile: photoMobile === null ? null : photo(photoMobile),
      showDiscount: flag(showDiscount, "showDiscount"), visible: flag(visible, "visible"),
      priceList: flag(tab.priceList, "priceList"),
      groups: list(tab.groups, 60, "groups").map((group): PromoGroup => {
        const box = object(group, "group");
        const included = list(box.includedServices, 60, "included services").map((service) =>
          typeof service === "string" && serviceIds.has(service) ? service : fail("included service"));
        return {
          id: id(box.id, "group id"), title: text(box.title, promoLimits.group, "group title", true), includedServices: [...new Set(included)],
          rows: list(box.rows, 100, "rows").map((line): PromoRow => {
            const row = object(line, "row");
            const items = list(row.items, 20, "items").map((item): PromoItem => {
              const cell = object(item, "item");
              if (typeof cell.option === "string" && optionIds.has(cell.option)) return { option: cell.option };
              if (typeof cell.service === "string" && serviceIds.has(cell.service)) return { service: cell.service };
              return fail("item");
            });
            if (!items.some(isOptionItem)) fail("row without a treatment");
            return { id: id(row.id, "row id"), items, price: price(row.price, "row price"), note: text(row.note, promoLimits.note, "row note") };
          }),
        };
      }),
    };
  });
  if (!tabs.some((tab) => tab.visible)) fail("tabs");

  const data: PromoData = {
    treatments, services, tabs,
    filterOrder: list(root.filterOrder, 200, "filter order").map((family) => text(family, 60, "filter order", true)),
  };
  const index = indexPromo(data);
  for (const { tab, row } of promoRows(data)) {
    const option = priceListOption(tab, row);
    if (option && index.options.get(option)?.option.price !== row.price) fail("price list");
  }
  return data;
}
