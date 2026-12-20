export const ga4Periods = [
  { key: "today", label: "오늘", days: 1 },
  { key: "7d", label: "최근 7일", days: 7 },
  { key: "30d", label: "최근 30일", days: 30 },
] as const;

export type Ga4Period = (typeof ga4Periods)[number]["key"];
const seoulDate = new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Seoul" });

export function shiftDay(date: string, days: number) {
  const utc = new Date(`${date}T00:00:00Z`);
  utc.setUTCDate(utc.getUTCDate() + days);
  return utc.toISOString().slice(0, 10);
}

export function ga4DateRanges(period: Ga4Period, now = new Date()) {
  const days = ga4Periods.find(({ key }) => key === period)!.days;
  const endDate = seoulDate.format(now);
  return {
    current: { startDate: shiftDay(endDate, 1 - days), endDate },
    previous: { startDate: shiftDay(endDate, 1 - days * 2), endDate: shiftDay(endDate, -days) },
  };
}
