"use client";

import { useEffect, useId, useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import type { GlossaryEntry, People } from "@/content/schema";
import { sozdikqorUrl } from "@/lib/sozdikqor";
import { ChestButton } from "./game/ChestButton";

type Props = {
  entry: GlossaryEntry | null;
  /** The word (or phrase) as it stands in the text. */
  surface: string;
  /** People of the tale: tints the popup's top edge. */
  people: People;
  onClose: () => void;
  /** The clicked word. With it the popup is portalled to <body> and positioned against it. */
  anchor?: HTMLElement | null;
};

/** Fixed order: Kazakh first, then the others as in the brief. */
const ROWS = [
  ["Қазақша", "kk"],
  ["Қырғызша", "kg"],
  ["Татарша", "tt"],
  ["Өзбекше", "uz"],
] as const;

const WIDE = "(min-width: 640px)";
const MARGIN = 8;
const GAP = 6;

function subscribeWide(cb: () => void) {
  if (typeof window.matchMedia !== "function") return () => {};
  const mq = window.matchMedia(WIDE);
  mq.addEventListener("change", cb);
  return () => mq.removeEventListener("change", cb);
}
const isWide = () => typeof window.matchMedia === "function" && window.matchMedia(WIDE).matches;

/**
 * Word popup. ≥ 640px: anchored under the word, flipped above / clamped so it stays in the viewport.
 * < 640px: bottom sheet (fixed, full width, max 70vh, scrollable).
 * Closes on «Жабу», Escape and outside click; the caller returns focus to the word.
 */
export function WordPopup({ entry, surface, people, onClose, anchor }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const titleId = useId();
  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  });
  const wide = useSyncExternalStore(subscribeWide, isWide, () => false);
  const [pos, setPos] = useState<{ top: number; left: number } | null>(null);

  // Escape and outside click. Added after the opening click has finished dispatching.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onCloseRef.current();
        return;
      }
      if (e.key !== "Tab" || !ref.current) return;
      // Keep Tab inside the dialog: wrap from the last control to the first and back.
      const items = Array.from(ref.current.querySelectorAll<HTMLElement>("button:not(:disabled), a[href]"));
      if (items.length === 0) return;
      const first = items[0];
      const last = items[items.length - 1];
      const active = document.activeElement;
      if (!ref.current.contains(active) || active === ref.current) {
        e.preventDefault();
        (e.shiftKey ? last : first).focus();
      } else if (e.shiftKey && active === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && active === last) {
        e.preventDefault();
        first.focus();
      }
    };
    const onClick = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) onCloseRef.current();
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("click", onClick, true);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("click", onClick, true);
    };
  }, []);

  // Move focus into the dialog so Escape / Tab work from the keyboard.
  useEffect(() => {
    ref.current?.focus({ preventScroll: true });
  }, []);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || !anchor) return;
    if (!wide) {
      setPos(null);
      // Bottom sheet: scroll the word above the sheet when the sheet would cover it.
      const r = anchor.getBoundingClientRect();
      const limit = window.innerHeight - el.offsetHeight - 12;
      if (r.bottom > limit) window.scrollBy({ top: r.bottom - limit, behavior: "instant" });
      return;
    }
    const place = () => {
      const r = anchor.getBoundingClientRect();
      const vw = document.documentElement.clientWidth;
      const vh = window.innerHeight;
      const w = el.offsetWidth;
      const h = el.offsetHeight;
      const left = Math.max(MARGIN, Math.min(r.left, vw - w - MARGIN));
      let top = r.bottom + GAP;
      if (top + h > vh - MARGIN) {
        const above = r.top - GAP - h;
        top = above >= MARGIN ? above : Math.max(MARGIN, vh - MARGIN - h);
      }
      setPos({ top: top + window.scrollY, left: left + window.scrollX });
    };
    place();
    window.addEventListener("resize", place);
    return () => window.removeEventListener("resize", place);
  }, [anchor, wide]);

  const verified = entry?.verified === true;
  // An entry may have an empty Kazakh equivalent: fall back to the word itself.
  const kkText = entry?.kk.trim() ?? "";
  const link = sozdikqorUrl(kkText || surface.toLowerCase());
  const color = `var(--color-${people})`;

  const frame = wide
    ? "absolute w-[340px] max-w-[calc(100vw-16px)] max-h-[calc(100vh-16px)] rounded-[4px] pb-4 shadow-[4px_4px_0_var(--color-ink)]"
    : "fixed inset-x-0 bottom-0 max-h-[70vh] rounded-t-[6px] pb-[max(18px,env(safe-area-inset-bottom))]";

  const node = (
    <div
      ref={ref}
      role="dialog"
      aria-labelledby={titleId}
      tabIndex={-1}
      className={`${frame} z-50 overflow-y-auto overscroll-contain border-2 border-ink border-t-[6px] bg-card px-[18px] pt-3.5 font-ui text-[15px] text-ink outline-none`}
      style={{
        borderTopColor: color,
        ...(wide && anchor ? (pos ? { top: pos.top, left: pos.left } : { top: 0, left: 0, visibility: "hidden" }) : {}),
      }}
    >
      <div className="flex items-start justify-between gap-3">
        <h2 id={titleId} className="m-0 min-w-0 pt-1 font-tale text-[26px] leading-tight font-bold break-words">
          {surface}
        </h2>
        <button
          type="button"
          onClick={onClose}
          className="shrink-0 cursor-pointer rounded-[4px] border-2 border-ink bg-paper px-4 py-2 text-[15px] font-extrabold text-ink shadow-[3px_3px_0_var(--color-ink)] hover:bg-paper-2 active:translate-x-[2px] active:translate-y-[2px] active:shadow-[1px_1px_0_var(--color-ink)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
        >
          Жабу
        </button>
      </div>

      {verified && entry ? (
        <>
          <table className="my-3 w-full border-collapse">
            <tbody>
              {ROWS.map(([label, key]) => {
                const kk = key === "kk";
                const value = entry[key];
                return (
                  <tr key={key} className="border-b border-dashed border-paper-2 last:border-b-0">
                    <th
                      scope="row"
                      className={`w-[92px] py-1.5 pr-2 text-left align-baseline text-[13px] ${
                        kk ? "font-extrabold text-ink" : "font-bold text-muted"
                      }`}
                    >
                      {label}
                    </th>
                    <td className={`py-1.5 align-baseline font-tale text-[18px] ${kk ? "font-bold" : ""}`}>
                      {value || <span className="text-muted">—</span>}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          <p className="m-0 rounded-[4px] border-l-[3px] border-gold bg-paper px-3 py-2 font-tale text-[16px] leading-snug italic">
            {entry.meaningKk}
          </p>
          {entry.grammarNote && (
            <p className="mt-2.5 mb-0 leading-snug">
              <b className="font-extrabold">Байқадың ба?</b> {entry.grammarNote}
            </p>
          )}
          {entry.proverbKk && (
            <p className="mt-2.5 mb-0 leading-snug">
              <b className="font-extrabold">Қазақша мақал:</b> {entry.proverbKk}
            </p>
          )}
          <div className="mt-3">
            <SozdikqorLink href={link} />
          </div>
        </>
      ) : (
        <>
          {kkText && (
            <p className="mt-3 mb-0 text-[16px]">
              Қазақша: <b className="font-tale text-[18px] font-bold">{kkText}</b>
            </p>
          )}
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
            <SozdikqorLink href={link} />
            <span className="rounded-[3px] border-[1.5px] border-ink/40 bg-paper px-2 py-0.5 text-[13px] font-bold text-muted">
              тексерілуде
            </span>
          </div>
        </>
      )}
      {/* Logged-in readers only (renders nothing outside the reader's GameProvider); verified words
          only, so unchecked AI text never becomes a «right answer» in the chest game. */}
      {verified && entry && (
        <div className="mt-3 empty:hidden">
          <ChestButton lemmaId={entry.id} />
        </div>
      )}
    </div>
  );

  return anchor ? createPortal(node, document.body) : node;
}

function SozdikqorLink({ href }: { href: string }) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className="inline-block rounded-md py-1 font-extrabold text-ink underline decoration-kz decoration-2 underline-offset-4 hover:decoration-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
    >
      Толығырақ → Сөздікқор
    </a>
  );
}
