import styles from "../admin.module.css";

export default function AdminLoading() {
  return <p role="status" className={styles.routeLoading}>화면을 불러오는 중입니다.</p>;
}
