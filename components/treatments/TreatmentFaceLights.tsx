import { Fragment, type CSSProperties } from "react";
import type { TreatmentFaceLight, TreatmentLightEllipse } from "@/content/treatments/types";
import styles from "./TreatmentScenes.module.css";

const turn = ({ cx, cy, rotate }: TreatmentLightEllipse) => rotate === undefined ? undefined : `rotate(${rotate} ${cx} ${cy})`;
const order = (value: number) => ({ "--j": value } as CSSProperties);
const blur = (size: number) => `url(#tx-f${size})`;

function Halo({ ellipse, fill }: { ellipse: TreatmentLightEllipse; fill: string }) {
  return <ellipse cx={ellipse.cx} cy={ellipse.cy} rx={ellipse.rx} ry={ellipse.ry} transform={turn(ellipse)} fill={`url(#tx-${fill})`} />;
}

// The three colours of a line of light: wide and warm to thin and white.
const LINE = [["a", "#FFC27A", .62], ["b", "#FFE3B4", .8], ["c", "#FFF7E4", .95]] as const;

function Light({ light, id, photo }: { light: TreatmentFaceLight; id: string; photo: string }) {
  switch (light.kind) {
    case "bands": return <>
      <Halo ellipse={light.halo} fill="fw" />
      {light.bands.map((band, index) => (
        <Fragment key={band.d}>
          <defs>
            <linearGradient id={`${id}-m${index}`} gradientUnits="userSpaceOnUse" x1={band.from[0]} y1={band.from[1]} x2={band.to[0]} y2={band.to[1]}>
              <stop offset="0" stopColor="#FFE6BE" stopOpacity="0" />
              <stop offset=".5" stopColor="#FFF3DA" stopOpacity=".9" />
              <stop offset="1" stopColor="#FFE6BE" stopOpacity="0" />
            </linearGradient>
          </defs>
          <g className={styles.scRise} style={order(band.delay)} fill="none" stroke={`url(#${id}-m${index})`}>
            <path d={band.d} strokeWidth={light.width[0]} opacity=".55" filter={blur(16)} />
            <path d={band.d} strokeWidth={light.width[1]} filter={blur(light.blur)} />
          </g>
        </Fragment>
      ))}
    </>;
    case "line": return light.lines.map((line, index) => (
      <Fragment key={line.d}>
        {line.halo ? <Halo ellipse={line.halo} fill="fw" /> : null}
        <defs>
          {LINE.map(([name, color, opacity]) => (
            <linearGradient key={name} id={`${id}-l${index}${name}`} gradientUnits="userSpaceOnUse" x1={line.from} y1="0" x2={line.to} y2="0">
              <stop offset="0" stopColor={color} stopOpacity="0" />
              <stop offset=".16" stopColor={color} stopOpacity={opacity} />
              <stop offset=".84" stopColor={color} stopOpacity={opacity} />
              <stop offset="1" stopColor={color} stopOpacity="0" />
            </linearGradient>
          ))}
        </defs>
        <g fill="none" strokeLinecap="round" strokeLinejoin="round">
          <g className={styles.scBreathe}>
            <path d={line.d} stroke={`url(#${id}-l${index}a)`} strokeWidth={line.widths[0]} filter={blur(26)} />
            <path d={line.d} stroke={`url(#${id}-l${index}b)`} strokeWidth={line.widths[1]} filter={blur(16)} />
            <path d={line.d} stroke={`url(#${id}-l${index}c)`} strokeWidth={line.widths[2]} filter={blur(9)} />
          </g>
          <path className={styles.scRun} d={line.d} stroke={`url(#${id}-l${index}c)`} strokeWidth={line.widths[3]} filter={blur(12)} pathLength="100" strokeDasharray="12 88" />
        </g>
      </Fragment>
    ));
    case "cool": return <>
      <Halo ellipse={light.halo} fill="fc" />
      <g className={styles.scBreathe}>{light.sparks.map(([x, y, r, opacity]) => <circle key={`${x}-${y}`} cx={x} cy={y} r={r} fill="#fff" opacity={opacity} />)}</g>
    </>;
    case "glow": return light.layers.map((layer) => (
      <ellipse key={layer.rx} className={layer.pulse ? styles.scBreathe : undefined} cx={light.cx} cy={light.cy} rx={layer.rx} ry={layer.ry} transform={`rotate(${light.rotate} ${light.cx} ${light.cy})`} fill={layer.fill} opacity={layer.opacity} filter={blur(26)} />
    ));
    case "lens": {
      const [x, y] = light.centre;
      return <>
        <defs><clipPath id={`${id}-lens`}><circle cx={x} cy={y} r={light.radius} /></clipPath></defs>
        <circle cx={x} cy={y + 8} r={light.radius} fill="#5A3322" opacity=".38" filter={blur(16)} />
        <g clipPath={`url(#${id}-lens)`}><image href={photo} width="1448" height="1086" transform={`translate(${x} ${y}) scale(${light.zoom}) translate(${-light.point[0]} ${-light.point[1]})`} /></g>
        <circle cx={x} cy={y} r={light.radius} fill="none" stroke="#FFE9C6" strokeWidth="26" opacity=".75" filter={blur(12)} />
        <circle cx={x} cy={y} r={light.radius} fill="none" stroke="#FFFBF2" strokeWidth="6" opacity=".9" filter={blur(3)} />
      </>;
    }
    case "sweep": return <g transform={`rotate(${light.rotate.join(" ")})`}><rect className={styles.scSweep} {...light.rect} fill="url(#tx-fp)" filter={blur(16)} /></g>;
    case "areas": return light.areas.map((area) => (
      <g key={area.d} className={styles.scAppear} style={order(area.delay)}><path d={area.d} fill="#FFEFD9" fillRule="evenodd" fillOpacity=".5" filter={blur(12)} /></g>
    ));
    case "dots": return light.points.map(([x, y], index) => (
      <g key={`${x}-${y}`} className={styles.scSpot} style={order(index)}>
        <circle cx={x} cy={y} r="15" fill="#FFB648" opacity=".75" filter={blur(6)} />
        <circle cx={x} cy={y} r="5.5" fill="#FFFBE8" />
      </g>
    ));
  }
}

