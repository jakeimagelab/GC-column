"use client";

import { useActionState, useState } from "react";
import { useFormStatus } from "react-dom";
import { login } from "../actions";
import { AdminButton, AdminInput, AdminLabel } from "../ui";
import styles from "../admin.module.css";

const messages: Record<string, string> = {
  denied: "등록된 계정이 아닙니다.",
  credentials: "이메일과 비밀번호를 확인해 주세요.",
  unavailable: "관리자 로그인에 연결할 수 없습니다.",
};

function LoginSubmit() {
  const { pending } = useFormStatus();
  return <AdminButton variant="primary" className={styles.loginSubmit} type="submit" disabled={pending}>
    {pending ? "로그인 중…" : "로그인"}
  </AdminButton>;
}

export function LoginForm({ initialError }: { initialError?: string }) {
  const [result, action] = useActionState(login, null);
  const [visible, setVisible] = useState(false);
  const [email, setEmail] = useState("");
  const code = result?.error ?? initialError;
  const message = code && Object.hasOwn(messages, code) ? messages[code] : null;

  return <form className={styles.loginForm} action={action}>
    <div><h1>관리자 로그인</h1><p>등록된 계정만 들어올 수 있습니다.</p></div>
    {message ? <p role="alert" className={styles.loginError}>{message}</p> : null}
    <AdminLabel>이메일<AdminInput name="email" type="email" value={email} onChange={(event) => setEmail(event.target.value)}
      placeholder="director@gloryclinic.kr" autoComplete="username" maxLength={254} required /></AdminLabel>
    <div className={styles.label}>
      <AdminLabel htmlFor="admin-password">비밀번호</AdminLabel>
      <div className={styles.passwordField}>
        <AdminInput id="admin-password" name="password" type={visible ? "text" : "password"}
          placeholder="비밀번호" autoComplete="current-password" required />
        <AdminButton variant="ghost" aria-controls="admin-password" aria-pressed={visible}
          onClick={() => setVisible((open) => !open)}>{visible ? "숨기기" : "보기"}</AdminButton>
      </div>
    </div>
    <LoginSubmit />
    <div className={styles.loginHelp}>
      <details><summary>비밀번호를 잊으셨나요?</summary><p>비밀번호 재설정은 포토클리닉에 요청해 주세요.</p></details>
      <span>문의 포토클리닉</span>
    </div>
  </form>;
}
