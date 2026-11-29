import { getStore } from "@/synyp/get-store";
import { liveDeps } from "@/synyp/game-deps";
import { tapsyrmaHandler } from "@/synyp/game-handlers";

export const dynamic = "force-dynamic";

export function POST(req: Request) {
  return tapsyrmaHandler(getStore(), req, new Date(), liveDeps());
}
