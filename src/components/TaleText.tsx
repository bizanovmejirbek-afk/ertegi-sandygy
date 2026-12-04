"use client";

import {
  Fragment,
  memo,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type MouseEvent,
  type ReactNode,
} from "react";
import type { Glossary, GlossaryEntry, Hidden, Paragraph, People, Secret, Unit } from "@/content/schema";
import { HiddenObject } from "./game/HiddenObject";
import { SecretMark } from "./game/SecretMark";
import { WordPopup } from "./WordPopup";

type Props = {
  people: People;
  paragraphs: Paragraph[];
  short?: Paragraph[];
  /** Phrase / proverb units; they index into `paragraphs` (the full text). */
  units: Unit[];
  /** Only the entries this tale references. */
  glossary: Glossary;
  /** Hidden objects and secrets, placed by full-text paragraph index: shown in the full version only. */
  hidden?: Hidden[];
  secrets?: Secret[];
};

/** One marker after token `after` of its paragraph. The game components render nothing when logged out. */
type Marker = { key: string; after: number; node: ReactNode };

type Mode = "short" | "full";
type Open = { key: string; entry: GlossaryEntry | null; surface: string; anchor: HTMLElement };

/** Coloured underline: a key word that looks like Kazakh, checked by the team. */
const underlined = (e: GlossaryEntry | undefined) => !!e && e.key && e.cognate && e.verified;

const NO_UNITS: Unit[] = [];
const NO_MARKERS: Marker[] = [];
const NO_HIDDEN: Hidden[] = [];
const NO_SECRETS: Secret[] = [];

/** BCP 47 tags for the original text (Uzbek stays Cyrillic). */
const LANG: Record<People, string> = { kz: "kk", uz: "uz-Cyrl", tt: "tt", kg: "ky" };

/**
 * The tale text. Every word is a <button data-i> inside a [data-p] paragraph; one delegated click
 * handler on the container opens the single WordPopup. Paragraphs are memoised so opening or closing
 * the popup does not re-render the ~4,500 words of the longest tale.
 */
