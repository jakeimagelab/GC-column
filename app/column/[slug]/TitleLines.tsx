import { Fragment } from "react";
import { titleLines } from "@/lib/titleLines";
import styles from "./page.module.css";

// Each phrase line starts on its own line; inside it, the text can only wrap
// between nowrap chunks (see lib/titleLines.ts), never leaving one word alone.
export function TitleLines({ text, entry, keyClass }: { text: string; entry?: boolean; keyClass?: string }) {
  return (
    <span className={styles.titleLines}>
      {titleLines(text).map((line, index) => (
        <Fragment key={index}>
          <span className={styles.titleLine} data-detail-entry={entry ? `title-${index + 1}` : undefined}>
            <span className={keyClass}>
              {line.chunks.map((chunk, chunkIndex) => <Fragment key={chunkIndex}><span className={styles.titleChunk}>{chunk.text}</span>{chunk.sep}</Fragment>)}
            </span>
          </span>
          {line.sep}
        </Fragment>
      ))}
    </span>
  );
}

