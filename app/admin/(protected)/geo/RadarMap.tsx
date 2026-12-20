"use client";

import { useEffect, useRef, useState } from "react";
import type { GeoRegion } from "@/lib/geo-radar/measureTypes";
import { percent } from "@/lib/geo-radar/metrics";
import styles from "./radar.module.css";

type Pin = { id: string; name: string; address: string; lat: number; lng: number; rate: number | null; glory: boolean };
type Position = object;
type MapInstance = { setCenter: (position: Position) => void; relayout: () => void };
type Marker = { setMap: (map: MapInstance | null) => void };
type RadarMaps = {
  load: (callback: () => void) => void;
  LatLng: new (lat: number, lng: number) => Position;
  Map: new (container: HTMLElement, options: { center: Position; level: number }) => MapInstance;
  Size: new (width: number, height: number) => object;
  Point: new (x: number, y: number) => object;
  MarkerImage: new (url: string, size: object, options: { offset: object }) => object;
  Marker: new (options: { position: Position; image: object; title: string; map?: MapInstance; zIndex?: number }) => Marker;
  MarkerClusterer?: new (options: { map: MapInstance; markers: Marker[]; averageCenter: boolean; minLevel: number }) => { clear: () => void };
  Circle: new (options: { map: MapInstance; center: Position; radius: number; strokeWeight: number; strokeColor: string; strokeOpacity: number; fillColor: string; fillOpacity: number }) => { setMap: (map: MapInstance | null) => void };
  event: { addListener: (marker: Marker, name: string, callback: () => void) => void; removeListener: (marker: Marker, name: string, callback: () => void) => void };
  services?: { Status: { OK: string }; Geocoder: new () => { addressSearch: (address: string, callback: (results: { x: string; y: string }[], status: string) => void) => void } };
};

let sdkPromise: Promise<RadarMaps> | null = null;
function loadRadarMap(key: string) {
  if (sdkPromise) return sdkPromise;
  sdkPromise = new Promise<RadarMaps>((resolve, reject) => {
    const done = (maps?: RadarMaps) => {
      window.clearTimeout(timeout);
      if (maps) resolve(maps); else reject(new Error("카카오 지도 SDK를 불러오지 못했습니다."));
    };
    const ready = () => {
      const maps = window.kakao?.maps as unknown as RadarMaps | undefined;
      if (!maps?.load) return done();
      maps.load(() => done(maps));
    };
    const timeout = window.setTimeout(() => done(), 15_000);
    if (window.kakao?.maps) return ready();
    const script = document.createElement("script");
    script.async = true;
    script.src = `https://dapi.kakao.com/v2/maps/sdk.js?appkey=${encodeURIComponent(key)}&autoload=false&libraries=clusterer,services`;
    script.addEventListener("load", ready, { once: true });
    script.addEventListener("error", () => { script.remove(); done(); }, { once: true });
    document.head.appendChild(script);
  }).catch((error) => { sdkPromise = null; throw error; });
  return sdkPromise;
}

function makeMarkerImage(maps: RadarMaps, pin: Pin) {
  const diameter = Math.round(pin.glory ? 28 + 22 * (pin.rate ?? 0) : 12 + 36 * (pin.rate ?? 0));
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = diameter * 2;
  const ctx = canvas.getContext("2d")!;
  ctx.scale(2, 2);
  ctx.beginPath(); ctx.arc(diameter / 2, diameter / 2, diameter / 2 - 2, 0, 2 * Math.PI);
  ctx.fillStyle = pin.glory ? "#b56b50" : "#82948a"; ctx.fill();
  ctx.strokeStyle = "#fff"; ctx.lineWidth = 2; ctx.stroke();
  if (pin.glory) {
    ctx.fillStyle = "#fff"; ctx.font = `600 ${Math.max(11, diameter * 0.46)}px sans-serif`; ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.fillText("G", diameter / 2, diameter / 2 + 1);
  }
  return new maps.MarkerImage(canvas.toDataURL(), new maps.Size(diameter, diameter), { offset: new maps.Point(diameter / 2, diameter / 2) });
}

