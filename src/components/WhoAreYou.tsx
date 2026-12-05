"use client";

import { useEffect, useId, useRef } from "react";

type Props = { label: string; onYes: () => void; onNo: () => void };

const BTN =
  "inline-flex min-h-11 min-w-24 cursor-pointer items-center justify-center rounded-[4px] border-2 border-ink shadow-[4px_4px_0_var(--color-ink)] px-5 py-2 font-ui text-base font-bold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus active:translate-x-[2px] active:translate-y-[2px] active:shadow-[2px_2px_0_var(--color-ink)]";

/** Shared computer check, once per browser session: «Сен 5Б-02-сің бе?». Esc means «Иә». */
export function WhoAreYou({ label, onYes, onNo }: Props) {
  const titleId = useId();
  const yesRef = useRef<HTMLButtonElement>(null);
  const noRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    yesRef.current?.focus();
  }, []);

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Escape") {
      e.preventDefault();
      onYes();
    } else if (e.key === "Tab") {
      // Keep focus on the two buttons.
      e.preventDefault();
      (document.activeElement === yesRef.current ? noRef : yesRef).current?.focus();
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-paper/75 px-5 whitespace-normal">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        onKeyDown={onKeyDown}
        className="w-full max-w-sm rounded-[4px] border-2 border-ink shadow-[4px_4px_0_var(--color-ink)] bg-card p-6 text-center"
      >
        <h2 id={titleId} className="font-tale text-2xl font-bold text-ink">
          {`Сен ${label}-сің бе?`}
        </h2>
        <div className="mt-6 flex justify-center gap-3">
          <button ref={yesRef} type="button" onClick={onYes} className={`${BTN} bg-ink text-paper hover:bg-muted`}>
            Иә
          </button>
          <button
            ref={noRef}
            type="button"
            onClick={onNo}
            className={`${BTN} bg-card text-ink hover:bg-paper-2`}
          >
            Жоқ
          </button>
        </div>
      </div>
    </div>
  );
}
