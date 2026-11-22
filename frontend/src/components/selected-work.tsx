import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { dictionaries, type Locale } from "@/lib/i18n";
import type { Page, Project } from "@/lib/models";
import { ContentState } from "./content-state";

/** Uses the request-time published project result, without a second cache. */
export function SelectedWork({
  locale,
  projects,
}: {
  locale: Locale;
  projects: Page<Project> | null;
}) {
  const t = dictionaries[locale];
  return (
    <section
      id="projects"
      className="selected-work container"
      aria-labelledby="selected-title"
    >
      <div className="selected-intro">
        <p className="eyebrow">
          <span className="tiny-line" />
          {t.projectsLabel}
        </p>
        <h2 id="selected-title">
          {locale === "en" ? (
            <>
              Real Projects,
              <br />
              Practical Solutions.
            </>
          ) : (
            <>
              Gerçek Projeler,
              <br />
              Pratik Çözümler.
            </>
          )}
        </h2>
        <p className="selected-description">{t.projectsIntro}</p>
        <Link className="selected-all" href={`/${locale}/projects`}>
          {t.allProjects}
          <ArrowRight size={17} />
        </Link>
      </div>
      {projects?.items.length ? (
        <ol className="selected-rows">
          {projects.items.map((project, index) => (
            <li key={project.id}>
              <Link href={`/${locale}/projects/${project.slug}`}>
                <span className="selected-index" aria-hidden="true">
                  {String(index + 1).padStart(2, "0")}
                </span>
                <div className="selected-copy">
                  <h3>{project.title}</h3>
                  <p>{project.summary}</p>
                </div>
                <ArrowRight
                  className="selected-arrow"
                  size={22}
                  aria-hidden="true"
                />
              </Link>
            </li>
          ))}
        </ol>
      ) : (
        <ContentState locale={locale} empty={projects !== null} />
      )}
    </section>
  );
}
