"use client";

import { useState } from "react";
import Image from "next/image";
import styles from "./ColumnVideoHero.module.css";

function youtubeEmbedId(src: string): string | null {
  const shorts = src.match(/youtube\.com\/shorts\/([\w-]+)/);
  if (shorts) return shorts[1];
  const short = src.match(/youtu\.be\/([\w-]+)/);
  return short ? short[1] : null;
}

export function ColumnVideoHero({ src, poster, title, transcript, kicker, duration }: {
  src: string; poster?: string; title?: string; transcript?: string; kicker: string; duration?: string;
}) {
  const [playing, setPlaying] = useState(false);
  const youtubeId = youtubeEmbedId(src);

  return (
    <figure className={styles.vid} id="column-video" data-column-video>
      <div className={styles.poster} data-video-frame>
        {playing ? (
          youtubeId
            ? <iframe className={styles.frame} src={`https://www.youtube.com/embed/${youtubeId}?autoplay=1&playsinline=1&cc_load_policy=1`}
                title={title || "원장 답변 영상"} allow="autoplay; encrypted-media; fullscreen" allowFullScreen />
            : <video className={styles.frame} src={src} poster={poster} controls autoPlay playsInline />
        ) : (
          <button type="button" className={styles.playButton} data-video-play onClick={() => setPlaying(true)} aria-label="영상 재생">
            {poster ? <Image src={poster} alt="" fill sizes="(max-width: 1023px) 86px, 300px" className={styles.posterImage} /> : null}
            <span className={styles.play} aria-hidden="true">▶</span>
            {duration ? <span className={styles.dur}>{duration}</span> : null}
            <span className={styles.posterKicker} aria-hidden="true">{kicker}</span>
          </button>
        )}
      </div>
      <figcaption>
        <span className={styles.en}>{kicker}</span>
        {title ? <b>{title}</b> : null}
        {transcript ? <details className={styles.transcript}><summary>대본 보기</summary><p>{transcript}</p></details> : null}
      </figcaption>
    </figure>
  );
}
