import Image from "next/image";
import styles from "./ClinicMapGuide.module.css";

const clinicMapSource = "/uploads/gloryclinic-location-map.svg";

export function clinicMapCanvasSource(src: string) {
  return src === clinicMapSource ? "/uploads/gloryclinic-location-map-canvas.svg" : src;
}

export function ClinicMapGuide({ src, compact = false }: { src: string | null; compact?: boolean }) {
  if (src !== clinicMapSource) return null;

  return <Image
    className={`${styles.guide} ${compact ? styles.compact : ""}`}
    src="/uploads/gloryclinic-location-map-guide.svg"
    alt="도보 · 4번 출구 → 건물 입구. 차량 · 건물 오른쪽 골목 → 발렛"
    width={314}
    height={100}
    unoptimized
    draggable={false}
    data-clinic-map-guide
  />;
}
