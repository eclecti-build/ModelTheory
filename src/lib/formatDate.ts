const formatter = new Intl.DateTimeFormat('en-US', {
  month: 'short',
  day: 'numeric',
  year: 'numeric',
});

/** Format an ISO date string (e.g. "2026-02-25") as "Feb 25, 2026". */
export function formatDate(isoDate: string): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  return formatter.format(new Date(Date.UTC(y, m - 1, d)));
}
