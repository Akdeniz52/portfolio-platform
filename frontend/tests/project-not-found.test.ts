// @vitest-environment node
import fs from "node:fs";
import path from "node:path";
import { afterEach, expect, it, vi } from "vitest";

const { notFoundMock } = vi.hoisted(() => ({
  notFoundMock: vi.fn(() => {
    throw new Error("NEXT_NOT_FOUND");
  }),
}));

vi.mock("next/server", () => ({ connection: vi.fn(async () => {}) }));
vi.mock("next/cache", () => ({
  unstable_cache: vi.fn((callback: unknown) => callback),
}));
vi.mock("next/navigation", () => ({ notFound: notFoundMock }));

import ProjectPage, {
  generateMetadata,
} from "@/app/(public)/[lang]/projects/[slug]/page";

const publishedProject = {
  overview: {
    id: "00000000-0000-0000-0000-000000000100",
    slug: "recomind",
    title: "RecoMind",
    summary: "Personalized recommendation platform.",
    imageUrl: "/media/projects/recomind/screenshots/06-personalized-movies.webp",
    githubUrl: null,
    demoUrl: null,
    isFeatured: true,
    category: { slug: "recommendation", name: "Recommendation applications" },
    technologies: ["Python", "FastAPI"],
  },
  description: "Full description",
  goal: "Goal",
  architecture: "Architecture",
  challenges: "Challenges",
  solutions: "Solutions",
  images: [],
  demoVideoUrl: null,
};

afterEach(() => {
  notFoundMock.mockClear();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

it("keeps loading.tsx scoped to the projects list route group so [slug] does not stream HTTP 200 before notFound()", () => {
  const appRoot = path.resolve(process.cwd(), "src/app");
  const forbiddenAncestors = [
    path.join(appRoot, "loading.tsx"),
    path.join(appRoot, "(public)", "loading.tsx"),
    path.join(appRoot, "(public)", "[lang]", "loading.tsx"),
    path.join(appRoot, "(public)", "[lang]", "projects", "loading.tsx"),
    path.join(appRoot, "(public)", "[lang]", "projects", "[slug]", "loading.tsx"),
  ];
  for (const file of forbiddenAncestors) {
    expect(fs.existsSync(file), `Unexpected Suspense boundary: ${file}`).toBe(
      false,
    );
  }
  expect(
    fs.existsSync(
      path.join(appRoot, "(public)", "[lang]", "projects", "(list)", "loading.tsx"),
    ),
  ).toBe(true);
  expect(
    fs.existsSync(
      path.join(appRoot, "(public)", "[lang]", "projects", "(list)", "page.tsx"),
    ),
  ).toBe(true);
});

it.each([
  ["en", "personal-portfolio-platform"],
  ["tr", "personal-portfolio-platform"],
  ["en", "does-not-exist-404"],
  ["tr", "does-not-exist-404"],
] as const)(
  "triggers notFound() in both page and metadata for missing/draft %s/%s",
  async (lang, slug) => {
    vi.stubEnv("API_INTERNAL_BASE_URL", "http://internal-api:8080");
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockImplementation(
          async () => new Response(JSON.stringify({ status: 404 }), { status: 404 }),
        ),
    );
    await expect(
      ProjectPage({ params: Promise.resolve({ lang, slug }) }),
    ).rejects.toThrow("NEXT_NOT_FOUND");
    await expect(
      generateMetadata({ params: Promise.resolve({ lang, slug }) }),
    ).rejects.toThrow("NEXT_NOT_FOUND");
    expect(notFoundMock).toHaveBeenCalledTimes(2);
  },
);

it("returns published project page and localized metadata without calling notFound()", async () => {
  vi.stubEnv("API_INTERNAL_BASE_URL", "http://internal-api:8080");
  vi.stubEnv("SITE_URL", "https://portfolio.example.invalid");
  vi.stubGlobal(
    "fetch",
    vi.fn().mockImplementation(async () => Response.json(publishedProject)),
  );
  const metadata = await generateMetadata({
    params: Promise.resolve({ lang: "en", slug: "recomind" }),
  });
  expect(metadata.title).toBe("RecoMind");
  expect(metadata.alternates?.canonical).toBe(
    "https://portfolio.example.invalid/en/projects/recomind",
  );
  const element = await ProjectPage({
    params: Promise.resolve({ lang: "en", slug: "recomind" }),
  });
  expect(element).toBeTruthy();
  expect(notFoundMock).not.toHaveBeenCalled();
});
