"use client";

import Image from "next/image";
import { useActionState, useEffect, useId, useRef, useState, type ReactNode } from "react";
import { AdminButton, AdminInput, AdminTextarea, adminButtonClass } from "@/app/admin/ui";
import { replayIndexNow } from "@/app/admin/seoActions";
import { saveSettings } from "@/app/admin/siteSettingsActions";
import { aiCrawlers, analyticsProviders, approvedSetting, socialLinks, verificationProviders, type Connection, type SearchProvider, type SearchSettings, type SiteBasics, type SiteSettingKey } from "@/lib/siteSettingsModel";
import type { readGeoProfile } from "@/lib/siteSettings";
import styles from "./settings.module.css";

function FieldLabel({ children }: { children: ReactNode }) {
  return <span className={styles.label}>{children}</span>;
}

// A settings group: serif title and note on the left, fields on the right (30-admin-ghost-06).
// A note given as lines keeps those line breaks.
export function SettingsSection({ title, note, children, id }: { title: string; note?: string | string[]; children: ReactNode; id?: string }) {
  return <section className={styles.section} id={id}>
    <h2>{title}{note ? <small>{Array.isArray(note) ? note.map((line) => <span className={styles.line} key={line}>{line}</span>) : note}</small> : null}</h2>
    <div className={styles.rows}>{children}</div>
  </section>;
}

function Field({ label, children, action, name }: { label: ReactNode; children: ReactNode; action?: ReactNode; name?: string }) {
  return <div className={styles.row}>
    {name ? <label className={styles.label} htmlFor={name}>{label}</label> : <FieldLabel>{label}</FieldLabel>}
    <div className={styles.field}>{children}</div>
    {action}
  </div>;
}

function Switch({ name, label, checked, onChange, disabled }: { name: string; label: string; checked: boolean; onChange?: (value: boolean) => void; disabled?: boolean }) {
  const props = onChange ? { checked, onChange: (event: React.ChangeEvent<HTMLInputElement>) => onChange(event.target.checked) } : { defaultChecked: checked };
  return <label className={styles.switch}>
    <input {...props} type="checkbox" role="switch" name={name} aria-label={label} disabled={disabled} />
    <span aria-hidden="true"/>
  </label>;
}

type FormProps = { tab: SiteSettingKey; children: ReactNode };
export function SettingsForm({ tab, children }: FormProps) {
  const [result, action, pending] = useActionState(saveSettings.bind(null, tab), null);
  const [reset, setReset] = useState(0);
  return <form action={action} onReset={() => setReset(n => n + 1)} className={styles.form}>
    <div className={styles.groups} data-settings-group={tab} key={reset}>{children}</div>
    <SettingsActions result={result} pending={pending} />
  </form>;
}

export function SettingsActions({ result, pending, uploading, onCancel }: {
  result: { ok: boolean; message: string } | null;
  pending: boolean;
  uploading?: boolean;
  onCancel?: () => void;
}) {
  return <div className={styles.actions}><div className={styles.actionsInner}>
    {result ? <p className={result.ok ? styles.saved : styles.error} role="status">{result.message}</p> : null}
    <AdminButton type={onCancel ? "button" : "reset"} onClick={onCancel} disabled={pending || uploading}>변경 취소</AdminButton>
    <AdminButton variant="primary" type="submit" disabled={pending || uploading}>{pending ? "저장 중…" : "저장"}</AdminButton>
  </div></div>;
}

export function ShareImagePreview({ src, alt, children }: { src?: string; alt: string; children?: ReactNode }) {
  return <div className={styles.share}>
    {src ? <Image src={src} width={240} height={126} alt={alt} unoptimized /> : <span>1200 × 630</span>}
    {children}
  </div>;
}

