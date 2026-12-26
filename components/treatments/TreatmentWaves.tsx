import type { CSSProperties } from "react";
import styles from "./TreatmentScenes.module.css";

// 온다's green waves going down through the skin (docs/mockups/treatments/15):
// a shallow set and a deep set, of which `shown` picks one (2: the deep one,
// fainter). Drawn around the point where the handpiece touches the skin. The
// gradients are in TreatmentWaveDefs.
function Wave({ order }: { order: number }) {
  return (
    <g style={{ "--j": order } as CSSProperties}>
      <path d="M-210 -22Q0 34 210 -22" stroke="url(#tx-oa)" strokeWidth="20" opacity=".42" filter="url(#tx-of)" />
      <path d="M-210 -22Q0 34 210 -22" stroke="url(#tx-oa)" strokeWidth="7" />
      <path d="M-170 -13Q0 30 170 -13" stroke="url(#tx-ob)" strokeWidth="2.2" />
    </g>
  );
}

export function TreatmentWaves({ shown, viewBox, transform }: { shown: number; viewBox: string; transform: string }) {
  return (
    <svg className={styles.scWaves} data-shown={shown} viewBox={viewBox} preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <g transform={transform} fill="none" strokeLinecap="round">
        <g className={styles.scShallow}>{[0, 1, 2, 3].map((order) => <Wave key={order} order={order} />)}</g>
        <g className={styles.scDeep}>{[0, 1, 2, 3, 4, 5].map((order) => <Wave key={order} order={order} />)}</g>
      </g>
    </svg>
  );
}
