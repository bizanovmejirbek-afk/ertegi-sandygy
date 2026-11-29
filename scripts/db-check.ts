// Live smoke check: the secret key can read `classes`, the public key cannot.
// Reads env directly (src/lib/env.ts imports server-only, which throws outside Next).
import { createClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const publishable = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
const secret = process.env.SUPABASE_SECRET_KEY;

if (!url || !publishable || !secret) {
  console.error(
    "Сынып бөлімі бапталмаған: NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, SUPABASE_SECRET_KEY керек.\n" +
      "Not configured: NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY and SUPABASE_SECRET_KEY are required.",
  );
  process.exit(1);
}

const opts = { auth: { persistSession: false } };

const admin = await createClient(url, secret, opts)
  .from("classes")
  .select("*", { count: "exact", head: true });
if (admin.error) {
  console.error(
    `ҚАТЕ: secret кілт classes кестесін оқи алмады: ${admin.error.message}\n` +
      `FAIL: secret key could not read classes: ${admin.error.message}`,
  );
  process.exit(1);
}

const pub = await createClient(url, publishable, opts).from("classes").select("id").limit(1);
if (!pub.error && (pub.data?.length ?? 0) > 0) {
  console.error(
    "ҚАТЕ: жария кілт classes кестесін оқып тұр. RLS пен grants тексеріңіз.\n" +
      "FAIL: the public key can read classes. Check RLS and grants.",
  );
  process.exit(1);
}

console.log(
  `OK: secret key reads (${admin.count ?? 0} classes), public key blocked\n` +
    "OK: secret кілт оқиды, жария кілт бұғатталған",
);
