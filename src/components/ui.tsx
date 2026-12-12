// Base components (SPEC §6, reference/SJ-System). Styles are in styles/base.css.
import type { ButtonHTMLAttributes, CSSProperties, ReactNode } from "react";
import { Link, type LinkProps } from "react-router-dom";
import { STATE_LABEL, type Band, type WordState } from "../data/types";
import { CrossIcon, DashIcon, DownIcon, EyeIcon, StarIcon, TickIcon } from "./Icon";
import logo from "../assets/logo.webp";
import logoDark from "../assets/logo-dark.webp";
import logoJar from "../assets/logo-jar.webp";
import logoJarDark from "../assets/logo-jar-dark.webp";

// ---- Button ----------------------------------------------------------------
export type ButtonVariant = "primary" | "secure" | "plain" | "icon";
const VARIANT: Record<ButtonVariant, string> = { primary: "b-blue", secure: "b-green", plain: "b-plain", icon: "b-icon" };

/** A pressable button. `primary` = the action, `secure` = Mark, `plain`, `icon` (give it an aria-label). */
export function Button({ variant = "primary", className = "", type = "button", ...rest }: { variant?: ButtonVariant } & ButtonHTMLAttributes<HTMLButtonElement>) {
  return <button type={type} className={`btn ${VARIANT[variant]} ${className}`} {...rest} />;
}
/** The same look for navigation. */
export function ButtonLink({ variant = "primary", className = "", ...rest }: { variant?: ButtonVariant } & LinkProps) {
  return <Link className={`btn ${VARIANT[variant]} ${className}`} {...rest} />;
}
/** A quiet link: what view-only screens use instead of pressable buttons. */
export function QuietLink({ className = "", ...rest }: LinkProps) { return <Link className={`qlink ${className}`} {...rest} />; }

// ---- Word states -------------------------------------------------------------
export function StateIcon({ state, size = 18 }: { state: WordState; size?: number }) {
  switch (state) {
    case "secure": return <StarIcon size={size} />;
    case "correct": return <TickIcon size={size} />;
    case "notyet": return <CrossIcon size={size} />;
    case "slipped": return <DownIcon size={size} />;
    default: return <DashIcon size={size} />;
  }
}

/** A spelling word in its state: icon + fill style, never colour alone. Andika only. */
export function WordChip({ word, state, size = 20, labels = STATE_LABEL, className = "", style }: {
  word: string; state: WordState; size?: 16 | 18 | 20 | 23; labels?: Record<WordState, string>; className?: string; style?: CSSProperties;
}) {
  const small = size < 20;
  return (
    <span className={`chip c-${state} ${className}`} title={labels[state]} style={{ fontSize: size, ...(small ? { height: 36, padding: "0 12px 0 8px", gap: 6 } : null), ...style }}>
      <StateIcon state={state} size={small ? 15 : 18} />
      <span>{word}</span>
      <span className="sr-only">: {labels[state]}</span>
    </span>
  );
}

// ---- Marking tile ------------------------------------------------------------
export type TileMark = "unmarked" | "right" | "notyet";
const SAID: Record<TileMark, string> = { unmarked: "not marked", right: "right", notyet: "not yet" };

/** One word to mark. The whole tile is the button; the state change is instant, with no animation. */
export function MarkingTile({ n, word, mark, onTap, className = "", style }: { n: number; word: string; mark: TileMark; onTap: () => void; className?: string; style?: CSSProperties }) {
  return (
    <button type="button" className={`mtile ${className}`} data-mark={mark} style={style} onClick={onTap} aria-label={`${n}, ${word}: ${SAID[mark]}. Tap to change.`}>
      <span className="mtile-n" aria-hidden="true">{n}</span>
      <span className="mtile-w" aria-hidden="true">{word}</span>
      <span className="mtile-i" aria-hidden="true">{mark === "right" ? <TickIcon size={22} /> : mark === "notyet" ? <CrossIcon size={18} /> : null}</span>
    </button>
  );
}
/** unmarked -> right -> not yet -> unmarked */
export function nextTileMark(m: TileMark): TileMark { return m === "unmarked" ? "right" : m === "right" ? "notyet" : "unmarked"; }

// ---- Set stone ---------------------------------------------------------------
export type StoneKind = "secure" | "partial" | "slipped" | "empty";

