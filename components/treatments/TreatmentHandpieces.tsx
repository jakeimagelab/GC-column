// The handpieces drawn on the skin in the cards of the shared treatment scenes
// (docs/mockups/treatments/14, 15, 16 and 18). Each stands on the skin's surface
// in a 600 x 400 drawing. `id` keeps the clip paths of one page apart; the
// gradients and filters are in TreatmentHandpieceDefs, once per page.

const BODY = "M260 -34H340C341 14 344 30 352 42C364 56 369 72 368 100Q300 86 232 100C231 72 236 56 248 42C256 30 259 14 260 -34Z";
const TIP = "M232 101Q300 87 368 101C369 122 364 143 356 160Q352 171 341 171H259Q248 171 244 160C236 143 231 122 232 101Z";
const OLIGIO = "M262 121C256 108 250 84 251 56C252 32 258 12 262 -34H338C342 12 348 32 349 56C350 84 344 108 338 121Z";
const SHURINK = "M210 133C207 108 219 88 247 66C280 40 296 16 304 -34H410C405 24 398 52 394 80C391 100 390 116 390 133Z";

export function TreatmentHandpieceDefs() {
  return (
    <svg width="0" height="0" style={{ position: "absolute" }} aria-hidden="true">
      <defs>
        <linearGradient id="tx-hd">
          <stop offset="0" stopColor="#2C2C30" />
          <stop offset=".22" stopColor="#6F6F77" />
          <stop offset=".5" stopColor="#4A4A50" />
          <stop offset="1" stopColor="#232326" />
        </linearGradient>
        <linearGradient id="tx-hg">
          <stop offset="0" stopColor="#8E6C46" />
          <stop offset=".25" stopColor="#F0D9B8" />
          <stop offset=".6" stopColor="#C9A27E" />
          <stop offset="1" stopColor="#86643F" />
        </linearGradient>
        <linearGradient id="tx-hb">
          <stop offset="0" stopColor="#1F4F8F" />
          <stop offset=".3" stopColor="#6FA4E0" />
          <stop offset="1" stopColor="#235494" />
        </linearGradient>
        <linearGradient id="tx-ho">
          <stop offset="0" stopColor="#B4551F" />
          <stop offset=".3" stopColor="#FFB07A" />
          <stop offset="1" stopColor="#C25F25" />
        </linearGradient>
        <filter id="tx-hs" x="-40%" y="-200%" width="180%" height="500%">
          <feGaussianBlur stdDeviation="6" />
        </filter>
        <filter id="tx-h3" x="-20%" y="-200%" width="140%" height="500%">
          <feGaussianBlur stdDeviation="2.5" />
        </filter>
        <linearGradient id="tx-hm">
          <stop offset="0" stopColor="#85878D" />
          <stop offset=".24" stopColor="#D9DADD" />
          <stop offset=".55" stopColor="#ACAEB4" />
          <stop offset="1" stopColor="#75777D" />
        </linearGradient>
        <linearGradient id="tx-hc">
          <stop offset="0" stopColor="#77797F" />
          <stop offset=".2" stopColor="#FFFFFF" />
          <stop offset=".42" stopColor="#B7B9BE" />
          <stop offset=".6" stopColor="#F3F3F4" />
          <stop offset="1" stopColor="#6E7076" />
        </linearGradient>
      </defs>
    </svg>
  );
}

