"use client";

import { useActionState } from "react";
import { saveAiSettingsAction, type AiSettingsState } from "@/app/admin/actions";
import { ALERT, BOX, INPUT, LABEL, PRIMARY } from "./teacher/ui";

/** Admin: site-wide daily limit and monthly budget of «Ақылды үкі». */
export function AiSettingsForm({ daily, budget }: { daily: number; budget: number }) {
  const [state, action, pending] = useActionState<AiSettingsState, FormData>(saveAiSettingsAction, null);
  return (
    <form action={action} className={BOX}>
      <label htmlFor="ai-daily" className={LABEL}>
        Күнделікті шек (бүкіл сайт)
      </label>
      <input id="ai-daily" name="daily" type="number" min={0} step={1} defaultValue={daily} className={INPUT} />
      <label htmlFor="ai-budget" className={LABEL}>
        Айлық бюджет, $
      </label>
      <input id="ai-budget" name="budget" type="number" min={0} step={0.01} defaultValue={budget} className={INPUT} />
      {state?.ok ? (
        <p role="status" className="mt-3 font-ui text-base font-bold text-ink">{state.message}</p>
      ) : (
        state?.message && <p role="alert" className={ALERT}>{state.message}</p>
      )}
      <div className="mt-5">
        <button type="submit" disabled={pending} className={PRIMARY}>
          Сақтау
        </button>
      </div>
    </form>
  );
}
