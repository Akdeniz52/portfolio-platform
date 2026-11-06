import Link from "next/link";
import Image from "next/image";
import { ArrowUpRight, Layers3 } from "lucide-react";
import type { Project } from "@/lib/models";
import { dictionaries, type Locale } from "@/lib/i18n";
import { safeUrl } from "@/lib/utils";

export function ProjectCover({
  project,
  locale,
}: {
  project: Project;
  locale: Locale;
}) {
  const image = safeUrl(project.imageUrl);
  if (image)
    return (
      <div className="project-cover image-cover">
        <Image
          src={image}
          alt={project.title}
          fill
          sizes="(max-width: 700px) 100vw, 50vw"
          unoptimized
        />
      </div>
    );
  return (
    <div
      className={`project-cover concept-cover ${project.category.slug === "recommendation" ? "cover-orbit" : "cover-editorial"}`}
      role="img"
      aria-label={`${project.title} — ${dictionaries[locale].concept}`}
    >
      <span className="cover-caption">{dictionaries[locale].concept}</span>
      <div className="cover-grid" aria-hidden="true" />
      {project.category.slug === "recommendation" ? (
        <div className="orbit-art" aria-hidden="true">
          <div className="orbit orbit-one" />
          <div className="orbit orbit-two" />
          <div className="orbit orbit-three" />
          <div className="orbit-core">
            <Layers3 size={36} strokeWidth={1.2} />
          </div>
          <i className="orbit-dot dot-one" />
          <i className="orbit-dot dot-two" />
          <i className="orbit-dot dot-three" />
        </div>
      ) : (
        <div className="editorial-art" aria-hidden="true">
          <span className="editorial-line" />
          <span className="editorial-heading">
            Aa<span>_</span>
          </span>
          <div className="editorial-lines">
            <i />
            <i />
            <i />
          </div>
          <span className="editorial-index">01 —</span>
        </div>
      )}
      <span className="cover-title">
        {project.title}
        <ArrowUpRight size={20} />
      </span>
    </div>
  );
}
export function ProjectLinks({
  project,
  locale,
}: {
  project: Project;
  locale: Locale;
}) {
  const t = dictionaries[locale];
  return (
    <div className="project-external">
      {safeUrl(project.githubUrl) && (
        <a
          href={safeUrl(project.githubUrl)}
          target="_blank"
          rel="noopener noreferrer"
        >
          {t.repository}
          <ArrowUpRight size={15} />
        </a>
      )}
      {safeUrl(project.demoUrl) && (
        <a
          href={safeUrl(project.demoUrl)}
          target="_blank"
          rel="noopener noreferrer"
        >
          {t.live}
          <ArrowUpRight size={15} />
        </a>
      )}
    </div>
  );
}
export function ProjectCard({
  project,
  locale,
  index,
  headingLevel = 3,
}: {
  project: Project;
  locale: Locale;
  index: number;
  headingLevel?: 2 | 3;
}) {
  const Heading = headingLevel === 2 ? "h2" : "h3";
  return (
    <article className="project-card">
      <Link className="cover-link" href={`/${locale}/projects/${project.slug}`}>
        <ProjectCover project={project} locale={locale} />
      </Link>
      <div className="project-info">
        <p className="eyebrow">
          <span>{String(index + 1).padStart(2, "0")}</span>
          {project.category.name}
        </p>
        <Heading>
          <Link href={`/${locale}/projects/${project.slug}`}>
            {project.title}
            <ArrowUpRight size={23} />
          </Link>
        </Heading>
        <p>{project.summary}</p>
        <ul className="tags">
          {project.technologies.map((tech) => (
            <li key={tech}>{tech}</li>
          ))}
        </ul>
        <div className="project-card-bottom">
          <Link
            className="text-link"
            href={`/${locale}/projects/${project.slug}`}
          >
            {dictionaries[locale].details}
            <ArrowUpRight size={16} />
          </Link>
          <ProjectLinks project={project} locale={locale} />
        </div>
      </div>
    </article>
  );
}
