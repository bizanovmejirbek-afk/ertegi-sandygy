import { getStore } from "@/synyp/get-store";
import { kiruHandler } from "@/synyp/handlers";
import { sessionSecret } from "@/synyp/session";

export const dynamic = "force-dynamic";

export function POST(req: Request) {
  return kiruHandler(getStore(), sessionSecret(), req, Date.now());
}