// Image upload as a dashed drop area with the current picture inside (30-admin-ghost-06).
function AssetDrop({ name, current, preview, onPreview }: { name: "favicon" | "shareImage"; current?: string; preview?: string; onPreview?: (url?: string) => void }) {
  const id = useId();
  const created = useRef<string>(undefined);
  const [file, setFile] = useState<File>();
  useEffect(() => () => { if (created.current) URL.revokeObjectURL(created.current); }, []);
  return <div className={styles.assetDrop}>
    <label className={styles.dropzone} data-kind={name} data-filled={preview ? "" : undefined}>
      {preview ? <Image src={preview} alt="" width={name === "favicon" ? 64 : 1200} height={name === "favicon" ? 64 : 630} unoptimized /> : null}
      <span className={adminButtonClass("secondary", "sm")}>이미지 올리기</span>
      <input className="srOnly" id={id} type="file" name={name} accept={name === "favicon" ? "image/png" : "image/png,image/jpeg,image/webp,image/avif"} onChange={event => {
        if (created.current) URL.revokeObjectURL(created.current);
        const next = event.target.files?.[0];
        setFile(next);
        created.current = next ? URL.createObjectURL(next) : undefined;
        onPreview?.(created.current);
      }}/>
    </label>
    {file ? <small className={styles.fileName} title={file.name}>{file.name}</small> : null}
    {current && !file ? <label className={styles.resetImage}><input type="checkbox" name={name === "favicon" ? "resetFavicon" : "resetShareImage"}/> 기본값으로 복원</label> : null}
  </div>;
}

export function BasicSettings({ site, fallbackName }: { site: SiteBasics; fallbackName: string; hostname?: string }) {
  return <SettingsForm tab="site"><BasicFields key={JSON.stringify(site)} site={site} fallbackName={fallbackName} /></SettingsForm>;
}

function BasicFields({ site, fallbackName }: { site: SiteBasics; fallbackName: string }) {
  const [allowed, setAllowed] = useState(site.searchAllowed !== false);
  const [name, setName] = useState(site.name || fallbackName);
  const [description, setDescription] = useState(site.description ?? "");
  const [faviconPreview, setFaviconPreview] = useState<string>();
  const [sharePreview, setSharePreview] = useState<string>();
  const icon = faviconPreview || site.favicons?.[32] || site.favicon;
  const share = sharePreview || site.shareImage;
  return <>
    <SettingsSection title="검색 노출" note={["점검 중일 때만 잠깐 끄세요.", "끄면 검색·AI에 새로 수집되지 않습니다."]}>
      <div className={styles.toggleRow}>
        <b>검색엔진·AI 노출 허용</b>
        <span className={`${styles.state} ${allowed ? "" : styles.stateOff}`}>{allowed ? "노출 중" : "노출 꺼짐"}</span>
        <span className={styles.spacer} aria-hidden="true" />
        <Switch name="searchAllowed" label="검색엔진·AI 노출 허용" checked={allowed} onChange={setAllowed} />
      </div>
    </SettingsSection>
    <SettingsSection title="사이트 정보" note={["브라우저 탭, 검색 결과,", "공유 미리보기에 쓰입니다."]}>
      <div className={styles.stack}>
        <label className={styles.stackLabel} htmlFor="site-name">사이트 이름</label>
        <AdminInput id="site-name" name="name" maxLength={100} value={name} onChange={e => setName(e.target.value)} />
        <small className={styles.cap}>페이지 제목 뒤에 붙습니다 · 예: 세르프와 써마지의 차이 | {name || fallbackName}</small>
        <label className={`${styles.stackLabel} ${styles.nextField}`} htmlFor="site-description">사이트 설명</label>
        <AdminTextarea id="site-description" name="description" maxLength={160} rows={2} className={styles.description} placeholder="사이트 기본 설명 — 검색 결과에서 제목 아래에 표시됩니다."
          value={description} onChange={e => setDescription(e.target.value)} />
        <div className={styles.capRow}><small>칼럼별 설명이 없을 때 이 문구를 씁니다</small><small>{description.length} / 160자</small></div>
      </div>
    </SettingsSection>
    <SettingsSection title="이미지" note="권장 크기를 지키면 잘리지 않습니다.">
      <div className={styles.imageGrid}>
        <div>
          <span className={styles.stackLabel}>공유 대표 이미지</span>
          <AssetDrop name="shareImage" current={site.shareImage} preview={share && share !== "/opengraph-image" ? share : undefined} onPreview={setSharePreview} />
          <small className={styles.cap}><span className={styles.line}>1200 × 630</span><span className={styles.line}>카카오톡·문자로 주소를 보낼 때 함께 뜨는 그림입니다.</span></small>
        </div>
        <div>
          <span className={styles.stackLabel}>파비콘</span>
          <AssetDrop name="favicon" current={site.favicon || site.favicons?.[32]} preview={icon || undefined} onPreview={setFaviconPreview} />
          <small className={styles.cap}><span className={styles.line}>PNG 512 × 512</span><span className={styles.line}>브라우저 탭과 휴대폰 홈 화면 아이콘으로 쓰입니다.</span></small>
        </div>
      </div>
    </SettingsSection>
    <SettingsSection title="연결 링크" note={["AI가 같은 병원으로 묶어 알아보도록", "공식 채널만 넣으세요."]}>
      <div className={styles.linkGrid}>
        {socialLinks.map(([key, label, placeholder]) => <div key={key}>
          <label className={styles.stackLabel} htmlFor={key}>{label}</label>
          <AdminInput id={key} name={key} type="url" placeholder={placeholder} defaultValue={site.links?.[key]} />
        </div>)}
      </div>
    </SettingsSection>
  </>;
}

