"use client";

import { ReactNode, useEffect } from "react";
import { initials } from "@/lib/format";

export function Logo({ size = 40, light = false }: { size?: number; light?: boolean }) {
  const bg = light ? "#fff" : "#0b4fbf";
  const fg = light ? "#1a1f26" : "#fff";
  return (
    <svg width={size} height={size} viewBox="0 0 100 100" aria-label="blue energy">
      <rect width="100" height="100" rx="28" fill={bg} />
      <path d="M50 17 C60 33 74 46 74 62 A24 24 0 0 1 26 62 C26 46 40 33 50 17Z" fill={fg} />
      <path d="M50 50 C54 56 59 60 59 66 A9 9 0 0 1 41 66 C41 60 46 56 50 50Z" fill={bg} />
    </svg>
  );
}

export function Topbar({ title, sub, children }: { title: string; sub?: string; children?: ReactNode }) {
  return (
    <div className="topbar">
      <div>
        <h1>{title}</h1>
        {sub && <div className="sub">{sub}</div>}
      </div>
      <div className="actions">{children}</div>
    </div>
  );
}

export function Kpi({
  label, value, sub, color, icon, dark,
}: { label: string; value: ReactNode; sub?: ReactNode; color?: string; icon?: ReactNode; dark?: boolean }) {
  return (
    <div className={`card kpi${dark ? " dark" : ""}`}>
      <div className="k">{label}{icon}</div>
      <div className="v" style={color ? { color } : undefined}>{value}</div>
      {sub && <div className="s" style={dark ? { color: "#8fb4f5" } : undefined}>{sub}</div>}
    </div>
  );
}

export type Tone = "blue" | "solid" | "green" | "red" | "orange" | "dark" | "grey";

export function Chip({ tone = "blue", children }: { tone?: Tone; children: ReactNode }) {
  return <span className={`chip ${tone}`}>{children}</span>;
}

export function Avatar({ name, light }: { name: string | null | undefined; light?: boolean }) {
  return <span className={`av${light ? " light" : ""}`}>{initials(name)}</span>;
}

export function Who({ name, detail, light }: { name: string | null | undefined; detail?: ReactNode; light?: boolean }) {
  return (
    <div className="who">
      <Avatar name={name} light={light} />
      <div>
        <div className="n">{name ?? "—"}</div>
        {detail && <div className="d">{detail}</div>}
      </div>
    </div>
  );
}

export function Bar({ value, max, alert }: { value: number; max: number; alert?: boolean }) {
  const pct = max > 0 ? Math.min(100, (value / max) * 100) : 0;
  return (
    <span className={`bar${alert ? " red" : ""}`}>
      <i style={{ width: `${pct}%` }} />
    </span>
  );
}

export function Modal({
  title, sub, onClose, children, footer, wide,
}: { title: string; sub?: string; onClose: () => void; children: ReactNode; footer?: ReactNode; wide?: boolean }) {
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [onClose]);
  return (
    <div className="overlay" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal" style={wide ? { maxWidth: 760 } : undefined}>
        <h2>{title}</h2>
        {sub && <div className="sub">{sub}</div>}
        {children}
        {footer && <div className="foot">{footer}</div>}
      </div>
    </div>
  );
}

export function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="field">
      <label>{label}</label>
      {children}
    </div>
  );
}

export function Choices<T extends string>({
  options, value, onChange,
}: { options: { value: T; label: string }[]; value: T; onChange: (v: T) => void }) {
  return (
    <div className="choices">
      {options.map((o) => (
        <button type="button" key={o.value} className={o.value === value ? "on" : ""} onClick={() => onChange(o.value)}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Tabs<T extends string>({
  tabs, value, onChange,
}: { tabs: { value: T; label: string }[]; value: T; onChange: (v: T) => void }) {
  return (
    <div className="tabs">
      {tabs.map((t) => (
        <button key={t.value} className={t.value === value ? "on" : ""} onClick={() => onChange(t.value)}>
          {t.label}
        </button>
      ))}
    </div>
  );
}

export function ErrorBox({ error }: { error: string | null }) {
  if (!error) return null;
  return <div className="error">{error}</div>;
}

export function Empty({ children }: { children: ReactNode }) {
  return <div className="empty">{children}</div>;
}

export function Loading() {
  return <div className="empty">Chargement…</div>;
}
