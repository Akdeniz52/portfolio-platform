import type { Metadata } from "next";
import { publicMetadata, projectSchema } from "@/lib/seo";
import { StructuredData } from "@/components/structured-data";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { getProject, ApiError } from "@/lib/api";
import { isLocale, dictionaries } from "@/lib/i18n";
import { safeUrl } from "@/lib/utils";
import { ProjectCover, ProjectLinks } from "@/components/project-card";
import { ContentState } from "@/components/content-state";
export const revalidate = 300;
export function generateStaticParams() {
  return [];
}
type Props = { params: Promise<{ lang: string; slug: string }> };
async function load(params: Props["params"]) {
  const { lang, slug } = await params;
  if (
    !isLocale(lang) ||
    !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) ||
    slug.length > 160
  )
    notFound();
  try {
    return { lang, project: await getProject(lang, slug) };
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) notFound();
    return { lang, project: null };
  }
}
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { lang, project } = await load(params);
  const other = project
    ? await getProject(
        lang === "en" ? "tr" : "en",
        project.overview.slug,
      ).catch(() => null)
    : null;
  return project
    ? publicMetadata(
        lang,
        `/projects/${project.overview.slug}`,
        project.overview.title,
        project.overview.summary,
        !!other,
      )
    : { title: dictionaries[lang].unavailableTitle, robots: { index: false } };
}
export default async function ProjectPage({ params }: Props) {
  const { lang, project } = await load(params);
  const t = dictionaries[lang];
  if (!project)
    return (
      <main id="main-content" className="container error-page">
        <h1>{t.unavailableTitle}</h1>
        <ContentState locale={lang} />
      </main>
    );
  const overview = project.overview;
  return (
    <main id="main-content" className="container">
      <StructuredData
        data={projectSchema(
          overview.title,
          overview.summary,
          overview.slug,
          lang,
        )}
      />
      <header className="page-intro detail-intro">
        <Link className="text-link" href={`/${lang}/projects`}>
          <ArrowLeft size={16} />
          {t.back}
        </Link>
        <p className="eyebrow">
          <span>↗</span>
          {overview.category.name}
        </p>
        <h1>{overview.title}</h1>
        <p>{overview.summary}</p>
        <ProjectLinks project={overview} locale={lang} />
      </header>
      <div className="detail-cover">
        <ProjectCover project={overview} locale={lang} />
      </div>
      <div className="detail-content">
        <div className="detail-copy">
          <section>
            <h2>{t.overview}</h2>
            <p>{project.description}</p>
          </section>
          {(["goal", "architecture", "challenges", "solutions"] as const).map(
            (key) =>
              project[key] && (
                <section key={key}>
                  <h2>{t[key]}</h2>
                  <p>{project[key]}</p>
                </section>
              ),
          )}
          {project.images.some((image) => safeUrl(image.url)) && (
            <section>
              <h2>{t.gallery}</h2>
              {project.images.map(
                (image) =>
                  safeUrl(image.url) && (
                    <figure className="gallery-image" key={image.url}>
                      <Image
                        src={safeUrl(image.url)!}
                        alt={image.alt}
                        fill
                        sizes="(max-width:760px) 100vw, 800px"
                        unoptimized
                      />
                    </figure>
                  ),
              )}
            </section>
          )}
        </div>
        <aside className="detail-tech">
          <h2>{t.technologies}</h2>
          <ul className="tags">
            {overview.technologies.map((tech) => (
              <li key={tech}>{tech}</li>
            ))}
          </ul>
        </aside>
      </div>
    </main>
  );
}
