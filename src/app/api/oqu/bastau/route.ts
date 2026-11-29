import { getStore } from "@/synyp/get-store";
import { liveDeps } from "@/synyp/game-deps";
import { bastauHandler } from "@/synyp/game-handlers";

export const dynamic = "force-dynamic";

export function POST(req: Request) {
  return bastauHandler(getStore(), req, new Date(), liveDeps());
}
