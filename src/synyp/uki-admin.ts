import type { AiSettings, Store } from "./store";
import { almatyDay, costUsd } from "./uki";

export type AiUsageSummary = {
  today: number;
  monthCalls: number;
  input: number;
  output: number;
  costUsd: number;
  settings: AiSettings;
};

/** «Ақылды үкі» usage for the admin page: today's calls, this month's calls, tokens and estimated cost. */
export async function aiUsageSummary(store: Store, now: Date): Promise<AiUsageSummary> {
  const day = almatyDay(now);
  const [today, month, settings] = await Promise.all([
    store.aiCallsCount({ day }),
    store.aiMonthTotals(day.slice(0, 8) + "01"),
    store.aiSettings(),
  ]);
  return {
    today,
    monthCalls: month.calls,
    input: month.input,
    output: month.output,
    costUsd: costUsd(month.input, month.output),
    settings,
  };
}
