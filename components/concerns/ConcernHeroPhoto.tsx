import Image from "next/image";
import { concernsPage } from "@/content/concerns";
import { heroMarks } from "@/content/concern-marks";
import { PenMarks } from "./PenMarks";
import styles from "./ConcernHeroPhoto.module.css";

// The first screen's photo and the pen memo on it. To change the photo, replace
// `hero.photo` in content/concerns.ts and `heroMarks` in content/concern-marks.ts
// (drawn on a 960 x 720 picture); without marks, only the photo shows.
export function ConcernHeroPhoto() {
  const { photo } = concernsPage.hero;
  return (
    <div className={styles.frame} role="img" aria-label={photo.label}>
      <div className={styles.picture}>
        <Image src={photo.src} alt="" width={960} height={720} preload sizes="(max-width: 900px) 104vw, 80vw" />
        {heroMarks.length ? <svg viewBox="0 0 960 720" aria-hidden="true" data-drawing=""><g className={styles.ink}><PenMarks id="concern-hero-pen" marks={heroMarks} /></g></svg> : null}
      </div>
    </div>
  );
}
