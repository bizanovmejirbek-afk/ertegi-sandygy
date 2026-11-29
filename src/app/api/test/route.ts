import { getStore } from "@/synyp/get-store";
import { liveTestDeps } from "@/synyp/test-deps";
import { testGetHandler, testPostHandler } from "@/synyp/test-handlers";

export const dynamic = "force-dynamic";

export function GET(req: Request) {
  return testGetHandler(getStore(), req, new Date(), liveTestDeps());
}

export function POST(req: Request) {
  return testPostHandler(getStore(), req, new Date(), liveTestDeps());
}