export function TaleText({ people, paragraphs, short, units, glossary, hidden = NO_HIDDEN, secrets = NO_SECRETS }: Props) {
  const color = `var(--color-${people})`;
  const hasShort = !!short && short.length > 0;
  const [mode, setMode] = useState<Mode>(hasShort ? "short" : "full");
  const paras = mode === "short" && short ? short : paragraphs;

  const translatable = people !== "kz";
  const kkIdx = useMemo(
    () => (translatable ? paras.flatMap((p, i) => (p.kk ? [i] : [])) : []),
    [paras, translatable],
  );
  const [shown, setShown] = useState<ReadonlySet<number>>(() => new Set());
  const allShown = kkIdx.length > 0 && kkIdx.every((i) => shown.has(i));
  const toggleKk = useCallback(
    (i: number) =>
      setShown((s) => {
        const n = new Set(s);
        if (n.has(i)) n.delete(i);
        else n.add(i);
        return n;
      }),
    [],
  );

  const unitsByPara = useMemo(() => {
    const m = new Map<number, Unit[]>();
    for (const u of units) m.set(u.para, [...(m.get(u.para) ?? []), u]);
    for (const list of m.values()) list.sort((a, b) => a.from - b.from);
    return m;
  }, [units]);

  // Per-paragraph marker lists, built once: a marker's found state lives in the game context, so
  // finding one re-renders only that marker, never the paragraphs.
  const markersByPara = useMemo(() => {
    const m = new Map<number, Marker[]>();
    const add = (para: number, mk: Marker) => m.set(para, [...(m.get(para) ?? []), mk]);
    for (const h of hidden)
      add(h.para, { key: `h-${h.id}`, after: h.after, node: <HiddenObject id={h.id} icon={h.icon} nameKk={h.nameKk} /> });
    for (const x of secrets) add(x.para, { key: `s-${x.id}`, after: x.after, node: <SecretMark id={x.id} /> });
    return m;
  }, [hidden, secrets]);

  const hasCognate = useMemo(
    () => paras.some((p) => p.tokens.some((t) => t.lemmaId && underlined(glossary[t.lemmaId]))),
    [paras, glossary],
  );

  const [open, setOpen] = useState<Open | null>(null);
  const anchorRef = useRef<HTMLElement | null>(null);

  // Highlight the open word without re-rendering its paragraph.
  useEffect(() => {
    if (!open) return;
    open.anchor.setAttribute("data-active", "");
    return () => open.anchor.removeAttribute("data-active");
  }, [open]);

  const close = useCallback(() => {
    const a = anchorRef.current;
    anchorRef.current = null;
    setOpen(null);
    // Back to the word, unless an outside click already put focus on something else.
    const ae = document.activeElement;
    if (a && a.isConnected && (!ae || ae === document.body || ae.closest('[role="dialog"]'))) {
      a.focus({ preventScroll: true });
    }
  }, []);

  const onTextClick = (e: MouseEvent<HTMLDivElement>) => {
    const btn = (e.target as Element).closest<HTMLElement>("button[data-i]");
    const pEl = btn?.closest<HTMLElement>("[data-p]");
    if (!btn || !pEl || !e.currentTarget.contains(btn)) return;
    const pi = Number(pEl.dataset.p);
    const i = Number(btn.dataset.i);
    const tokens = paras[pi]?.tokens;
    const tok = tokens?.[i];
    if (!tokens || !tok) return;
    const unit = mode === "full" ? unitsByPara.get(pi)?.find((u) => u.from <= i && i <= u.to) : undefined;
    const entry = unit
      ? (glossary[unit.lemmaId] ?? null)
      : tok.lemmaId
        ? (glossary[tok.lemmaId] ?? null)
        : null;
    const surface = unit
      ? tokens
          .slice(unit.from, unit.to + 1)
          .map((t) => t.t)
          .join("")
      : tok.t;
    anchorRef.current = btn;
    setOpen({ key: `${mode}-${pi}-${i}-${Date.now()}`, entry, surface, anchor: btn });
  };

  const switchMode = (m: Mode) => {
    if (m === mode) return;
    setOpen(null);
    anchorRef.current = null;
    setShown(new Set());
    setMode(m);
  };

  // Words only react after hydration; tests and the page can wait on this flag.
  const textRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    textRef.current?.setAttribute("data-ready", "true");
  }, []);

  const pill =
    "cursor-pointer rounded-[3px] px-4 py-2 font-ui text-[15px] font-extrabold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus";

  return (
    <div>
      {(hasShort || kkIdx.length > 0) && (
        <div className="mb-5 flex flex-wrap items-center gap-3">
          {hasShort && (
            <div className="inline-flex rounded-[4px] border-2 border-ink bg-paper p-1">
              {(
                [
                  ["short", "Қысқа нұсқа"],
                  ["full", "Толық мәтін"],
                ] as const
              ).map(([m, label]) => (
                <button
                  key={m}
                  type="button"
                  aria-pressed={mode === m}
                  onClick={() => switchMode(m)}
                  className={`${pill} ${mode === m ? "bg-ink text-paper" : "text-muted hover:text-ink"}`}
                >
                  {label}
                </button>
              ))}
            </div>
          )}
          {kkIdx.length > 0 && (
            <button
              type="button"
              aria-pressed={allShown}
              onClick={() => setShown(allShown ? new Set() : new Set(kkIdx))}
              className={`${pill} inline-flex items-center gap-2 rounded-[4px] border-2 border-ink active:translate-x-[2px] active:translate-y-[2px] active:shadow-[2px_2px_0_var(--color-ink)] ${
                allShown ? "bg-gold-soft text-ink shadow-[2px_2px_0_var(--color-ink)]" : "bg-paper text-ink shadow-[3px_3px_0_var(--color-ink)] hover:bg-paper-2"
              }`}
            >
              <span
                aria-hidden="true"
                className={`inline-block h-4 w-4 rounded-[3px] border-2 text-center text-[11px] leading-[12px] ${
                  allShown ? "border-ink bg-ink text-paper" : "border-ink bg-card"
                }`}
              >
                {allShown ? "✓" : ""}
              </span>
              Барлығын қазақша көрсету
            </button>
          )}
        </div>
      )}

      <div
        ref={textRef}
        data-tale-text=""
        lang={LANG[people]}
        onClick={onTextClick}
        style={{ "--people": color } as CSSProperties}
        className="flex flex-col gap-5 font-tale text-[20px] leading-[1.8] sm:text-[21px]"
      >
        {paras.map((p, pi) => (
          <Para
            key={`${mode}-${pi}`}
            p={p}
            pi={pi}
            glossary={glossary}
            units={mode === "full" ? (unitsByPara.get(pi) ?? NO_UNITS) : NO_UNITS}
            markers={mode === "full" ? (markersByPara.get(pi) ?? NO_MARKERS) : NO_MARKERS}
            translatable={translatable}
            showKk={shown.has(pi)}
            onToggleKk={toggleKk}
          />
        ))}
      </div>

      {hasCognate && (
        <p className="mt-6 mb-0 flex items-center gap-2 font-ui text-sm font-bold text-muted">
          <span aria-hidden="true" className="inline-block h-[3px] w-5 rounded-[2px]" style={{ backgroundColor: color }} />
          — қазақшаға ұқсас сөз
        </p>
      )}

      {open && (
        <WordPopup
          key={open.key}
          entry={open.entry}
          surface={open.surface}
          people={people}
          onClose={close}
          anchor={open.anchor}
        />
      )}
    </div>
  );
}

