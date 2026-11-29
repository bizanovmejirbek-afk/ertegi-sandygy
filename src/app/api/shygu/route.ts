import { getStore } from "@/synyp/get-store";
import { shyguHandler } from "@/synyp/handlers";

export const dynamic = "force-dynamic";

export function POST(req: Request) {
  return shyguHandler(getStore(), req);
}
