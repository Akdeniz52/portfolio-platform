import "server-only";
import { cache } from "react";
import { unstable_cache } from "next/cache";
import { connection } from "next/server";
import type { Locale } from "./i18n";
import type {
  Profile,
  Experience,
  Education,
  SkillCategory,
  Project,
  ProjectDetail,
  SocialLink,
  Page,
} from "./models";

export class ApiError extends Error {
  constructor(public status: number) {
    super(`Content service returned ${status}`);
  }
}
export const contentTags = (resource: string, locale: Locale) => [
  "portfolio",
  `portfolio:${locale}`,
  `portfolio:${resource}:${locale}`,
];

// Only safe non-project content may retain a previous success during revalidation.
// Project publication state and 404s are always read from the backend per request.
async function get<T>(
  resource: string,
  locale: Locale,
  query: Record<string, string> = {},
): Promise<T> {
  const base = process.env.API_INTERNAL_BASE_URL;
  if (!base) throw new Error("API_INTERNAL_BASE_URL is required");
  const url = new URL(`/api/${resource}`, base);
  url.search = new URLSearchParams({ lang: locale, ...query }).toString();
  const fetchValue = async (address: string): Promise<T | null> => {
    const response = await fetch(address, {
      cache: "no-store",
      signal: AbortSignal.timeout(12000),
    });
    if (response.status === 404) return null;
    if (!response.ok) throw new ApiError(response.status);
    return response.json() as Promise<T>;
  };
  // A no-store fetch inside unstable_cache still persists its parsed result.
  // Publication authority must be read anew, including metadata and RSC renders.
  if (resource === "projects" || resource.startsWith("projects/")) {
    await connection();
    const value = await fetchValue(url.toString());
    if (value === null) throw new ApiError(404);
    return value;
  }
  const read = unstable_cache(
    fetchValue,
    ["public-content-v2-private-contact-removed", resource, locale],
    {
      revalidate: 300,
      tags: contentTags(resource.split("/")[0], locale),
    },
  );
  const result = await read(url.toString());
  if (result === null) throw new ApiError(404);
  return result;
}
export const getProfile = cache((locale: Locale) =>
  get<Profile>("profile", locale),
);
export const getPublicSettings = cache((locale: Locale) =>
  get<{
    siteTitleEn: string;
    siteTitleTr: string;
    siteDescriptionEn: string;
    siteDescriptionTr: string;
  }>("public-settings", locale),
);
export const getExperiences = cache((locale: Locale) =>
  get<Experience[]>("experiences", locale),
);
export const getEducation = cache((locale: Locale) =>
  get<Education[]>("education", locale),
);
export const getSkills = cache((locale: Locale) =>
  get<SkillCategory[]>("skills", locale),
);
export const getSocials = cache((locale: Locale) =>
  get<SocialLink[]>("social-links", locale),
);
export const getProjects = cache(
  (locale: Locale, page = 1, category = "", pageSize = 6) =>
    get<Page<Project>>("projects", locale, {
      page: String(page),
      pageSize: String(pageSize),
      ...(category ? { category } : {}),
    }),
);
export const getProject = cache((locale: Locale, slug: string) =>
  get<ProjectDetail>(`projects/${encodeURIComponent(slug)}`, locale),
);

export async function optional<T>(work: Promise<T>): Promise<T | null> {
  try {
    return await work;
  } catch {
    return null;
  }
}
