import { siteOrigin } from "@/lib/site-url";

export const dynamic = "force-dynamic";
const headers = {
  "Cache-Control": "no-store",
  "CDN-Cache-Control": "no-store",
  "Vercel-CDN-Cache-Control": "no-store",
};
const unavailable = (status: number) =>
  new Response("Sitemap temporarily unavailable", { status, headers });
const xml = (value: string) =>
  value.replace(
    /[&<>"']/g,
    (char) =>
      ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&apos;",
      })[char]!,
  );

export async function GET() {
  let origin: string | undefined;
  let base: URL;
  try {
    origin = siteOrigin();
    if (!origin || !process.env.API_INTERNAL_BASE_URL) return unavailable(500);
    base = new URL(process.env.API_INTERNAL_BASE_URL);
    if (
      !["http:", "https:"].includes(base.protocol) ||
      base.username ||
      base.password
    )
      return unavailable(500);
  } catch {
    return unavailable(500);
  }
  try {
    const entries: string[] = [];
    for (const lang of ["en", "tr"]) {
      entries.push(`${origin}/${lang}`, `${origin}/${lang}/projects`);
      const seen = new Set<string>();
      let total: number | undefined;
      for (let page = 1; ; page++) {
        const url = new URL("/api/projects", base);
        url.search = new URLSearchParams({
          lang,
          page: String(page),
          pageSize: "50",
        }).toString();
        const response = await fetch(url, {
          cache: "no-store",
          redirect: "error",
          signal: AbortSignal.timeout(12000),
        });
        if (!response.ok) throw new Error("Unavailable");
        const data = await response.json();
        // Bound generation to the sitemap protocol's 50,000 URL limit, and
        // reject partial, drifting or malformed pagination before emitting XML.
        if (
          !data ||
          !Array.isArray(data.items) ||
          data.page !== page ||
          data.pageSize !== 50 ||
          !Number.isSafeInteger(data.totalCount) ||
          data.totalCount < 0 ||
          data.totalCount > 24998 ||
          (total !== undefined && total !== data.totalCount) ||
          data.items.length !==
            Math.min(50, Math.max(0, data.totalCount - (page - 1) * 50))
        )
          throw new Error("Invalid listing");
        total = data.totalCount;
        for (const project of data.items) {
          if (
            !project ||
            typeof project.slug !== "string" ||
            !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(project.slug) ||
            project.isPublished === false ||
            seen.has(project.slug)
          )
            throw new Error("Invalid project");
          seen.add(project.slug);
          entries.push(`${origin}/${lang}/projects/${project.slug}`);
        }
        if (page * 50 >= data.totalCount) break;
      }
    }
    return new Response(
      '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
        entries.map((url) => `<url><loc>${xml(url)}</loc></url>`).join("\n") +
        "\n</urlset>\n",
      {
        headers: {
          ...headers,
          "Content-Type": "application/xml; charset=utf-8",
        },
      },
    );
  } catch {
    return unavailable(503);
  }
}