// One light over the face photo of the shared treatment scenes
// (docs/mockups/treatments/14 to 18), in the photo's own pixels.
export function TreatmentFaceLightArt({ light, index, photo }: { light: TreatmentFaceLight; index: number; photo: string }) {
  return <Light light={light} id={`tx-face${index}`} photo={photo} />;
}

export function TreatmentFaceLightDefs() {
  return (
    <svg width="0" height="0" style={{ position: "absolute" }} aria-hidden="true">
      <defs>
        {[3, 6, 9, 12, 16, 26].map((size) => <filter key={size} id={`tx-f${size}`} x="-60%" y="-60%" width="220%" height="220%"><feGaussianBlur stdDeviation={size} /></filter>)}
        <radialGradient id="tx-fw">
          <stop offset="0" stopColor="#FFD9A0" stopOpacity=".62" />
          <stop offset=".55" stopColor="#FFC27C" stopOpacity=".34" />
          <stop offset="1" stopColor="#FFC27C" stopOpacity="0" />
        </radialGradient>
        <radialGradient id="tx-fc">
          <stop offset="0" stopColor="#BFE6FA" stopOpacity=".56" />
          <stop offset=".55" stopColor="#A6DAF6" stopOpacity=".36" />
          <stop offset="1" stopColor="#B5DFF5" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="tx-fp">
          <stop offset="0" stopColor="#fff" stopOpacity="0" />
          <stop offset=".5" stopColor="#FFF9F1" stopOpacity=".72" />
          <stop offset="1" stopColor="#fff" stopOpacity="0" />
        </linearGradient>
      </defs>
    </svg>
  );
}
