/** URL-safe slugs, unique within their scope (course slugs are unique per version). */

export function slugify(value: string): string {
  return value
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export class SlugRegistry {
  private used = new Set<string>();

  take(base: string, fallback: string): string {
    const root = slugify(base) || fallback;
    let candidate = root;
    let suffix = 2;
    while (this.used.has(candidate)) {
      candidate = `${root}-${suffix}`;
      suffix += 1;
    }
    this.used.add(candidate);
    return candidate;
  }
}
