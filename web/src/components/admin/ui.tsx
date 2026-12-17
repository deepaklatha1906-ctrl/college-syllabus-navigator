import type { ReactNode } from "react";

/** Small presentational helpers shared by the admin pages. */

const STATUS_STYLES: Record<string, string> = {
  DRAFT: "bg-zinc-100 text-zinc-700 ring-zinc-300",
  IN_REVIEW: "bg-amber-50 text-amber-800 ring-amber-300",
  PUBLISHED: "bg-emerald-50 text-emerald-800 ring-emerald-300",
  ARCHIVED: "bg-stone-100 text-stone-600 ring-stone-300",
  FAILED: "bg-red-50 text-red-700 ring-red-300",
  QUEUED: "bg-zinc-100 text-zinc-700 ring-zinc-300",
  RUNNING: "bg-sky-50 text-sky-700 ring-sky-300",
  SUCCEEDED: "bg-emerald-50 text-emerald-800 ring-emerald-300",
};

export function StatusBadge({ status }: { status: string }) {
  const style = STATUS_STYLES[status] ?? STATUS_STYLES.DRAFT;
  return (
    <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset ${style}`}>
      {status.replaceAll("_", " ")}
    </span>
  );
}

const SEVERITY_STYLES: Record<string, string> = {
  error: "bg-red-50 text-red-700 ring-red-300",
  warning: "bg-amber-50 text-amber-800 ring-amber-300",
  info: "bg-sky-50 text-sky-700 ring-sky-300",
};

export function SeverityBadge({ severity }: { severity: string }) {
  const style = SEVERITY_STYLES[severity] ?? SEVERITY_STYLES.info;
  return (
    <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-semibold uppercase ring-1 ring-inset ${style}`}>
      {severity}
    </span>
  );
}

export function Card({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <div className={`rounded-xl border border-zinc-200 bg-white shadow-sm ${className}`}>{children}</div>;
}

export function Field({ label, children, hint }: { label: string; children: ReactNode; hint?: string }) {
  return (
    <label className="block text-sm">
      <span className="mb-1 block font-medium text-zinc-700">{label}</span>
      {children}
      {hint ? <span className="mt-1 block text-xs text-zinc-500">{hint}</span> : null}
    </label>
  );
}

export const inputClass =
  "w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 shadow-sm outline-none transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-200";

export function Notice({
  tone = "info",
  children,
}: {
  tone?: "info" | "error" | "success";
  children: ReactNode;
}) {
  const styles = {
    info: "border-sky-200 bg-sky-50 text-sky-900",
    error: "border-red-200 bg-red-50 text-red-800",
    success: "border-emerald-200 bg-emerald-50 text-emerald-900",
  }[tone];
  return <div className={`rounded-lg border px-4 py-3 text-sm ${styles}`}>{children}</div>;
}

export function buttonClass(variant: "primary" | "secondary" | "danger" = "primary"): string {
  const base =
    "inline-flex items-center justify-center rounded-lg px-4 py-2 text-sm font-medium shadow-sm transition focus:outline-none focus-visible:ring-2 focus-visible:ring-offset-1 disabled:opacity-50";
  const variants = {
    primary: "bg-emerald-600 text-white hover:bg-emerald-700 focus-visible:ring-emerald-400",
    secondary: "border border-zinc-300 bg-white text-zinc-800 hover:bg-zinc-50 focus-visible:ring-zinc-400",
    danger: "bg-red-600 text-white hover:bg-red-700 focus-visible:ring-red-400",
  };
  return `${base} ${variants[variant]}`;
}
