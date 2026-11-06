import type { MetadataRoute } from "next";
import { siteOrigin } from "@/lib/site-url";
import type { Page, Project } from "@/lib/models";
export const dynamic = "force-dynamic";
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const origin = siteOrigin();
  if (!origin) return [];
  const base = process.env.API_INTERNAL_BASE_URL;
  if (!base) throw new Error("API_INTERNAL_BASE_URL is required");
  const entries: MetadataRoute.Sitemap = [];
  for (const lang of ["en", "tr"]) {
    entries.push(
      { url: `${origin}/${lang}` },
      { url: `${origin}/${lang}/projects` },
    );
    let page = 1;
    while (true) {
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
      if (!response.ok)
        throw new Error("Sitemap content is temporarily unavailable");
      const data = (await response.json()) as Page<Project>;
      for (const project of data.items) {
        if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(project.slug))
          throw new Error("Invalid public project slug");
        entries.push({ url: `${origin}/${lang}/projects/${project.slug}` });
      }
      if (page * 50 >= data.totalCount) break;
      if (!data.items.length)
        throw new Error("Incomplete public project listing");
      page++;
    }
  }
  return entries;
}
