// Cropping a column picture (자르기). The uncropped picture is never changed:
// a crop is a new file, and the figure keeps where it came from
// (figure.original) and which part it shows (figure.crop), so cropping again
// always starts from the original. All positions are pixels of the original.

import type { ColumnFigureCrop, ColumnFigureImage, ColumnFigurePin } from "@/content/types";

export type CropRatio = ColumnFigureCrop["ratio"];
export type CropBox = Pick<ColumnFigureCrop, "x" | "y" | "width" | "height">;
export type PictureSize = { width: number; height: number };
/** Which edges move: -1 left/top, 1 right/bottom, 0 neither. */
export type CropHandle = { x: -1 | 0 | 1; y: -1 | 0 | 1 };

export const cropRatios: { value: CropRatio; label: string; ratio?: number }[] = [
  { value: "free", label: "자유" },
  { value: "3:2", label: "3:2", ratio: 3 / 2 },
  { value: "2:3", label: "2:3", ratio: 2 / 3 },
  { value: "16:9", label: "16:9", ratio: 16 / 9 },
  { value: "1:1", label: "1:1", ratio: 1 },
];
export const ratioOf = (value: CropRatio) => cropRatios.find((item) => item.value === value)?.ratio;

/** Pictures are stored at most this large (same as uploading). */
export const MAX_PICTURE_SIDE = 2400;
/** The smallest side of a crop, unless the picture itself is smaller. */
export const MIN_CROP_SIDE = 100;

const clamp = (value: number, low: number, high: number) => Math.min(Math.max(value, low), Math.max(low, high));
export const minCropSide = (picture: PictureSize, wanted = MIN_CROP_SIDE) => Math.min(Math.max(MIN_CROP_SIDE, wanted), picture.width, picture.height);
export const fullBox = ({ width, height }: PictureSize): CropBox => ({ x: 0, y: 0, width, height });
export const isFullBox = (box: CropBox, picture: PictureSize) => box.x === 0 && box.y === 0 && box.width === picture.width && box.height === picture.height;

/** The largest centred box of a ratio. */
export function fitRatio(picture: PictureSize, ratio: number): CropBox {
  const width = Math.min(picture.width, picture.height * ratio), height = width / ratio;
  return { x: (picture.width - width) / 2, y: (picture.height - height) / 2, width, height };
}

export function moveBox(box: CropBox, dx: number, dy: number, picture: PictureSize): CropBox {
  return { ...box, x: clamp(box.x + dx, 0, picture.width - box.width), y: clamp(box.y + dy, 0, picture.height - box.height) };
}

export function resizeBox(box: CropBox, handle: CropHandle, dx: number, dy: number, picture: PictureSize, ratio?: number, minimum = minCropSide(picture)): CropBox {
  const right = box.x + box.width, bottom = box.y + box.height;
  if (!ratio) {
    const x = handle.x < 0 ? clamp(box.x + dx, 0, right - minimum) : box.x;
    const y = handle.y < 0 ? clamp(box.y + dy, 0, bottom - minimum) : box.y;
    return { x, y, width: (handle.x > 0 ? clamp(right + dx, box.x + minimum, picture.width) : right) - x, height: (handle.y > 0 ? clamp(bottom + dy, box.y + minimum, picture.height) : bottom) - y };
  }
  // Room on each axis: up to the picture's edge from the fixed side, or the
  // whole axis when that axis only follows along (an edge handle).
  const roomX = handle.x > 0 ? picture.width - box.x : handle.x < 0 ? right : picture.width;
  const roomY = handle.y > 0 ? picture.height - box.y : handle.y < 0 ? bottom : picture.height;
  const byX = box.width + handle.x * dx, byY = (box.height + handle.y * dy) * ratio;
  const wanted = handle.x && handle.y ? Math.max(byX, byY) : handle.x ? byX : byY;
  const smallest = Math.max(minimum, minimum * ratio);
  const width = clamp(wanted, Math.min(smallest, roomX, roomY * ratio), Math.min(roomX, roomY * ratio)), height = width / ratio;
  const x = handle.x < 0 ? right - width : handle.x > 0 ? box.x : clamp(box.x + (box.width - width) / 2, 0, picture.width - width);
  const y = handle.y < 0 ? bottom - height : handle.y > 0 ? box.y : clamp(box.y + (box.height - height) / 2, 0, picture.height - height);
  return { x, y, width, height };
}

/** Whole pixels, inside the picture. */
export function roundBox(box: CropBox, picture: PictureSize): CropBox {
  const width = clamp(Math.round(box.width), 1, picture.width), height = clamp(Math.round(box.height), 1, picture.height);
  return { x: clamp(Math.round(box.x), 0, picture.width - width), y: clamp(Math.round(box.y), 0, picture.height - height), width, height };
}

/** The stored size of a crop: large ones are scaled down like uploads. */
export function croppedSize(box: PictureSize): PictureSize {
  const scale = Math.min(1, MAX_PICTURE_SIDE / Math.max(box.width, box.height));
  return { width: Math.max(1, Math.round(box.width * scale)), height: Math.max(1, Math.round(box.height * scale)) };
}

/** Pins keep pointing at the same spot; the ones cut away are counted. */
export function movePins(pins: ColumnFigurePin[], from: CropBox, to: CropBox) {
  const kept: ColumnFigurePin[] = [];
  const percent = (value: number, start: number, length: number) => (value - start) / length * 100;
  const outside = (value: number) => value < -0.01 || value > 100.01;
  const tidy = (value: number) => Math.round(clamp(value, 0, 100) * 10000) / 10000;
  for (const pin of pins) {
    const x = percent(from.x + pin.x / 100 * from.width, to.x, to.width), y = percent(from.y + pin.y / 100 * from.height, to.y, to.height);
    if (!outside(x) && !outside(y)) kept.push({ ...pin, x: tidy(x), y: tidy(y) });
  }
  return { pins: kept, lost: pins.length - kept.length };
}

const whole = (value: unknown, low: number, high: number): value is number => typeof value === "number" && Number.isInteger(value) && value >= low && value <= high;

/** Checks a crop against the picture it is taken from. Throws when it does not fit. */
export function checkedCrop(value: unknown, picture: PictureSize): ColumnFigureCrop {
  const crop = value as ColumnFigureCrop | null;
  if (!crop || typeof crop !== "object" || !cropRatios.some((item) => item.value === crop.ratio) ||
      !whole(crop.width, 1, picture.width) || !whole(crop.height, 1, picture.height) ||
      !whole(crop.x, 0, picture.width - crop.width) || !whole(crop.y, 0, picture.height - crop.height)) throw new Error("invalid crop");
  return { x: crop.x, y: crop.y, width: crop.width, height: crop.height, ratio: crop.ratio };
}

/** The editing data a cropped figure carries; nothing for an uncropped one. */
export function checkedCropDetails(figure: Pick<ColumnFigureImage, "original" | "crop">): Pick<ColumnFigureImage, "original" | "crop"> {
  if (figure.original == null && figure.crop == null) return {};
  const original = figure.original;
  if (!original || typeof original.src !== "string" || !original.src || original.src.length > 1500 || original.src.includes("\0") ||
      !whole(original.width, 1, 12000) || !whole(original.height, 1, 12000)) throw new Error("invalid original picture");
  return { original: { src: original.src, width: original.width, height: original.height }, crop: checkedCrop(figure.crop, original) };
}
