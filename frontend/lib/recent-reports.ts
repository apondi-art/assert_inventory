/**
 * The reports this person opened last, newest first. Remembered in this browser only (there is no
 * usage data on the server), so it can be empty at any time and nothing may depend on it.
 */
const key = (userId: string) => `reports:recent:${userId}`;
export const MAX_RECENT = 4;

export function recentReports(userId: string): string[] {
  try {
    const v: unknown = JSON.parse(localStorage.getItem(key(userId)) ?? "[]");
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : [];
  } catch {
    return [];
  }
}

export function rememberReport(userId: string, href: string): void {
  try {
    // keeps a few spares: a report the person can no longer open is skipped when shown
    const next = [href, ...recentReports(userId).filter((h) => h !== href)].slice(0, MAX_RECENT * 2);
    localStorage.setItem(key(userId), JSON.stringify(next));
  } catch {
    // private windows and blocked storage: the list simply stays empty
  }
}
