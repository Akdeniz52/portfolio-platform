import { connection } from "next/server";
import type { Metadata } from "next";
import { publicMetadata } from "@/lib/seo";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { isLocale, dictionaries } from "@/lib/i18n";
import { getProjects, optional } from "@/lib/api";
import { projectQuery, projectsHref } from "@/lib/project-query";
import { ProjectCard } from "@/components/project-card";
import { ContentState } from "@/components/content-state";
import { Button } from "@/components/ui/button";

type Props = {
  params: Promise<{ lang: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};
export async function generateMetadata({
  params,
  searchParams,
}: Props): Promise<Metadata> {
  await connection();
  const { lang } = await params;
  if (!isLocale(lang)) return {};
  const { page, category } = projectQuery(await searchParams);
  const suffix = projectsHref(lang, page, category).slice(3);
  const title =
    dictionaries[lang].nav.projects +
    (page > 1 ? ` — ${page}` : "") +
    (category ? ` — ${category}` : "");
  return publicMetadata(lang, suffix, title, dictionaries[lang].projectsIntro);
}
export default async function ProjectsPage({ params, searchParams }: Props) {
  await connection();
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const t = dictionaries[lang];
  const { page, category } = projectQuery(await searchParams);
  // Categories are derived only from published results. No invented taxonomy or new endpoint.
  const [result, baseline] = await Promise.all([
    optional(getProjects(lang, page, category)),
    optional(getProjects(lang, 1, "", 50)),
  ]);
  const categories = [
    ...new Map(
      (baseline?.items ?? []).map((project) => [
        project.category.slug,
        project.category,
      ]),
    ).values(),
  ];
  const totalPages = result
    ? Math.max(1, Math.ceil(result.totalCount / result.pageSize))
    : 1;
  return (
    <main id="main-content" className="container project-list-page">
      <header className="page-intro">
        <p className="eyebrow">
          <span>↗</span>
          {t.projectsLabel}
        </p>
        <h1>{t.projects}</h1>
        <p>{t.projectsIntro}</p>
      </header>
      {categories.length > 1 && (
        <nav className="project-filters" aria-label={t.filters}>
          <Link
            className="filter-chip"
            aria-current={!category}
            href={projectsHref(lang, 1)}
          >
            {t.all}
          </Link>
          {categories.map((item) => (
            <Link
              key={item.slug}
              className="filter-chip"
              aria-current={category === item.slug}
              href={projectsHref(lang, 1, item.slug)}
            >
              {item.name}
            </Link>
          ))}
        </nav>
      )}
      {result?.items.length ? (
        <div className="projects-grid">
          {result.items.map((project, index) => (
            <ProjectCard
              headingLevel={2}
              key={project.id}
              project={project}
              locale={lang}
              index={(page - 1) * result.pageSize + index}
            />
          ))}
        </div>
      ) : (
        <ContentState locale={lang} empty={result !== null} />
      )}
      {result && (totalPages > 1 || page > 1) && (
        <nav
          className="pagination"
          aria-label={`${t.nav.projects} — ${t.page}`}
        >
          {page > 1 && (
            <Button asChild variant="outline" size="small">
              <Link
                href={projectsHref(
                  lang,
                  Math.min(page - 1, totalPages),
                  category,
                )}
              >
                <ArrowLeft size={15} />
                {t.previous}
              </Link>
            </Button>
          )}
          {page <= totalPages && (
            <span>
              {t.page} {page} {t.of} {totalPages}
            </span>
          )}
          {page < totalPages && (
            <Button asChild variant="outline" size="small">
              <Link href={projectsHref(lang, page + 1, category)}>
                {t.next}
                <ArrowRight size={15} />
              </Link>
            </Button>
          )}
        </nav>
      )}
    </main>
  );
}
