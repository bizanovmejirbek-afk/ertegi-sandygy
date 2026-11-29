// PostgREST caps one response at max-rows (default 1000), silently. Multi-row reads that can grow
// must page with a stable unique order, or totals come out wrong with no error.
export const PAGE_SIZE = 1000;

type PageResult<T> = { data: T[] | null; error: { message: string } | null };

/** Reads every page until a short one. `page` must apply a unique .order() and .range(from, to). */
export async function fetchAll<T>(
  table: string,
  page: (from: number, to: number) => PromiseLike<PageResult<T>>,
): Promise<T[]> {
  const out: T[] = [];
  for (let from = 0; ; from += PAGE_SIZE) {
    const { data, error } = await page(from, from + PAGE_SIZE - 1);
    if (error) throw new Error(`${table}: ${error.message}`);
    const rows = data ?? [];
    out.push(...rows);
    if (rows.length < PAGE_SIZE) return out;
  }
}