/** One stone = one set of ten. Fill shows how many are right; a pink ring = a passed set with a slipped word. */
export function SetStone({ kind, right = 0, of = 10, size = 32, selected = false, label, onClick, className = "", tabIndex }: {
  kind: StoneKind; right?: number; of?: number; size?: number; selected?: boolean; label?: string; onClick?: () => void; className?: string; tabIndex?: number;
}) {
  const border = Math.max(2, Math.round(size / (kind === "slipped" ? 6.4 : 10.7)));
  const style = { width: size, height: size, borderWidth: border, ...(kind === "partial" ? { "--stone-fill": `${Math.round((right / Math.max(1, of)) * 100)}%` } : null) } as CSSProperties;
  const inner = null;
  if (onClick) {
    return <button type="button" className={`stone ${className}`} data-kind={kind} data-selected={selected} aria-pressed={selected} aria-label={label} style={style} tabIndex={tabIndex} onClick={onClick}>{inner}</button>;
  }
  return <span className={`stone ${className}`} data-kind={kind} data-selected={selected} role={label ? "img" : undefined} aria-label={label} style={style}>{inner}</span>;
}
/** How a set should be drawn for a child. */
export function stoneKindFor(set: { passed: boolean; slipped: number; ok: number }): StoneKind {
  if (set.passed) return set.slipped > 0 ? "slipped" : "secure";
  return set.ok > 0 ? "partial" : "empty";
}

// ---- Pills -------------------------------------------------------------------
export type PillTone = "sun" | "sky" | "plum" | "green" | "berry" | "quiet";
export function Pill({ tone = "quiet", children, className = "", style }: { tone?: PillTone; children: ReactNode; className?: string; style?: CSSProperties }) {
  return <span className={`pill p-${tone} ${className}`} style={style}>{children}</span>;
}
/** Marking screens only. */
export function LivePill({ children = "Marking" }: { children?: ReactNode }) { return <span className="live-pill">{children}</span>; }
/** Progress and the Child panel. */
export function ViewOnlyPill() { return <span className="view-only"><EyeIcon size={16} />View only</span>; }

// ---- Initials avatar ---------------------------------------------------------
/** Two letters on the tint of the child's current list. Never a photo. */
export function Initials({ initials, band, size = 32, className = "", style }: { initials: string; band: Band; size?: number; className?: string; style?: CSSProperties }) {
  return <span className={`ini ${size >= 44 ? "h" : ""} ${className}`} data-band={band} aria-hidden="true" style={{ width: size, height: size, fontSize: size >= 44 ? Math.round(size * 0.385) : 12, ...style }}>{initials}</span>;
}

// ---- Summary tile ------------------------------------------------------------
export function SummaryTile({ n, label, names, good = false, className = "" }: { n: number | string; label: string; names?: ReactNode; good?: boolean; className?: string }) {
  return (
    <div className={`sumtile ${className}`} data-good={good}>
      <span className="sumtile-top"><span className="sumtile-n">{n}</span><span className="sumtile-label">{label}</span></span>
      {names ? <span className="sumtile-names">{names}</span> : null}
    </div>
  );
}

/**
 * The logo as a picture: the jar with its wordmark, or the jar alone. Each comes
 * in two files because the dark purple ink disappears on the dark theme; CSS
 * shows the one that suits (`paper` keeps the light one, as paper is always white).
 */
export function LogoImage({ jarOnly = false, paper = false, className = "" }: { jarOnly?: boolean; paper?: boolean; className?: string }) {
  const [light, dark] = jarOnly ? [logoJar, logoJarDark] : [logo, logoDark];
  const width = jarOnly ? 314 : 1100;
  return (
    <span className={`logo-pic ${className}`} aria-hidden="true">
      <img className={paper ? "logo-img" : "logo-img logo-img--light"} src={light} alt="" width={width} height={360} />
      {paper ? null : <img className="logo-img logo-img--dark" src={dark} alt="" width={width} height={360} />}
    </span>
  );
}

/** Spelljar's logo, linking home. */
export function Logo({ to = "/", wordmark = true }: { to?: string; wordmark?: boolean }) {
  return (
    <Link className="logo" to={to} aria-label="Spelljar home">
      <LogoImage jarOnly={!wordmark} />
    </Link>
  );
}
