import type { Metadata } from "next";
import type { ReactNode } from "react";
import { NO_INDEX } from "@/lib/site";

/** The teacher area is behind a login: every page under /mugalim stays out of search results. */
export const metadata: Metadata = { robots: NO_INDEX };

export default function MugalimLayout({ children }: { children: ReactNode }) {
  return children;
}
