"use client";

import Image from "next/image";
import { Fragment } from "react";
import type { TreatmentSuits } from "@/content/treatments/types";
import { useInViewMarks } from "./TreatmentInView";
import styles from "./TreatmentStory.module.css";

function Lines({ text }: { text: string }) {
  return text.split("\n").map((line, index, lines) => <Fragment key={`${line}-${index}`}>{line}{index < lines.length - 1 ? <br /> : null}</Fragment>);
}

// The list part of "어떤 분께 맞을까요?": each row rises in once it is in view.
export function TreatmentSuitsList({ items }: { items: TreatmentSuits["items"] }) {
  const { itemRefs, ready, seen } = useInViewMarks(items.length);
  return (
    <ul className={styles.fl} data-ready={ready ? "" : undefined}>
      {items.map((item, index) => (
        <li key={item.title} ref={(node) => { itemRefs.current[index] = node; }} data-go={seen[index] ? "" : undefined}>
          {/* calc() keeps Next from dropping the small files, which wide screens use. */}
          <Image src={item.image.src} alt={item.image.alt} width={960} height={720} sizes="(max-width: 760px) calc(86vw), 360px" />
          <div>
            <h3><Lines text={item.title} /></h3>
            <p><Lines text={item.desc} /></p>
          </div>
        </li>
      ))}
    </ul>
  );
}