// Each stands 16.5 lower than drawn, where the skin of the picture begins.
export function TitaniumHandpiece({ id }: { id: string }) {
  return (
    <g transform="translate(0 16.5)">
      <ellipse cx="300" cy="175" rx="58" ry="3.5" fill="rgba(120,58,42,.42)" filter="url(#tx-h3)" />
      <clipPath id={`${id}-tb`}>
        <path d={BODY} />
      </clipPath>
      <clipPath id={`${id}-tt`}>
        <path d={TIP} />
      </clipPath>
      <path d={BODY} fill="url(#tx-hd)" />
      <g clipPath={`url(#${id}-tb)`}>
        <path d={BODY} fill="none" stroke="#0F0F11" strokeWidth="16" opacity=".55" filter="url(#tx-hs)" />
        <path d="M279 -34C279 18 272 34 262 48C255 60 252 72 252 92" fill="none" stroke="#B9B9C2" strokeWidth="7" opacity=".55" filter="url(#tx-hs)" />
      </g>
      <circle cx="262" cy="74" r="3.6" fill="#161618" />
      <circle cx="338" cy="74" r="3.6" fill="#161618" />
      <path d={TIP} fill="url(#tx-hg)" />
      <g clipPath={`url(#${id}-tt)`}>
        <path d={TIP} fill="none" stroke="#6E4F2E" strokeWidth="13" opacity=".5" filter="url(#tx-hs)" />
        <path d="M262 90C260 122 266 148 272 176" fill="none" stroke="#FFF1DA" strokeWidth="9" opacity=".75" filter="url(#tx-hs)" />
      </g>
      <path d="M232 101Q300 87 368 101" fill="none" stroke="#17171A" strokeWidth="2.6" />
      <ellipse cx="300" cy="126" rx="15" ry="6.5" fill="#BDB6AE" stroke="#75583A" strokeWidth="1.6" />
      <path d="M291 124Q300 120.5 309 124" fill="none" stroke="#fff" strokeWidth="1.4" opacity=".7" />
      <path d="M256 168.5H344" stroke="#FFF6DC" strokeWidth="2.6" strokeLinecap="round" />
    </g>
  );
}

const ONDA = {
  "onda-3": { shadow: 36, body: "M269 -34H331V16C331 34 327 42 328 56C330 78 342 88 342 124H258C258 88 270 78 272 56C273 42 269 34 269 16Z", left: 257, width: 86, band: "#7CCBC4", light: "#B5E6E1" },
  "onda-7": { shadow: 47, body: "M265 -34H335V16C335 34 331 42 332 56C334 78 355 88 355 124H245C245 88 266 78 268 56C269 42 265 34 265 16Z", left: 244, width: 112, band: "#17635C", light: "#3E8F87" },
};

export function OndaHandpiece({ id, type }: { id: string; type: keyof typeof ONDA }) {
  const { shadow, body, left, width, band, light } = ONDA[type];
  const from = left + 2;
  const to = left + width - 2;
  return (
    <g transform="translate(0 16.5)">
      <ellipse cx="300" cy="175" rx={shadow} ry="3.5" fill="rgba(120,58,42,.42)" filter="url(#tx-h3)" />
      <clipPath id={`${id}-co`}><path d={body} /></clipPath>
      <path d={body} fill="url(#tx-hm)" />
      <g clipPath={`url(#${id}-co)`}>
        <path d={body} fill="none" stroke="#4E5056" strokeWidth="12" opacity=".45" filter="url(#tx-hs)" />
        <rect x="200" y="2" width="200" height="11" fill={band} />
        <rect x="200" y="2" width="200" height="3" fill={light} opacity=".8" />
      </g>
      <rect x={left} y="122" width={width} height="15" rx="2" fill={band} />
      <rect x={left} y="122" width={width} height="4" rx="2" fill={light} opacity=".85" />
      <path d={`M${from} 137H${to}V148H${from}Z`} fill="url(#tx-hm)" />
      <path d={`M${from} 148H${to}V158Q${to} 172 ${to - 15} 172H${from + 15}Q${from} 172 ${from} 158Z`} fill="url(#tx-hc)" />
      <path d={`M${from} 148H${to}`} stroke="#5E6066" strokeWidth="1.2" opacity=".6" />
    </g>
  );
}

