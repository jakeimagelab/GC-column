import type { CSSProperties } from "react";
import type { PenMark } from "@/content/concern-marks";
import styles from "./PenMarks.module.css";

// Seconds between two letters of a handwritten note.
const LETTER = .055;
// Sizes are variables, so that the place a mark is used in can set its own.
const wide = (width: number) => ({ "--width": width }) as CSSProperties;
const time = (at: number, takes?: number) => ({ "--d": `${+at.toFixed(3)}s`, ...(takes ? { "--u": `${takes}s` } : {}) }) as CSSProperties;

// Gold pen lines and handwriting, for an SVG. They are drawn while a parent has
// `data-drawing`, and start again each time it gets it.
export function PenMarks({ id, marks }: { id: string; marks: PenMark[] }) {
  return marks.map((mark, index) => {
    if (mark.kind === "note") {
      return (
        <text key={index} className={`${styles.note} ${mark.light ? styles.light : ""}`} x={mark.x} y={mark.y} style={{ "--size": `${mark.size}px` } as CSSProperties} transform={`rotate(${mark.tilt} ${mark.x} ${mark.y})`}>
          {[...mark.text].map((letter, letterIndex) => <tspan key={letterIndex} style={time(mark.at + letterIndex * LETTER)}>{letter === " " ? "\u00a0" : letter}</tspan>)}
        </text>
      );
    }
    const [dark, light] = mark.widths;
    if (mark.kind === "line") {
      return [
        <path key={`${index}d`} className={`${styles.pen} ${styles.dark}`} d={mark.d} pathLength={1} style={{ ...wide(dark), ...time(mark.at, mark.takes) }} />,
        <path key={`${index}l`} className={`${styles.pen} ${styles.shine}`} d={mark.d} pathLength={1} style={{ ...wide(light), ...time(mark.at, mark.takes) }} />,
      ];
    }
    const maskId = `${id}-${index}`;
    return [
      <mask key={`${index}m`} id={maskId} maskUnits="userSpaceOnUse" x="-50" y="-50" width="1250" height="1500">
        <path className={styles.pen} d={mark.d} pathLength={1} stroke="#fff" strokeWidth={mark.mask} fill="none" style={time(mark.at, mark.takes)} />
      </mask>,
      <g key={`${index}g`} mask={`url(#${maskId})`}>
        <path className={styles.dark} d={mark.d} style={wide(dark)} strokeDasharray={mark.dash} />
        <path className={styles.shine} d={mark.d} style={wide(light)} strokeDasharray={mark.dash} />
      </g>,
    ];
  });
}
