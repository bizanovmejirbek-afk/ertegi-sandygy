"use client";

import { createBrowserClient } from "@supabase/ssr";
import { useEffect } from "react";
import { parseAuthFragment } from "@/lib/auth-fragment";
import { safeNext } from "@/lib/safe-next";

const FAILED = "/mugalim/kiru?qate=1";

/**
 * Landing page of Supabase's default invite / password-reset e-mail. Reads the session from the URL
 * fragment, stores it in cookies (so the server sees the teacher), then goes on to `next` (only within
 * /mugalim). The fragment is removed from the address bar first, so the tokens don't stay in history.
 */
export function LinkSession({ url, publishableKey }: { url: string; publishableKey: string }) {
  useEffect(() => {
    const link = parseAuthFragment(window.location.hash);
    const next = safeNext(new URLSearchParams(window.location.search).get("next"));
    window.history.replaceState(null, "", window.location.pathname + window.location.search);
    if (link.kind !== "tokens") {
      window.location.replace(FAILED);
      return;
    }
    const supabase = createBrowserClient(url, publishableKey, { auth: { detectSessionInUrl: false } });
    supabase.auth
      .setSession({ access_token: link.accessToken, refresh_token: link.refreshToken })
      .then(({ error }) => window.location.replace(error ? FAILED : next))
      .catch(() => window.location.replace(FAILED));
  }, [url, publishableKey]);

  return (
    <p role="status" className="mt-6 font-ui text-lg text-muted">
      Сілтеме тексеріліп жатыр…
    </p>
  );
}