function ConnectionRow({ provider, connection, label, symbol, color }: { provider: SearchProvider; connection?: Connection; label: string; symbol: string; color: string }) {
  const [code, setCode] = useState(connection?.code ?? "");
  const [enabled, setEnabled] = useState(connection?.enabled ?? false);
  const [editing, setEditing] = useState(false);
  const filled = Boolean(code.trim());
  const status = filled ? enabled ? "✓ 사용 중" : "꺼짐" : "미등록";
  const shortened = code.length > 12 ? `${code.slice(0, 4)}···${code.slice(-6)}` : code;
  return <div className={styles.connection}>
    <div className={styles.provider}><span aria-hidden="true" style={{ background: color }}>{symbol}</span>{label}</div>
    <span className={`${styles.badge} ${enabled && filled ? styles.active : styles.off}`}>{status}</span>
    <div className={styles.codeField}>
      {editing ? <AdminInput name={provider} value={code} autoFocus onChange={e => {
        setCode(e.target.value);
        if (!code.trim() && e.target.value.trim()) setEnabled(true);
      }} placeholder={provider === "daum" ? "URL 인증키 (로그인 PIN 제외)" : "발급받은 코드"} aria-label={`${label} 코드`} maxLength={256}/>
        : <><input type="hidden" name={provider} value={code}/><code>{shortened}</code></>}
    </div>
    <AdminButton type="button" variant="ghost" onClick={() => setEditing(!editing)}>{editing ? "확인" : filled ? "수정" : "코드 입력"}</AdminButton>
    <Switch name={`${provider}Enabled`} label={`${label} 켜기`} checked={enabled && filled} disabled={!filled} onChange={setEnabled}/>
  </div>;
}

function CopyAddress({ url }: { url: string }) {
  const [message, setMessage] = useState("");
  return <>
    <AdminButton type="button" onClick={async () => {
      try { await navigator.clipboard.writeText(url); setMessage("복사했습니다."); }
      catch { setMessage("주소를 선택해 복사해 주세요."); }
    }}>복사</AdminButton>
    <span className="srOnly" role="status">{message}</span>
  </>;
}

