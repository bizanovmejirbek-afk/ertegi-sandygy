import { getStore } from "@/synyp/get-store";
import { ukiAskHandler, ukiStatusHandler } from "@/synyp/uki-handlers";
import { ukiDeps } from "@/synyp/uki-deps";

export const dynamic = "force-dynamic";

export function GET(req: Request) {
  return ukiStatusHandler(getStore(), req, new Date(), ukiDeps());
}

export function POST(req: Request) {
  return ukiAskHandler(getStore(), req, new Date(), ukiDeps());
}
