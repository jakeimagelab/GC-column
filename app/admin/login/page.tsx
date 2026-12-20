import type { Metadata } from "next";
import { BrandMonogram } from "@/components/BrandMark";
import { LoginForm } from "./LoginForm";
import styles from "../admin.module.css";

export const metadata: Metadata = { title: "로그인" };

export default async function AdminLogin({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await searchParams;

  return (
    <main className={styles.login}>
      <div className={styles.loginBrand}>
        <span className={styles.loginClinic}><BrandMonogram />GLORY CLINIC</span>
        <div>
          <div className={styles.logo}>Glory<br />Admin</div>
          <p>원장님이 직접 쓰고 발행하는<br />칼럼 관리자</p>
        </div>
        <span className={styles.loginAddress}>gloryclinic.kr/admin</span>
      </div>
      <div className={styles.loginContent}>
        <LoginForm initialError={error} />
      </div>
    </main>
  );
}
