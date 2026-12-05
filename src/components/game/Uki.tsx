"use client";

import { useEffect, useId, useState } from "react";

const SOMETHING_WRONG = "Бір нәрсе дұрыс болмады. Қайталап көр.";
const LIMIT = "Ақылды үкі демалып жатыр, ертең кел.";
const MAX = 400;

const BTN =
  "inline-flex min-h-11 cursor-pointer items-center justify-center rounded-[4px] border-2 border-ink shadow-[4px_4px_0_var(--color-ink)] bg-ink px-5 py-2.5 font-ui text-[16px] font-extrabold text-paper hover:bg-muted disabled:cursor-default disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus active:translate-x-[2px] active:translate-y-[2px] active:shadow-[2px_2px_0_var(--color-ink)]";

/** A simple owl drawing (decorative). */
function OwlIcon() {
  return (
    <svg viewBox="0 0 64 64" width={56} height={56} aria-hidden="true" className="shrink-0">
      <ellipse cx="32" cy="38" rx="20" ry="22" fill="var(--color-focus)" />
      <ellipse cx="32" cy="44" rx="12" ry="14" fill="var(--color-gold-soft)" />
      <path d="M14 20 L20 30 L26 22 Z M50 20 L44 30 L38 22 Z" fill="var(--color-focus)" />
      <circle cx="24" cy="30" r="8" fill="var(--color-card)" />
      <circle cx="40" cy="30" r="8" fill="var(--color-card)" />
      <circle cx="24" cy="30" r="3.5" fill="var(--color-ink)" />
      <circle cx="40" cy="30" r="3.5" fill="var(--color-ink)" />
      <path d="M29 36 L32 41 L35 36 Z" fill="var(--color-gold)" />
    </svg>
  );
}

type Status = { enabled: boolean; left: number };

/**
 * «Ақылды үкі» under a finished tale: the child retells the tale in Kazakh and gets kind feedback.
 * Only {slug, text} is sent; the answer is shown as plain text and nothing is stored.
 */
export function Uki({ slug, readDone }: { slug: string; readDone: boolean }) {
  const [status, setStatus] = useState<Status | null>(null);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [answer, setAnswer] = useState<string | null>(null);
  const [blocked, setBlocked] = useState(false);
  const boxId = useId();
  const hintId = useId();

  useEffect(() => {
    if (!readDone) return;
    let live = true;
    fetch("/api/uki", { cache: "no-store" })
      .then((r) => (r.ok ? (r.json() as Promise<Status>) : null))
      .then((s) => live && setStatus(s))
      .catch(() => live && setStatus(null));
    return () => {
      live = false;
    };
  }, [readDone]);

  if (!readDone || !status?.enabled) return null;
  const noTries = status.left <= 0 || blocked;

  const send = async () => {
    if (busy || blocked) return;
    setBusy(true);
    setAnswer(null);
    try {
      const r = await fetch("/api/uki", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ slug, text }),
      });
      const body = (await r.json().catch(() => ({}))) as { text?: string; left?: number; message?: string };
      if (r.ok && typeof body.text === "string") {
        setAnswer(body.text);
        if (typeof body.left === "number") setStatus({ enabled: true, left: body.left });
        if (body.left === 0) setBlocked(true);
      } else if ([400, 409, 429, 502].includes(r.status) && typeof body.message === "string") {
        setAnswer(body.message);
        if (r.status === 429) setBlocked(true);
      } else {
        setAnswer(SOMETHING_WRONG);
      }
    } catch {
      setAnswer(SOMETHING_WRONG);
    } finally {
      setBusy(false);
    }
  };

  return (
    <section aria-labelledby={`${boxId}-h`} className="mt-8 rounded-[4px] border-2 border-ink shadow-[4px_4px_0_var(--color-ink)] bg-card p-5 font-ui">
      <div className="flex items-start gap-4">
        <OwlIcon />
        <div className="min-w-0 flex-1">
          <h2 id={`${boxId}-h`} className="m-0 font-tale text-[22px] font-bold text-ink">
            Ақылды үкі
          </h2>
          <p className="m-0 mt-1 text-[16px] text-ink">
            Ертегіні өз сөзіңмен қазақша 2–3 сөйлеммен айтып бер. Мен оқып, көмектесемін.
          </p>
        </div>
      </div>

      <label htmlFor={boxId} className="mt-4 block text-[15px] font-bold text-ink">
        Менің мәтінім
      </label>
      <textarea
        id={boxId}
        value={text}
        onChange={(e) => setText(e.target.value)}
        maxLength={MAX}
        rows={4}
        aria-describedby={hintId}
        className="mt-1 w-full rounded-[4px] border-2 border-ink bg-paper p-3 text-[17px] text-ink focus-visible:outline-2 focus-visible:outline-focus"
      />
      <div className="mt-1 flex justify-between gap-3 text-[14px] text-muted">
        <span id={hintId}>Атыңды жазба. Жазғаның сақталмайды.</span>
        <span>{`${text.length}/${MAX}`}</span>
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-4">
        <button type="button" onClick={send} disabled={busy || noTries} className={BTN}>
          Ақылды үкіге жіберу
        </button>
        <span className="text-[15px] text-muted">{`Бүгін тағы ${status.left} рет жібере аласың.`}</span>
      </div>

      <div aria-live="polite" className="mt-4">
        {busy && <p className="m-0 text-[16px] text-muted">Ақылды үкі оқып жатыр…</p>}
        {!busy && !answer && status.left <= 0 && <p className="m-0 text-[16px] font-bold text-ink">{LIMIT}</p>}
        {!busy && answer && (
          <p className="m-0 whitespace-pre-line rounded-[4px] border-2 border-ink/30 bg-paper p-4 text-[17px] leading-relaxed text-ink">{answer}</p>
        )}
      </div>
    </section>
  );
}
