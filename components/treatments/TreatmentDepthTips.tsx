"use client";

import Image from "next/image";
import { Fragment, type CSSProperties } from "react";
import { montserratMedium, montserratSemibold } from "@/app/fonts";
import type { TreatmentDepthTips as DepthTips } from "@/content/treatments/types";
import { useInViewMarks } from "./TreatmentInView";
import styles from "./TreatmentStory.module.css";

function Lines({ text }: { text: string }) {
  return text.split("\n").map((line, index, lines) => <Fragment key={`${line}-${index}`}>{line}{index < lines.length - 1 ? <br /> : null}</Fragment>);
}

// Five focus points under the tip, 32 units apart, and the rays to them.
const POINTS = [246, 278, 310, 342, 374];

// The transducer tip as drawn in the mockup (620 x 680 drawing). Gradient ids
// carry the tip's index so the two drawings never share one.
function TipBody({ id, color, depth }: { id: string; color: string; depth: string }) {
  const ref = (name: string) => `url(#${id}-${name})`;
  return (
    <g className={styles.bd}>
      <defs>
        <linearGradient id={`${id}-a`}>
          <stop offset="0" stopColor="#A9A9B4" /><stop offset=".07" stopColor="#D3D3DB" /><stop offset=".2" stopColor="#FFFFFF" /><stop offset=".46" stopColor="#F4F4F7" /><stop offset=".78" stopColor="#DEDEE5" /><stop offset=".93" stopColor="#BDBDC8" /><stop offset="1" stopColor="#9C9CA9" />
        </linearGradient>
        <linearGradient id={`${id}-b`} x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor="#6E6E80" stopOpacity=".2" /><stop offset=".1" stopColor="#fff" stopOpacity="0" /><stop offset=".74" stopColor="#fff" stopOpacity="0" /><stop offset="1" stopColor="#5E5E72" stopOpacity=".34" />
        </linearGradient>
        <linearGradient id={`${id}-g`} x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor="#8E8E9C" /><stop offset=".45" stopColor="#C9C9D3" /><stop offset="1" stopColor="#FFFFFF" />
        </linearGradient>
        <linearGradient id={`${id}-l`} x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor="#FFFFFF" /><stop offset=".55" stopColor="#E9E9EF" /><stop offset="1" stopColor="#B3B3BF" />
        </linearGradient>
        <linearGradient id={`${id}-k`}>
          <stop offset="0" stopColor="#C9C9D3" /><stop offset=".5" stopColor="#EDEDF2" /><stop offset="1" stopColor="#A5A5B1" />
        </linearGradient>
        <radialGradient id={`${id}-d`} cx=".36" cy=".3" r=".8">
          <stop offset="0" stopColor="#fff" stopOpacity=".5" /><stop offset=".5" stopColor="#fff" stopOpacity="0" /><stop offset="1" stopColor="#000" stopOpacity=".2" />
        </radialGradient>
      </defs>
      <path d="M438 104H470L465 214Q464 222 456 222H436Z" fill={ref("k")} />
      <path d="M438 104H446L440 222H434Z" fill="#7C7C8B" opacity=".28" />
      <path d="M172 104H444L437 258Q435 285 411 295L368 313Q357 318 342 318H278Q263 318 252 313L209 295Q185 285 183 258Z" fill={ref("a")} />
      <path d="M172 104H444L437 258Q435 285 411 295L368 313Q357 318 342 318H278Q263 318 252 313L209 295Q185 285 183 258Z" fill={ref("b")} />
      <path d="M176 136H442M181 224H439" stroke="#8F8F9D" strokeWidth="1.4" opacity=".55" fill="none" />
      <path d="M176 138H442M181 226H439" stroke="#fff" strokeWidth="1.4" opacity=".9" fill="none" />
      <rect x="202" y="160" width="212" height="24" rx="12" fill={ref("g")} />
      <rect x="202" y="160" width="212" height="24" rx="12" fill="none" stroke="#fff" strokeWidth="1.2" opacity=".7" />
      <path d="M148 92Q146 86 156 85L190 81H436Q468 81 474 92Q477 104 466 106H176L170 112H158Q146 108 148 92Z" fill={ref("l")} />
      <path d="M152 90Q160 86 192 83.500H436Q462 83.500 470 91" stroke="#fff" strokeWidth="2" fill="none" />
      <path d="M240 238V304M380 238V304" stroke="#7D7B88" strokeWidth="4" strokeLinecap="round" />
      {/* Three dots in the tip's colour. */}
      {[270, 310, 350].map((cx) => (
        <Fragment key={cx}>
          <circle cx={cx} cy="254" r="15.500" fill={color} />
          <circle cx={cx} cy="254" r="15.500" fill={ref("d")} />
        </Fragment>
      ))}
      <text className={montserratSemibold.className} x="310" y="301" textAnchor="middle">{depth}</text>
      <path d="M268 315H352Q344 322 330 322H290Q276 322 268 315Z" fill="#6F7F8E" />
      <path d="M280 317.500H338" stroke="#C8D6E0" strokeWidth="1.6" strokeLinecap="round" />
    </g>
  );
}