export function SearchSettingsForm({ providers, siteUrl, lastRequest, indexNow }: { providers: SearchSettings; siteUrl: string; lastRequest?: string; indexNow: boolean }) {
  const requestForm = useRef<HTMLFormElement>(null);
  const [status, action, pending] = useActionState(replayIndexNow, null);
  return <>
    <div className={styles.notice}>처음이라면 <b>구글 서치콘솔 + 네이버 서치어드바이저</b> 두 개만 연결해도 충분합니다. 각 사이트에서 받은 소유 확인 코드를 붙여넣으면 됩니다.</div>
    <SettingsForm tab="search">
      <div className={styles.sectionStack}>
        <SettingsSection title="검색엔진 소유 확인" note="사이트 주인임을 확인해야 검색 노출 현황을 볼 수 있습니다.">
          {verificationProviders.map(([key, symbol, label, color]) => <ConnectionRow key={key} {...{ provider: key, symbol, label, color }} connection={providers[key]} />)}
        </SettingsSection>
        <SettingsSection title="방문자 분석" note="대시보드 숫자는 구글 애널리틱스(GA4)에서 가져옵니다.">
          {analyticsProviders.map(([key, symbol, label, color]) => <ConnectionRow key={key} {...{ provider: key, symbol, label, color }} connection={providers[key]} />)}
        </SettingsSection>
      </div>
      <div className={styles.sectionStack}>
        <SettingsSection title="자동으로 만들어지는 주소" note="검색엔진에 제출할 때 복사해 쓰세요. 칼럼을 발행하면 자동 갱신됩니다.">
          {([["사이트맵", "/sitemap.xml"], ["RSS", "/rss.xml"]] as const).map(([label, path]) =>
            <Field key={path} label={label} action={<CopyAddress url={siteUrl + path} />}>
              <a href={path} target="_blank" rel="noreferrer">{new URL(siteUrl).host}{path}</a>
            </Field>)}
          <Field label="색인 요청 (IndexNow)" action={<AdminButton type="button" disabled={pending} onClick={() => requestForm.current?.requestSubmit()}>{pending ? "요청 중…" : "지금 다시 요청"}</AdminButton>}>
            <span className={`${styles.badge} ${indexNow ? styles.active : styles.off}`}>{indexNow ? "✓ 자동" : "미등록"}</span>
            <small>{lastRequest || "요청 기록 없음"} · 하루 최대 3회</small>
            {status ? <small role="status">{status.message}</small> : null}
          </Field>
        </SettingsSection>
      </div>
    </SettingsForm>
    <form ref={requestForm} action={action} hidden />
  </>;
}

type GeoForm = {
  geo: import("@/lib/siteSettingsModel").GeoSettings;
  profile: ReturnType<typeof readGeoProfile>;
  hours: { day: string; label: string; value: string }[];
  treatments: string[];
};