export function OligioHandpiece({ id }: { id: string }) {
  return (
    <g transform="translate(0 16.5)">
      <ellipse cx="300" cy="175" rx="41" ry="3.5" fill="rgba(120,58,42,.42)" filter="url(#tx-h3)" />
      <clipPath id={`${id}-wo`}>
        <path d={OLIGIO} />
      </clipPath>
      <path d={OLIGIO} fill="#FBFAFA" />
      <g clipPath={`url(#${id}-wo)`}>
        <path d={OLIGIO} fill="none" stroke="#8F8B92" strokeWidth="22" opacity=".62" filter="url(#tx-hs)" />
        <path d="M274 -34C268 20 264 44 266 76C267 94 270 108 273 121" fill="none" stroke="#fff" strokeWidth="9" filter="url(#tx-hs)" />
      </g>
      <path d={OLIGIO} fill="none" stroke="#B9B5BA" strokeWidth="1.2" />
      <rect x="290" y="22" width="20" height="50" rx="10" fill="#D5D3D8" />
      <rect x="292.5" y="24.5" width="15" height="45" rx="7.5" fill="url(#tx-hb)" />
      <path d="M297 32V52" stroke="#fff" strokeWidth="2.5" strokeLinecap="round" opacity=".7" />
      <circle cx="300" cy="98" r="3" fill="#8D8A90" />
      <path d="M262 121H338V129H262Z" fill="#D9D6DA" />
      <path d="M262 121H338" stroke="#8F8B92" strokeWidth="1.2" />
      <path d="M260 129H340L336 164Q335 171 328 171H272Q265 171 264 164Z" fill="url(#tx-ho)" />
      <path d="M260 129H340L339 137H261Z" fill="#FFC79C" opacity=".75" />
      <path d="M279 138L281 170M321 138L319 170" stroke="#8E3F12" strokeWidth="1.2" opacity=".45" />
      <path d="M268 168.5H332" stroke="#FFE2C8" strokeWidth="2.4" strokeLinecap="round" />
    </g>
  );
}

export function ShurinkHandpiece({ id }: { id: string }) {
  return (
    <g transform="translate(0 16.5)">
      <ellipse cx="300" cy="175" rx="79" ry="3.5" fill="rgba(120,58,42,.42)" filter="url(#tx-h3)" />
      <clipPath id={`${id}-ws`}>
        <path d={SHURINK} />
      </clipPath>
      <path d={SHURINK} fill="#FBFAFA" />
      <g clipPath={`url(#${id}-ws)`}>
        <path d={SHURINK} fill="none" stroke="#8F8B92" strokeWidth="22" opacity=".62" filter="url(#tx-hs)" />
        <path d="M414 -34C408 24 401 52 397 80C394 100 393 116 393 133H377C378 114 379 98 382 78C386 50 393 22 397 -34Z" fill="#A5A2A8" />
        <path d="M396 -34C392 22 385 50 381 78C378 98 377 114 376 133" fill="none" stroke="#6F6C73" strokeWidth="1.4" />
        <path d="M326 -34C314 26 292 54 262 78C242 94 232 108 231 133" fill="none" stroke="#fff" strokeWidth="16" filter="url(#tx-hs)" />
        <path d="M210 124H390" stroke="#B9B5BA" strokeWidth="1.2" />
      </g>
      <path d={SHURINK} fill="none" stroke="#B9B5BA" strokeWidth="1.2" />
      <path d="M206 133H394V157Q394 171 380 171H220Q206 171 206 157Z" fill="url(#tx-hb)" />
      <path d="M206 133H394V141H206Z" fill="#9CC3EE" opacity=".55" />
      <path d="M206 141H394" stroke="#173E70" strokeWidth="1" opacity=".4" />
      <path d="M222 168H378" stroke="#DCEBFB" strokeWidth="3" strokeLinecap="round" />
      <path d="M286 150H314" stroke="#fff" strokeWidth="3" strokeLinecap="round" opacity=".75" />
    </g>
  );
}

export function TreatmentWaveDefs() {
  return (
    <svg width="0" height="0" style={{ position: "absolute" }} aria-hidden="true">
      <defs>
        <linearGradient id="tx-oa" gradientUnits="userSpaceOnUse" x1="-210" y1="0" x2="210" y2="0">
          <stop offset="0" stopColor="#6DB061" stopOpacity="0" />
          <stop offset=".28" stopColor="#6DB061" />
          <stop offset=".72" stopColor="#6DB061" />
          <stop offset="1" stopColor="#6DB061" stopOpacity="0" />
        </linearGradient>
        <linearGradient id="tx-ob" gradientUnits="userSpaceOnUse" x1="-210" y1="0" x2="210" y2="0">
          <stop offset="0" stopColor="#F7FFF0" stopOpacity="0" />
          <stop offset=".28" stopColor="#F7FFF0" />
          <stop offset=".72" stopColor="#F7FFF0" />
          <stop offset="1" stopColor="#F7FFF0" stopOpacity="0" />
        </linearGradient>
        <filter id="tx-of" x="-20%" y="-200%" width="140%" height="500%">
          <feGaussianBlur stdDeviation="9" />
        </filter>
      </defs>
    </svg>
  );
}
