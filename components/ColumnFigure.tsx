import Image from "next/image";
import type { ColumnFigureImage } from "@/content/types";
import { sizedColumnFigure } from "@/lib/columnWebzine";
import styles from "@/app/column/[slug]/page.module.css";

export function ColumnFigure({ figure: input, number }: { figure: ColumnFigureImage; number: number }) {
  const figure = sizedColumnFigure(input);
  const size = figure.size ?? "body";
  const pins = figure.pins ?? [];
  return <figure className={`${styles.webzineFigure} ${size === "wide" ? styles.wide : size === "small" ? styles.smallFigure : ""}`} data-column-figure={number} data-figure-size={size}>
    <div className={styles.figureImage}>
      <div className={styles.figureMedia}>
        <Image src={figure.src} alt={figure.alt || figure.caption} width={figure.width || 1200} height={figure.height || 900}
          sizes={size === "wide" ? "(max-width: 1040px) 100vw, 1040px" : size === "small" ? "(max-width: 720px) 50vw, 360px" : "(max-width: 720px) 100vw, 720px"} unoptimized />
      </div>
      {pins.map((pin, index) => <span aria-hidden="true" className={styles.figurePin} key={index} style={{ left: `${pin.x}%`, top: `${pin.y}%` }}>{index + 1}</span>)}
    </div>
    <figcaption><span><b>그림 {number}.</b> {figure.caption}{figure.aiGenerated ? " · AI 생성 이미지" : ""}</span>{figure.source ? <small>자료: {figure.source}</small> : null}</figcaption>
    {pins.length ? <ol className={styles.figureLegend}>{pins.map((pin, index) => <li key={index}><b>{index + 1}</b><span>{pin.label}</span></li>)}</ol> : null}
  </figure>;
}
