"use client";

/**
 * De bedieningselementen van de configuratoren: kaart, tegels, aanvinktegels, maatveld en kleurstalen.
 *
 * Overgenomen uit de veranda-configurator van Bouw Team Nederland (src/veranda/VerandaConfigurator.tsx,
 * `Card`, `Tiles`, `CheckTiles`, `SizeField`) en de dakkapel-configurator (`Swatches`), ongewijzigd op
 * de imports na. De opmaak staat in veranda/veranda.css.
 */

import { useState, type ReactNode } from "react";
import { PlusIcon } from "@/producten/gedeeld/Icons";
import { MinusIcon } from "@/producten/veranda/icons";

export interface Option<T extends string> {
  id: T;
  label: string;
  text?: string;
  badge?: string;
}

export function Card({ title, hint, children, aside }: { title: string; hint?: string; children: ReactNode; aside?: ReactNode }) {
  return (
    <div className="og-vc-card">
      <div className="og-vc-card__head">
        <h3>{title}</h3>
        {aside}
      </div>
      {hint && <p className="og-vc-card__hint">{hint}</p>}
      {children}
    </div>
  );
}

export function Tiles<T extends string>({
  label,
  options,
  value,
  onChange,
  render,
  disabled,
  columns = 3,
  compact,
}: {
  label: string;
  options: Option<T>[];
  value: T | null;
  onChange: (v: T) => void;
  render?: (o: Option<T>) => ReactNode;
  disabled?: (o: Option<T>) => string | false;
  columns?: 2 | 3;
  compact?: boolean;
}) {
  return (
    <div className={`og-vc-tiles og-vc-tiles--${columns}${compact ? " og-vc-tiles--compact" : ""}`} role="radiogroup" aria-label={label}>
      {options.map((o) => {
        const off = disabled?.(o) || false;
        const selected = value === o.id;
        return (
          <button
            key={o.id}
            type="button"
            role="radio"
            aria-checked={selected}
            aria-disabled={!!off}
            disabled={!!off}
            className={`og-vc-tile${selected ? " is-selected" : ""}`}
            onClick={() => onChange(o.id)}
            title={off || undefined}
          >
            {o.badge && <span className="og-vc-tile__badge">{o.badge}</span>}
            {render && <span className="og-vc-tile__art">{render(o)}</span>}
            <span className="og-vc-tile__label">{o.label}</span>
            {o.text && <span className="og-vc-tile__text">{off || o.text}</span>}
            {!o.text && off && <span className="og-vc-tile__text">{off}</span>}
          </button>
        );
      })}
    </div>
  );
}

/** Like Tiles, but several can be on at once (checkboxes). */
export function CheckTiles<T extends string>({ label, options, value, onChange, render, disabled, columns = 2 }: {
  label: string;
  options: Option<T>[];
  value: readonly T[];
  onChange: (v: T[]) => void;
  render?: (o: Option<T>) => ReactNode;
  disabled?: (o: Option<T>) => string | false;
  columns?: 2 | 3;
}) {
  return (
    <div className={`og-vc-tiles og-vc-tiles--${columns}`} role="group" aria-label={label}>
      {options.map((o) => {
        const off = disabled?.(o) || false;
        const selected = value.includes(o.id);
        return (
          <button
            key={o.id}
            type="button"
            role="checkbox"
            aria-checked={selected}
            aria-disabled={!!off}
            disabled={!!off}
            title={off || undefined}
            className={`og-vc-tile${selected ? " is-selected" : ""}`}
            onClick={() => onChange(selected ? value.filter((v) => v !== o.id) : [...value, o.id])}
          >
            {render && <span className="og-vc-tile__art">{render(o)}</span>}
            <span className="og-vc-tile__label">{o.label}</span>
            {(off || o.text) && <span className="og-vc-tile__text">{off || o.text}</span>}
          </button>
        );
      })}
    </div>
  );
}

/** Leest een getypte maat: "3.500" en "3 500" zijn duizendtallen, "3,5" een komma. */
function leesMaat(raw: string): number {
  let t = raw.trim().replace(/\s/g, "");
  if (/^\d{1,3}(\.\d{3})+$/.test(t)) t = t.replace(/\./g, "");
  return t ? Number(t.replace(",", ".")) : NaN;
}