export function RadarMap({ apiKey, region, pins, ownLocation }: { apiKey: string; region: GeoRegion; pins: Pin[]; ownLocation?: Omit<Pin, "lat" | "lng"> }) {
  const container = useRef<HTMLDivElement>(null);
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");
  const [selected, setSelected] = useState<Pin | null>(null);
  const [ownPin, setOwnPin] = useState(false);
  useEffect(() => {
    if (!apiKey || !container.current) return;
    let active = true;
    let cleanup: (() => void) | undefined;
    const element = container.current;
    void loadRadarMap(apiKey).then((maps) => {
      if (!active) return;
      const center = new maps.LatLng(region.latitude, region.longitude);
      const map = new maps.Map(element, { center, level: region.radius ? 5 : region.key === "gangnam" ? 7 : 8 });
      const addMarker = (pin: Pin) => {
        const marker = new maps.Marker({ position: new maps.LatLng(pin.lat, pin.lng), image: makeMarkerImage(maps, pin), title: pin.name, zIndex: pin.glory ? 10 : 1 });
        const click = () => setSelected(pin);
        maps.event.addListener(marker, "click", click);
        if (pin.glory || !maps.MarkerClusterer || region.radius) marker.setMap(map);
        return { marker, click, glory: pin.glory };
      };
      const markers = pins.map(addMarker);
      const clusterer = !region.radius && maps.MarkerClusterer ? new maps.MarkerClusterer({ map, markers: markers.filter((item) => !item.glory).map((item) => item.marker), averageCenter: true, minLevel: 7 }) : null;
      const circle = region.radius ? new maps.Circle({ map, center, radius: region.radius, strokeWeight: 2, strokeColor: "#b56b50", strokeOpacity: 0.8, fillColor: "#b56b50", fillOpacity: 0.07 }) : null;
      const observer = new ResizeObserver(() => map.relayout()); observer.observe(element);
      if (ownLocation && maps.services) {
        const services = maps.services;
        new services.Geocoder().addressSearch("서울 강남구 봉은사로 207", (results, status) => {
          if (!active || status !== services.Status.OK || !results[0]) return;
          const lat = Number(results[0].y), lng = Number(results[0].x);
          if (!Number.isFinite(lat) || !Number.isFinite(lng)) return;
          markers.push(addMarker({ ...ownLocation, lat, lng }));
          setOwnPin(true);
        });
      }
      cleanup = () => { observer.disconnect(); clusterer?.clear(); circle?.setMap(null); for (const { marker, click } of markers) { maps.event.removeListener(marker, "click", click); marker.setMap(null); } };
      setStatus("ready");
    }).catch(() => { if (active) setStatus("error"); });
    return () => { active = false; cleanup?.(); };
  }, [apiKey, region, pins, ownLocation]);

  if (!apiKey) return <div className={styles.emptyState}><strong>카카오 지도 키 없음</strong><p>NEXT_PUBLIC_KAKAO_MAP_KEY를 연결하고 카카오 지도에 사이트 도메인을 등록하면 지도 핀이 표시됩니다. 아래에서 병원 목록을 확인할 수 있습니다.</p></div>;
  return <div className={styles.mapWrap}>
    {status === "error" ? <p className={styles.actionError}>카카오 지도 연결 실패 · JavaScript 키와 허용 도메인을 확인해 주세요. 아래 목록은 계속 사용할 수 있습니다.</p> : null}
    <div ref={container} className={styles.radarMap} aria-label={`${region.label} 병원 지도`} hidden={status === "error"} />
    {status === "loading" ? <p role="status">지도 불러오는 중…</p> : null}
    {status === "ready" ? <div className={styles.mapLegend}><span><i className={styles.gloryDot} /> 글로리의원</span><span><i /> 다른 병원 · 언급률이 높을수록 큰 핀</span><span>좌표 확인 {pins.length + (ownLocation && ownPin ? 1 : 0)}곳</span></div> : null}
    {selected ? <div className={styles.mapSelection}><strong>{selected.name}</strong><span>{selected.address}</span><span>언급률 {percent(selected.rate)}</span><button type="button" onClick={() => setSelected(null)} aria-label="선택 병원 닫기">×</button></div> : null}
  </div>;
}
