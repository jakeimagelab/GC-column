import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";
import styles from "../admin.module.css";

function classes(...values: (string | undefined)[]) {
  return values.filter(Boolean).join(" ");
}

// Buttons (30-admin-ghost-01): primary = the one main action on a screen,
// secondary = outlined, ghost = text link, danger = hard to undo.
type ButtonVariant = "primary" | "secondary" | "ghost" | "danger";
type ButtonSize = "md" | "sm";

export function adminButtonClass(variant: ButtonVariant = "secondary", size: ButtonSize = "md") {
  return classes(styles.button, styles[variant], size === "sm" ? styles.small : undefined);
}

export function AdminButton({ variant = "secondary", size = "md", className, type = "button", ...props }: ComponentProps<"button"> & { variant?: ButtonVariant; size?: ButtonSize }) {
  return <button {...props} type={type} className={classes(adminButtonClass(variant, size), className)} />;
}

export function AdminLink({ variant = "secondary", size = "md", className, ...props }: ComponentProps<typeof Link> & { variant?: ButtonVariant; size?: ButtonSize }) {
  return <Link {...props} className={classes(adminButtonClass(variant, size), className)} />;
}

export function AdminSwitch({ className, children, ...props }: Omit<ComponentProps<"input">, "type"> & { children?: ReactNode }) {
  const control = <span className={classes(styles.switch, children ? undefined : className)}><input {...props} type="checkbox" role="switch" /></span>;
  return children ? <label className={classes(styles.switchLabel, className)}>{control}<span>{children}</span></label> : control;
}

export function SectionTitle({ className, ...props }: ComponentProps<"h2">) {
  return <h2 {...props} className={classes(styles.sectionTitle, className)} />;
}

export const adminStyles = styles;

export function AdminCard({ heading, actions, className, children, ...props }: ComponentProps<"section"> & { heading?: ReactNode; actions?: ReactNode }) {
  return <section {...props} className={classes(styles.card, className)}>
    {heading || actions ? <div className={styles.cardHeader}>
      {heading ? <h2>{heading}</h2> : null}{actions}
    </div> : null}
    {children}
  </section>;
}

export function AdminInput({ className, ...props }: ComponentProps<"input">) {
  return <input {...props} className={classes(styles.input, className)} />;
}

export function AdminTextarea({ className, ...props }: ComponentProps<"textarea">) {
  return <textarea {...props} className={classes(styles.input, styles.textarea, className)} />;
}

export function AdminSelect({ className, ...props }: ComponentProps<"select">) {
  return <select {...props} className={classes(styles.input, className)} />;
}

export function AdminLabel({ className, children, hint, ...props }: ComponentProps<"label"> & { hint?: ReactNode }) {
  return <label {...props} className={classes(styles.label, className)}>
    {children}{hint ? <small className={styles.help}>{hint}</small> : null}
  </label>;
}

export function SegmentTabs({ className, plain, ...props }: ComponentProps<"nav"> & { plain?: boolean }) {
  return <nav {...props} className={classes(styles.segmentTabs, plain ? styles.plainTabs : undefined, className)} />;
}

type Status = "published" | "draft" | "live" | "scheduled" | "ended" | "off";

export function StatusBadge({ status, children }: { status: Status; children: ReactNode }) {
  return <span className={classes(styles.badge, styles[status])}>{children}</span>;
}

export function AdminTable({ className, ...props }: ComponentProps<"table">) {
  return <div className={styles.tableScroll}>
    <table {...props} className={classes(styles.table, className)} />
  </div>;
}

export function PageHeader({ title, eyebrow, actions, children, className }: {
  title: ReactNode; eyebrow?: ReactNode; actions?: ReactNode; children?: ReactNode; className?: string;
}) {
  return <header className={classes(styles.pageHeader, className)}>
    <div>{eyebrow ? <p className={styles.eyebrow}>{eyebrow}</p> : null}<h1>{title}</h1>{children}</div>
    {actions ? <div className={styles.headerActions}>{actions}</div> : null}
  </header>;
}

export function Chip({ children, type = "checkbox", className, ...props }: Omit<ComponentProps<"input">, "children" | "type"> & {
  children: ReactNode; type?: "checkbox" | "radio";
}) {
  return <label className={classes(styles.chip, className)}>
    <input {...props} type={type} />
    <span>{children}</span>
  </label>;
}

export function AdminTooltip({ className, ...props }: ComponentProps<"span">) {
  return <span {...props} className={classes(styles.tooltip, className)} />;
}

export function AdminToast({ title, children, href, onClose }: {
  title: string; children: ReactNode; href: string; onClose?: () => void;
}) {
  return <div className={styles.toast} role="status">
    <span className={styles.toastIcon} aria-hidden="true">✓</span>
    <div><strong>{title}</strong><span>{children}</span></div>
    <Link href={href} target="_blank" rel="noopener noreferrer">글 보기 ↗</Link>
    {onClose ? <AdminButton aria-label="발행 안내 닫기" variant="ghost" onClick={onClose}>×</AdminButton> : null}
  </div>;
}
