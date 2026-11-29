import type { NextRequest } from "next/server";
import { getStore } from "@/synyp/get-store";
import { synypHandler } from "@/synyp/handlers";

export const dynamic = "force-dynamic";

export function GET(req: NextRequest) {
  return synypHandler(getStore(), req.nextUrl.searchParams.get("code"), req, Date.now());
}
