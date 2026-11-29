// Supabase hands back at most 1,000 rows per request, however many match.
// These helpers keep asking for the next page until every row is in, so a
// list never comes up short just because the app got busy.

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Row = any;

// The size of each page. Matches Supabase's own cap, so a full page means
// "there may be more" and a short page means "that was the last one".
export const PAGE_SIZE = 1000;

// `page(from, to)` must build the same query each time with `.range(from, to)`
// on the end, and a stable `.order(...)` so rows can't shift between pages.
// A failed page throws, so a caller never mistakes "couldn't read" for "none".
export async function fetchAllRows(
  page: (from: number, to: number) => PromiseLike<{ data: Row[] | null; error: { message: string } | null }>,
): Promise<Row[]> {
  const all: Row[] = [];
  for (let from = 0; ; from += PAGE_SIZE) {
    const { data, error } = await page(from, from + PAGE_SIZE - 1);
    if (error) throw new Error(error.message);
    const rows = data ?? [];
    all.push(...rows);
    if (rows.length < PAGE_SIZE) return all;
  }
}

// Splits a long list of ids into groups, because every id goes into the
// request's web address and too many would make it too long.
export function chunk<T>(items: T[], size = 100): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size));
  return out;
}