// TRANSDUCER · TIPS (docs/mockups/treatments/12-ulthera-page.html): once in
// view, each tip comes down onto the skin (the first, then the second on wide
// screens) and points light up at its depth. Before the script runs and with
// reduced motion, both tips are shown in place.
export function TreatmentDepthTips({ tips }: { tips: DepthTips }) {
  const { itemRefs, ready, seen } = useInViewMarks(tips.items.length);
  const [lead, ...rest] = tips.title.split("\n");
  return (
    <section className={`${styles.story} ${styles.tps}`} aria-labelledby="tips-title">
      <div className={styles.wrap}>
        <p className={styles.label}>TRANSDUCER · TIPS</p>
        <h2 className={styles.title} id="tips-title">{lead}{rest.map((line) => <Fragment key={line}><br /><b>{line}</b></Fragment>)}</h2>
        <ul className={styles.tpl}>
          {tips.items.map((tip, index) => (
            <li
              key={tip.depth}
              ref={(node) => { itemRefs.current[index] = node; }}
              className={styles.tpi}
              style={{ "--i": index, "--c": tip.color } as CSSProperties}
              data-go={!ready || seen[index] ? "" : undefined}
            >
              <div className={styles.tf}>
                <Image className={styles.tb0} src={tip.image} alt="" width={1240} height={1360} sizes="(max-width: 760px) calc(100vw - 40px), 620px" />
                <i className={styles.sd} />
                <svg viewBox="0 0 620 680" role="img" aria-label={tip.label}>
                  <g className={styles.ry}>
                    {POINTS.map((x) => [-18, -12, -6, 0, 6, 12, 18].map((offset) => <path key={`${x}${offset}`} d={`M${x + offset} 322L${x} ${tip.focusY}`} />))}
                  </g>
                  {POINTS.map((x, k) => (
                    <g key={x} className={styles.pt} style={{ "--k": k } as CSSProperties}>
                      <circle cx={x} cy={tip.focusY} r="19" />
                      <ellipse cx={x} cy={tip.focusY} rx="6.4" ry="8.6" />
                    </g>
                  ))}
                  <TipBody id={`tx-tip-${index}`} color={tip.color} depth={tip.depth} />
                  <g className={styles.dm}><path d={`M508 319H532M520 319V${tip.focusY}M508 ${tip.focusY}H532`} /></g>
                </svg>
                <span className={`${styles.tg} ${montserratMedium.className}`} style={{ top: tip.tagTop }}>{tip.depth} mm</span>
                <ul className={styles.lay} aria-hidden="true">
                  {tips.layers.map((layer) => <li key={layer.label} style={{ "--top": layer.top, "--mtop": layer.mobileTop ?? layer.top } as CSSProperties}>{layer.label}</li>)}
                </ul>
              </div>
              <h3><i className={styles.ds} aria-hidden="true"><u /><u /><u /></i>{tip.depth}<em>mm</em></h3>
              <b>{tip.layer}</b>
              <p><Lines text={tip.desc} /></p>
            </li>
          ))}
        </ul>
        <p className={`${styles.cr} ${styles.tn}`}>{tips.note}</p>
      </div>
    </section>
  );
}
