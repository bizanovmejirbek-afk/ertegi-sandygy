"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { logoutAllAction, resetSecretAction } from "@/app/mugalim/actions";
import { studentLabel } from "@/synyp/codes";
import {
  loadRoster, needsBackup, rosterFromFile, rosterToFile, saveRoster, type Roster,
} from "@/synyp/local-roster";
import { ALERT, NETWORK_ERROR, NO_ROSTER, NO_STORAGE, PRIMARY, SECONDARY } from "./ui";

type Props = {
  classId: string;
  className: string;
  code: string;
  /** Server rows: id and number only (names never reach the server). */
  students: { id: string; number: number }[];
};

const BACKUP = "Тізімнің көшірмесін файлға сақтап қойыңыз: балалардың аты тек осы компьютерде.";
const CONFIRM_LOGOUT = "Сыныптағы барлық оқушы сайттан шығады. Жалғастырамыз ба?";
const LOGGED_OUT = "Сыныптағы барлық оқушы сайттан шығарылды.";
const TOO_BIG = "Файл тым үлкен.";
const BAD_FILE = "Файл қате: бұл сынып тізімі емес.";
const MAX_FILE = 1024 * 1024;
const SAVE_DELAY_MS = 600;

function readText(file: File): Promise<string> {
  if (typeof file.text === "function") return file.text();
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsText(file);
  });
}