type ParaProps = {
  p: Paragraph;
  pi: number;
  glossary: Glossary;
  units: Unit[];
  markers: Marker[];
  translatable: boolean;
  showKk: boolean;
  onToggleKk: (i: number) => void;
};

const Para = memo(function Para({ p, pi, glossary, units, markers, translatable, showKk, onToggleKk }: ParaProps) {
  const word = (i: number) => {
    const t = p.tokens[i];
    if (!t.w) return t.t;
    const cls = t.lemmaId && underlined(glossary[t.lemmaId]) ? "tale-word tale-word-cognate" : "tale-word";
    return (
      <button key={i} type="button" data-i={i} className={cls}>
        {t.t}
      </button>
    );
  };

  const out: ReactNode[] = [];
  // Markers after token i (inside a unit: after the whole unit).
  const after = (from: number, to: number) => {
    for (const mk of markers) if (mk.after >= from && mk.after <= to) out.push(<Fragment key={mk.key}>{mk.node}</Fragment>);
  };
  let u = 0;
  for (let i = 0; i < p.tokens.length; i++) {
    while (u < units.length && units[u].from < i) u++; // skip overlapping / passed units
    const unit = units[u];
    if (unit && unit.from === i && unit.to < p.tokens.length) {
      const inner: ReactNode[] = [];
      for (let j = unit.from; j <= unit.to; j++) inner.push(word(j));
      out.push(
        <span key={`u${i}`} data-unit={unit.id} className="tale-unit">
          {inner}
        </span>,
      );
      if (markers.length) after(unit.from, unit.to);
      i = unit.to;
      u++;
    } else {
      out.push(word(i));
      if (markers.length) after(i, i);
    }
  }

  const kkId = `tale-kk-${pi}`;
  return (
    <div data-p={pi}>
      <p className="m-0">{out}</p>
      {translatable && p.kk && (
        <>
          <button
            type="button"
            aria-expanded={showKk}
            aria-controls={showKk ? kkId : undefined}
            onClick={() => onToggleKk(pi)}
            className="mt-1.5 inline-flex cursor-pointer items-center gap-1.5 rounded-[3px] border-[1.5px] border-ink/50 bg-paper px-3.5 py-1.5 font-ui text-[14px] leading-none font-extrabold text-muted hover:border-ink hover:bg-paper-2 hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
          >
            қазақшасы
            <span aria-hidden="true" className={`text-[11px] transition-transform ${showKk ? "rotate-180" : ""}`}>
              ▾
            </span>
          </button>
          {showKk && (
            <p
              id={kkId}
              lang="kk"
              className="mt-2 mb-0 border-l-[3px] border-gold/50 pl-3.5 text-[20px] leading-[1.7] text-muted italic"
            >
              {p.kk}
            </p>
          )}
        </>
      )}
    </div>
  );
});
