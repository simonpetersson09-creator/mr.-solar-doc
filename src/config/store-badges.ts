/**
 * Official App Store / Google Play badges per app language, shown on the
 * wide-screen web view. A language without an official badge uses English.
 */
const files = import.meta.glob<{ url: string }>("../assets/store-badges/*.asset.json", {
  eager: true,
  import: "default",
});

const byName = new Map<string, string>();
for (const [path, asset] of Object.entries(files)) {
  const name = path.split("/").pop()?.replace(/\.(svg|png)\.asset\.json$/, "");
  if (name) byName.set(name, asset.url);
}

export function storeBadgeUrl(store: "app-store" | "google-play", language: string | undefined): string {
  const base = (language ?? "en").toLowerCase().split("-")[0];
  return byName.get(`${store}-${base}`) ?? byName.get(`${store}-en`) ?? "";
}
