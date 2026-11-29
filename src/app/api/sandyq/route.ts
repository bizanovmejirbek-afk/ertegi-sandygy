import { getStore } from "@/synyp/get-store";
import { liveDeps } from "@/synyp/game-deps";
import { sandyqAddHandler, sandyqListHandler } from "@/synyp/game-handlers";

export const dynamic = "force-dynamic";

export function GET(req: Request) {
  return sandyqListHandler(getStore(), req, new Date(), liveDeps());
}

export function POST(req: Request) {
  return sandyqAddHandler(getStore(), req, new Date(), liveDeps());
}