/** Number input with −/+ and a slider. Buiten min/max geeft een melding in plaats van stil bij te stellen. */
export function SizeField({ id, label, value, range, onChange, unit = "cm", knopStap, schuifStap }: {
  id: string;
  label: string;
  value: number;
  range: { min: number; max: number; step: number };
  onChange: (value: number) => void;
  unit?: string;
  /** Sprong van −/+ (bijv. naar de volgende standaardmaat); standaard `range.step`, net als typen en de schuif. */
  knopStap?: number;
  /** Stap van de schuif; standaard `range.step`. Typen blijft per `range.step`. */
  schuifStap?: number;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  const [klaar, setKlaar] = useState(false);
  const fmt = (n: number) => `${n.toLocaleString("nl-NL")} ${unit}`;
  const fout = (raw: string, af: boolean): string | null => {
    const n = leesMaat(raw);
    if (!raw.trim()) return af ? `Vul een ${label.toLowerCase()} in (${fmt(range.min)} – ${fmt(range.max)}).` : null;
    if (!Number.isFinite(n)) return "Vul alleen een getal in.";
    if (n > range.max) return `De ${label.toLowerCase()} is maximaal ${fmt(range.max)}.`;
    /* Te klein pas na het typen melden: onderweg naar 2500 staat er eerst "2". */
    if (af && n < range.min) return `De ${label.toLowerCase()} is minimaal ${fmt(range.min)}.`;
    return null;
  };
  const melding = draft === null ? null : fout(draft, klaar);
  const commit = (raw: string) => {
    if (fout(raw, true)) { setKlaar(true); return; }
    setDraft(null);
    setKlaar(false);
    onChange(Math.min(range.max, Math.max(range.min, Math.round(leesMaat(raw) / range.step) * range.step)));
  };
  const zet = (n: number) => { setDraft(null); setKlaar(false); onChange(Math.min(range.max, Math.max(range.min, n))); };
  /* Naar de volgende/vorige stap, ook vanaf een getypte tussenmaat. */
  const nudge = (dir: number) => {
    const sprong = knopStap ?? range.step;
    const k = (value - range.min) / sprong;
    zet(range.min + (dir > 0 ? Math.floor(k + 1e-9) + 1 : Math.ceil(k - 1e-9) - 1) * sprong);
  };
  const foutId = `${id}-fout`;
  return (
    <div className="og-vc-size">
      <div className="og-vc-size__head">
        <label htmlFor={id}>{label}</label>
        <span className="og-vc-size__range">{range.min.toLocaleString("nl-NL")} – {fmt(range.max)}</span>
      </div>
      <div className="og-vc-size__input">
        <button type="button" onClick={() => nudge(-1)} aria-label={`${label} verkleinen`} disabled={value <= range.min}><MinusIcon size={16} /></button>
        <span className={`og-vc-size__field${melding ? " is-invalid" : ""}`}>
          <input
            id={id}
            inputMode="numeric"
            value={draft ?? String(value)}
            aria-invalid={melding ? true : undefined}
            aria-describedby={melding ? foutId : undefined}
            onChange={(e) => { setDraft(e.target.value); setKlaar(false); }}
            onBlur={(e) => commit(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") commit((e.target as HTMLInputElement).value);
              else if (e.key === "Escape") { setDraft(null); setKlaar(false); }
            }}
          />
          <span>{unit}</span>
        </span>
        <button type="button" onClick={() => nudge(1)} aria-label={`${label} vergroten`} disabled={value >= range.max}><PlusIcon size={16} /></button>
      </div>
      {melding ? <span id={foutId} className="og-vc-error" role="alert">{melding}</span> : null}
      <input
        type="range"
        className="og-vc-size__slider"
        min={range.min}
        max={range.max}
        step={schuifStap ?? range.step}
        value={value}
        onChange={(e) => zet(Number(e.target.value))}
        aria-label={`${label} schuifregelaar`}
        style={{ ["--fill" as string]: `${((value - range.min) / (range.max - range.min)) * 100}%` }}
      />
    </div>
  );
}

/** Ronde kleurstalen met de naam eronder (en de RAL-code als die erbij staat); de gekozen kleur krijgt een ring. */
export function Swatches<T extends string>({ label, options, value, onChange }: {
  label: string;
  options: { id: T; label: string; hex: string; ral?: string }[];
  value: T;
  onChange: (v: T) => void;
}) {
  return (
    <div className="og-dk-kleuren" role="radiogroup" aria-label={label}>
      {options.map((c) => (
        <button key={c.id} type="button" role="radio" aria-checked={value === c.id} className={`og-dk-kleur${value === c.id ? " is-selected" : ""}`} onClick={() => onChange(c.id)}>
          {/* lichte kleuren krijgen een dun randje, anders valt de staal weg tegen het papier */}
          <span className="og-dk-kleur__chip" style={{ background: c.hex, boxShadow: licht(c.hex) ? "inset 0 0 0 1px rgba(16, 32, 56, 0.18)" : undefined }} />
          <span className="og-dk-kleur__label">
            {c.label}
            {c.ral && <small>{c.ral}</small>}
          </span>
        </button>
      ))}
    </div>
  );
}

function licht(hex: string) {
  const n = parseInt(hex.slice(1), 16);
  return (0.2126 * ((n >> 16) & 255) + 0.7152 * ((n >> 8) & 255) + 0.0722 * (n & 255)) / 255 > 0.8;
}
