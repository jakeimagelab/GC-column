import { Fragment, type CSSProperties, type ReactNode } from "react";
import outline from "@/components/motion/OutlineWord.module.css";
import styles from "./profile.module.css";

// Profile copy follows the mockup's fixed lines:
//   one content line = one display line (never re-wrapped on desktop),
//   **text** = bold, "|" = an extra break on phones only,
//   a line wholly in **…** = the large statement paragraph in a body.

function inline(text: string): ReactNode[] {
  return text.split(/(\*\*[^*]+\*\*)/g).filter(Boolean).map((part, index) => {
    const bold = /^\*\*([^*]+)\*\*$/.exec(part);
    const pieces = (bold ? bold[1] : part).split("|");
    const nodes = pieces.flatMap((piece, pieceIndex) => (pieceIndex ? [<br key={`b${pieceIndex}`} className={styles.mo} />, piece] : [piece]));
    return bold ? <b key={index}>{nodes}</b> : <Fragment key={index}>{nodes}</Fragment>;
  });
}

function lines(text: string) {
  return text.split("\n").map((line) => line.trimEnd()).filter(Boolean);
}

export function Inline({ text }: { text: string }) {
  return <>{inline(text)}</>;
}

export function Lines({ text }: { text: string }) {
  return <>{lines(text).map((line, index) => <span className={styles.l} key={index}>{inline(line)}</span>)}</>;
}

const statement = /^\*\*([^*]+)\*\*$/;

// One continuous block: paragraphs only separate the large statement lines.
export function Body({ text }: { text: string }) {
  const groups: { big: boolean; lines: string[] }[] = [];
  for (const line of lines(text)) {
    const match = statement.exec(line);
    const big = Boolean(match);
    const value = match ? match[1] : line;
    const last = groups.at(-1);
    if (last && last.big === big) last.lines.push(value);
    else groups.push({ big, lines: [value] });
  }
  return (
    <div className={styles.bd}>
      {groups.map((group, index) => (
        <p className={group.big ? styles.big : undefined} key={index}>
          {group.lines.map((line, lineIndex) => <span className={styles.l} key={lineIndex}>{inline(line)}</span>)}
        </p>
      ))}
    </div>
  );
}

// The outline words share the homepage DIRECTOR glyphs (same SVG geometry),
// so the home → profile motion can scale one into the other. Static here.
const widths = { DIRECTOR: 880, CAREER: 700, COLUMN: 720 } as const;

export function OutlineText({ text, className = "", flipRole }: { text: keyof typeof widths; className?: string; flipRole?: "word" }) {
  const width = widths[text];
  const maskId = `doctor-profile-outline-${text.toLowerCase()}`;
  // Outer stroke only (as on the homepage word, whose white fill hides the
  // inner half), so overlapping glyph contours never show on the beige.
  return (
    <div className={`${outline.root} ${styles.word} ${className}`} aria-hidden="true" data-doctor-flip={flipRole} style={{ "--outline-ratio": width / 170 } as CSSProperties}>
      <svg className={outline.svg} viewBox={`0 0 ${width} 170`} focusable="false">
        <defs>
          <mask className={outline.outerMask} id={maskId} x="-4" y="-4" width={width + 8} height="178" maskUnits="userSpaceOnUse">
            <rect x="-4" y="-4" width={width + 8} height="178" fill="#fff" />
            <text className={`${outline.text} ${outline.maskCutout}`} x="0" y="142">{text}</text>
          </mask>
        </defs>
        <text className={`${outline.text} ${outline.outerStrokeText}`} x="0" y="142" mask={`url(#${maskId})`}>{text}</text>
      </svg>
    </div>
  );
}