function InputField({ label, name, value, multiline, hint, review }: { label: ReactNode; name: string; value: string; multiline?: boolean; hint?: string; review?: boolean }) {
  const [text, setText] = useState(value);
  const incomplete = review && !approvedSetting(text);
  const props = { id: name, name, value: text, onChange: (event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setText(event.target.value) };
  return <Field label={label} name={name}>
    {multiline ? <AdminTextarea {...props} rows={2} className={incomplete ? styles.missing : undefined} placeholder={hint} /> : <AdminInput {...props} placeholder={hint} />}
    {incomplete ? <small className={styles.error}>[원장 확인] 비어 있습니다 — 소속 학회, 자격을 한 줄씩 입력하세요.</small> : null}
  </Field>;
}

export function GeoSettingsForm({ geo, profile, hours, treatments }: GeoForm) {
  return <>
    <div className={styles.notice}><b>AI 검색(ChatGPT·Perplexity·구글 AI 등)</b>이 글로리의원을 정확히 소개하도록 돕는 설정입니다.
      병원·원장 정보는 구조화 데이터와 AI 소개에 반영됩니다.</div>
    <SettingsForm tab="geo">
      <div className={styles.sectionStack}>
        <SettingsSection title="AI 수집 허용" note="끄면 해당 AI 봇에 사이트 수집 제한을 보냅니다.">
          {aiCrawlers.map(({ key, label, agents }) => <Field key={key} label={label} action={<Switch name={`bot-${key}`} label={`${label} 수집 허용`} checked={geo.bots?.[key] !== false} />}>
            <small>{agents.join(" · ")}</small>
          </Field>)}
        </SettingsSection>
        <SettingsSection title="병원 정보" note="AI가 진료기관을 소개할 때 쓰는 기본 정보입니다.">
          <InputField label="병원 이름" name="clinicName" value={profile.clinicName}/>
          <InputField label="주소" name="clinicAddress" value={profile.clinicAddress}/>
          <InputField label="전화" name="clinicPhone" value={profile.clinicPhone}/>
          <Field label="진료 시간"><details className={styles.details}>
            <summary><small>홈 화면 진료 안내와 같은 값을 씁니다</small><span>진료 시간 수정 →</span></summary>
            <div className={styles.hours}>{hours.map(({ day, label, value }) =>
              <label key={day}>{label}<AdminInput name={`hours-${day}`} defaultValue={value} placeholder="휴무 또는 11:00–20:00"/></label>)}</div>
          </details></Field>
          <Field label="진료 항목"><div className={styles.tags}>{treatments.map(label => <span key={label}>{label}</span>)}</div><small>시술 목록에서 자동</small></Field>
        </SettingsSection>
      </div>
      <div className={styles.sectionStack}>
        <SettingsSection title="원장 정보" note="AI가 글을 쓴 의료인의 자격과 경력을 확인하는 데 사용합니다." id="doctor-profile">
          <Field label="이름 · 직함"><div className={styles.two}>
            <AdminInput name="doctorName" aria-label="원장 이름" defaultValue={profile.doctorName} />
            <AdminInput name="doctorRole" aria-label="원장 직함" defaultValue={profile.doctorRole} />
          </div></Field>
          <Field label="학력 · 경력"><div className={styles.profileRows}>
            <AdminTextarea aria-label="학력" name="education" rows={2} defaultValue={profile.education}/>
            <AdminTextarea aria-label="경력" name="career" rows={3} defaultValue={profile.career}/>
          </div></Field>
          <Field label="피부미용진료 경력"><AdminInput type="number" min={0} max={99} required name="experienceYears" defaultValue={profile.experienceYears} /></Field>
          <InputField label="칼럼 근거 칩 (한 줄에 하나)" name="trustChips" value={profile.trustChips} multiline />
          <InputField label="진료 지역" name="areaServed" value={profile.areaServed} />
          <Field label="AI 이미지 하루 한도 (장)"><AdminInput type="number" min={0} max={200} required name="aiImageDailyLimit" defaultValue={profile.aiImageDailyLimit} /></Field>
          <InputField label="학회 · 자격" name="credentials" value={profile.credentials} multiline review />
          <InputField label="외부 프로필" name="profiles" value={profile.profiles} hint="학회·언론·병원 소개 페이지 주소 (한 줄에 하나)" multiline />
        </SettingsSection>
        <SettingsSection title="AI 소개 문구 (llms.txt)" note="AI가 사이트를 처음 읽을 때 맨 위에서 보는 소개입니다.">
          <AdminTextarea aria-label="AI 소개 문구" name="introduction" rows={3} defaultValue={profile.introduction} placeholder="[원장 확인] 병원 소개 2~3줄" />
          <div className={styles.introHelp}>
            <small>아래 목록(칼럼·시술 페이지)은 발행할 때마다 자동으로 붙습니다.</small>
            <a className={styles.textLink} href="/llms.txt" target="_blank" rel="noreferrer">llms.txt 미리보기 ↗</a>
          </div>
        </SettingsSection>
      </div>
      <details className={styles.advanced}>
        <summary><strong>고급 설정</strong><span>robots.txt 규칙 직접 편집 · sitemap 제외 페이지 ⌄</span></summary>
        <label className={styles.blocked}>추가로 막을 경로 <AdminTextarea name="blockedPaths" rows={4} defaultValue={(geo.blockedPaths ?? []).join("\n")} placeholder="/경로 (한 줄에 하나)" /></label>
      </details>
    </SettingsForm>
  </>;
}