/** Class page table: labels from the server, names and plain secrets from this browser's roster only. */
export function StudentTable({ classId, className, code, students }: Props) {
  const [roster, setRosterState] = useState<Roster | null>(null);
  /** loading → ready (stored copy read, maybe null) or failed. Nothing is written unless ready. */
  const [load, setLoad] = useState<"loading" | "ready" | "failed">("loading");
  /** A save after a good load failed (quota, private mode…). */
  const [saveFailed, setSaveFailed] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const rosterRef = useRef<Roster | null>(null);
  const readyRef = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const dirty = useRef(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const setRoster = (r: Roster) => {
    rosterRef.current = r;
    setRosterState(r);
  };

  const current = (): Roster =>
    rosterRef.current ?? {
      classId, className, code, names: {}, secrets: {}, savedAt: new Date().toISOString(),
    };

  /** Saves the roster to IndexedDB; a failure shows the storage message and never throws. */
  const persist = useCallback(async (next: Roster) => {
    if (!readyRef.current) return; // second guard: the controls are disabled too
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    dirty.current = false;
    const shown = { ...next, savedAt: new Date().toISOString() };
    rosterRef.current = shown;
    setRosterState(shown);
    try {
      await saveRoster(next);
    } catch {
      setSaveFailed(true);
    }
  }, []);

  const flush = useCallback(() => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    if (dirty.current && rosterRef.current) void persist(rosterRef.current);
  }, [persist]);

  useEffect(() => {
    let live = true;
    loadRoster(classId)
      .then((r) => {
        if (!live) return;
        if (r) setRoster(r);
        readyRef.current = true;
        setLoad("ready");
      })
      // Never write over a stored copy we could not read: the names exist nowhere else.
      .catch(() => live && setLoad("failed"));
    return () => {
      live = false;
    };
  }, [classId]);

  // Do not lose a name typed just before leaving the page.
  useEffect(() => flush, [flush]);

  const setName = (n: number, value: string) => {
    const cur = current();
    const names = { ...cur.names };
    if (value) names[n] = value;
    else delete names[n];
    setRoster({ ...cur, names });
    dirty.current = true;
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(flush, SAVE_DELAY_MS);
  };

  const reset = async (s: { id: string; number: number }) => {
    // The new secret must be savable before the server forgets the old one.
    if (!readyRef.current) return;
    setBusy(s.id);
    setError(null);
    setNotice(null);
    try {
      const res = await resetSecretAction(s.id);
      if ("error" in res) setError(res.error);
      else {
        const cur = current();
        await persist({ ...cur, secrets: { ...cur.secrets, [res.number]: res.secret } });
      }
    } catch {
      setError(NETWORK_ERROR);
    } finally {
      setBusy(null);
    }
  };

  const exportFile = () => {
    const cur = rosterRef.current;
    if (!cur) return;
    const { filename, json, roster: exported } = rosterToFile(cur);
    const url = URL.createObjectURL(new Blob([json], { type: "application/json" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    void persist(exported);
  };

  const importFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setError(null);
    setNotice(null);
    if (file.size > MAX_FILE) return setError(TOO_BIG);
    let next: Roster;
    try {
      next = rosterFromFile(await readText(file), classId);
    } catch (err) {
      return setError(err instanceof Error ? err.message : BAD_FILE);
    }
    await persist(next);
  };

  const logout = async () => {
    if (!window.confirm(CONFIRM_LOGOUT)) return;
    setBusy("logout");
    setError(null);
    setNotice(null);
    try {
      const res = await logoutAllAction(classId);
      if ("error" in res) setError(res.error);
      else setNotice(LOGGED_OUT);
    } catch {
      setError(NETWORK_ERROR);
    } finally {
      setBusy(null);
    }
  };

  const ready = load === "ready";
  const missing = ready && roster === null;
  const backup = roster !== null && needsBackup(roster, new Date());

  return (
    <div>
      <div className="mt-4 rounded-[4px] border-2 border-ink shadow-[4px_4px_0_var(--color-ink)] bg-card p-6">
        <p className="font-ui text-base font-bold text-muted">Сынып коды</p>
        <p className="mt-1 font-ui text-4xl font-extrabold tracking-wider text-ink sm:text-5xl">{code}</p>
      </div>

      {(load === "failed" || saveFailed) && (
        <p role="alert" className={ALERT}>
          {NO_STORAGE}
        </p>
      )}
      {missing && <p className="mt-4 font-ui text-lg font-bold text-ink">{NO_ROSTER}</p>}
      {backup && (
        <p className="mt-4 rounded-[4px] border-2 border-ink bg-gold-soft px-4 py-3 font-ui text-base font-bold text-ink">
          {BACKUP}
        </p>
      )}

      <div className="mt-5 flex flex-wrap gap-3">
        <Link href={`/mugalim/${classId}/kartochka`} className={PRIMARY}>
          Кіру карточкаларын басып шығару
        </Link>
        <button type="button" onClick={exportFile} disabled={!ready || roster === null} className={SECONDARY}>
          Тізімді файлға сақтау
        </button>
        <button type="button" onClick={() => fileRef.current?.click()} disabled={!ready} className={SECONDARY}>
          Тізімді файлдан жүктеу
        </button>
        <input
          ref={fileRef}
          type="file"
          accept="application/json,.json"
          aria-label="Тізім файлы"
          className="hidden"
          onChange={importFile}
        />
        <button type="button" onClick={logout} disabled={busy === "logout"} className={SECONDARY}>
          Барлық құрылғылардан шығару
        </button>
      </div>

      {error && (
        <p role="alert" className={ALERT}>
          {error}
        </p>
      )}
      {notice && (
        <p role="status" className="mt-4 font-ui text-base font-bold text-ink">
          {notice}
        </p>
      )}

      <div className="mt-6 overflow-x-auto">
        <table className="w-full border-collapse font-ui text-base text-ink">
          <thead>
            <tr className="border-b border-muted/40 text-left text-muted">
              <th scope="col" className="py-2 pr-3">Нөмір</th>
              <th scope="col" className="py-2 pr-3">Аты</th>
              <th scope="col" className="py-2 pr-3">Құпия сөз</th>
              <th scope="col" className="py-2">
                <span className="sr-only">Әрекет</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {students.map((s) => {
              const label = studentLabel(className, s.number);
              const labelId = `st-${s.id}`;
              const secret = roster?.secrets[s.number];
              return (
                <tr key={s.id} className="border-b border-muted/20">
                  <td id={labelId} className="whitespace-nowrap py-2 pr-3 font-bold">
                    {label}
                  </td>
                  <td className="py-2 pr-3">
                    <input
                      aria-label={`${label} — аты`}
                      value={roster?.names[s.number] ?? ""}
                      placeholder="Аты, тегінің бірінші әрпі"
                      onChange={(e) => setName(s.number, e.target.value)}
                      onBlur={flush}
                      disabled={!ready}
                      maxLength={40}
                      autoComplete="off"
                      className="block min-h-11 w-full min-w-48 rounded-[4px] border-2 border-ink bg-card px-3 py-1 text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
                    />
                  </td>
                  <td className="whitespace-nowrap py-2 pr-3 font-bold">{secret ?? "—"}</td>
                  <td className="py-2">
                    <button
                      type="button"
                      onClick={() => reset(s)}
                      disabled={!ready || busy === s.id}
                      aria-describedby={labelId}
                      className={`${SECONDARY} whitespace-nowrap`}
                    >
                      Құпия сөзді жаңарту
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
