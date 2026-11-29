import type { NextRequest } from "next/server";
import { getStore } from "@/synyp/get-store";
import { menHandler } from "@/synyp/handlers";
import { SESSION_COOKIE, sessionSecret } from "@/synyp/session";

export const dynamic = "force-dynamic";

export function GET(req: NextRequest) {
  return menHandler(getStore(), sessionSecret(), req.cookies.get(SESSION_COOKIE)?.value, Date.now());
}
