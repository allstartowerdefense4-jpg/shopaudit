/** Use the same destination key for link discovery, HTTP sampling and rule evidence. */
export function stripHashAndTracking(rawUrl: string): string {
  const u = new URL(rawUrl);
  u.hash = "";
  for (const key of Array.from(u.searchParams.keys())) {
    if (key.startsWith("utm_") || key === "fbclid" || key === "gclid" || key === "oseid") {
      u.searchParams.delete(key);
    }
  }
  return u.toString();
}
