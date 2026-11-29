import { getStore } from "@/synyp/get-store";
import { liveDeps } from "@/synyp/game-deps";
import { jauapHandler } from "@/synyp/game-handlers";

export const dynamic = "force-dynamic";

export function POST(req: Request) {
  return jauapHandler(getStore(), req, new Date(), liveDeps());
}
