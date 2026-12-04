"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { WhoAreYou } from "./WhoAreYou";
import { KEYS, SESSION_EVENT, local, savedName, session } from "./student-storage";

type State =
  | { kind: "loading" }
  | { kind: "off" }
  | { kind: "out" }
  | { kind: "in"; label: string; name: string | null; testDue: boolean };

/** Client idle timer, same 30 minutes as the server cookie. */
const IDLE_MS = 30 * 60_000;
/** While the child is active, refresh the server's sliding window at most this often. */
const PING_MS = 5 * 60_000;

const LINK =
  "inline-flex min-h-11 items-center rounded-[4px] px-2 py-2 sm:px-3 hover:bg-paper-2 hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus";

/**
 * Header badge: who is logged in on this device. Asks /api/men on the client, so the
 * pages around it stay static. «Кіру» when logged out, nothing when the class section is off.
 */
export function StudentBadge() {
  const [state, setState] = useState<State>({ kind: "loading" });
  const [ask, setAsk] = useState(false);
  const lastPing = useRef(0);
  /** Bumped on logout: a /api/men answer that was already on its way is ignored. */
  const gen = useRef(0);

  const check = useCallback(async () => {
    lastPing.current = Date.now();
    const mine = gen.current;
    try {
      const res = await fetch("/api/men", { cache: "no-store" });
      if (mine !== gen.current) return;
      if (res.status === 200) {
        const { label, testDue } = (await res.json()) as { label: string; testDue?: unknown };
        if (mine !== gen.current) return;
        // «Тест» while a pre- or post-test is due (same rule as /api/test).
        const due = testDue === "pre" || testDue === "post";
        setState({ kind: "in", label, name: savedName.get(label), testDue: due });
        setAsk(session.get(KEYS.checked) !== "1");
      } else if (res.status === 401) {
        // The session ran out (tab closed, idle on the server): the name must not wait for the next child.
        savedName.clear();
        setState({ kind: "out" });
        setAsk(false);
      } else {
        setState({ kind: "off" });
      }
    } catch {
      if (mine === gen.current) setState({ kind: "off" });
    }
  }, []);

  const logout = useCallback(async () => {
    gen.current += 1;
    savedName.clear();
    setAsk(false);
    setState({ kind: "out" });
    try {
      await fetch("/api/shygu", { method: "POST" });
    } catch {
      // The cookie still runs out after 30 minutes.
    }
  }, []);

  useEffect(() => {
    // Runs after mount: the session lives in an httpOnly cookie only the server can read.
    void check();
    const onSession = () => void check();
    window.addEventListener(SESSION_EVENT, onSession);
    return () => window.removeEventListener(SESSION_EVENT, onSession);
  }, [check]);

  // Idle logout: 30 minutes without pointer, key or scroll events.
  const loggedIn = state.kind === "in";
  useEffect(() => {
    if (!loggedIn) return;
    let timer = window.setTimeout(() => void logout(), IDLE_MS);
    const onActivity = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => void logout(), IDLE_MS);
      if (Date.now() - lastPing.current > PING_MS) void check();
    };
    const events = ["pointerdown", "keydown", "scroll"] as const;
    for (const e of events) window.addEventListener(e, onActivity, { passive: true, capture: true });
    return () => {
      window.clearTimeout(timer);
      for (const e of events) window.removeEventListener(e, onActivity, { capture: true });
    };
  }, [loggedIn, logout, check]);

  if (state.kind === "loading" || state.kind === "off") return null;

  if (state.kind === "out") {
    return (
      <Link href="/kiru" className={LINK}>
        Кіру
      </Link>
    );
  }

  // While «Сен …-сің бе?» is open the saved name may belong to the previous child: label only.
  const who = state.name && !ask ? `${state.name} (${state.label})` : state.label;
  return (
    <>
      {state.testDue && (
        <Link href="/test" className={`${LINK} font-extrabold text-ink underline decoration-kz decoration-2 underline-offset-[6px]`}>
          Тест
        </Link>
      )}
      <Link href="/sandyq" className={LINK}>
        Сандық
      </Link>
      <Link href="/synyp" className={LINK}>
        Сыныбым
      </Link>
      <span data-testid="student-badge" className="inline-flex min-h-11 items-center text-ink">
        {`${who} · `}
        <button type="button" onClick={() => void logout()} className={`${LINK} text-muted`}>
          Шығу
        </button>
      </span>
      {ask && (
        <WhoAreYou
          label={state.label}
          onYes={() => {
            session.set(KEYS.checked, "1");
            setAsk(false);
          }}
          onNo={async () => {
            local.remove(KEYS.number);
            await logout();
            // Full load: the next child starts on a clean page.
            window.location.assign("/kiru");
          }}
        />
      )}
    </>
  );
}
