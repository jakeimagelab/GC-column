export type PopupAlignmentAxis = {
  origin: number;
  cardSize: number;
  travel: number;
  peerStarts?: number[];
};

export function alignPopupAxis(value: number, axis: PopupAlignmentAxis): { position: number; guide?: number } {
  const position = Math.max(0, Math.min(100, value));
  const { origin, cardSize, travel, peerStarts = [] } = axis;
  if (travel <= 0) return { position: Math.round(position) };

  const anchors = [
    { position: 0, guide: origin },
    { position: 50, guide: origin + (travel + cardSize) / 2 },
    { position: 100, guide: origin + travel + cardSize },
    ...peerStarts.map((guide) => ({ position: (guide - origin) * 100 / travel, guide })),
  ];
  let nearest: (typeof anchors)[number] | undefined;
  let distance = 8;
  for (const target of anchors) {
    if (target.position < 0 || target.position > 100) continue;
    const offset = Math.abs(target.position - position) * travel / 100;
    if (offset >= distance) continue;
    nearest = target;
    distance = offset;
  }
  return nearest ? { position: Math.round(nearest.position), guide: nearest.guide } : { position: Math.round(position) };
}
