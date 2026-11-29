import { getStore } from "@/synyp/get-store";
import { liveDeps } from "@/synyp/game-deps";
import { reitingHandler } from "@/synyp/game-handlers";

export const dynamic = "force-dynamic";

export function GET(req: Request) {
  return reitingHandler(getStore(), req, new Date(), liveDeps());
}
