import Link from "next/link";
import {
  ArrowDown,
  ArrowUpRight,
  Braces,
  Code2,
  Database,
  GraduationCap,
  Plus,
  Terminal,
  Workflow,
} from "lucide-react";
import { dictionaries, formatDate, type Locale } from "@/lib/i18n";
import type {
  Education,
  Experience,
  Page,
  Profile,
  Project,
  SkillCategory,
  SocialLink,
} from "@/lib/models";
import { safeUrl } from "@/lib/utils";
import { ArchitectureVisual } from "./architecture-visual";
import { ContentState, SectionHeading } from "./content-state";
import { ContactForm } from "./contact-form";
import { ProjectCard } from "./project-card";
import { Reveal } from "./reveal";
import { SocialLinks } from "./social-links";
import { Button } from "./ui/button";

export function Hero({
  locale,
  profile,
  socials,
}: {
  locale: Locale;
  profile: Profile | null;
  socials: SocialLink[];
}) {
  const t = dictionaries[locale];
  return (
    <section id="home" className="hero container">
      <div className="hero-copy">
        <p className="eyebrow">
          <span className="tiny-line" />
          {profile?.title ?? t.aboutLabel}
        </p>
        {profile ? (
          <>
            <h1>
              <span className="hero-greeting">{t.hello}</span>
              <span className="hero-name">
                {profile.fullName}
                <span className="accent-dot">.</span>
              </span>
            </h1>
            <p className="hero-description">{t.hero}</p>
            <div className="hero-actions">
              <Button asChild>
                <Link href={`/${locale}/projects`}>
                  {t.viewProjects}
                  <ArrowUpRight size={19} />
                </Link>
              </Button>
              <Button asChild variant="outline">
                <Link href={`/${locale}#contact`}>
                  {t.contactMe}
                  <ArrowUpRight size={19} />
                </Link>
              </Button>
              {safeUrl(profile.resumeUrl) && (
                <a
                  className="text-link"
                  href={safeUrl(profile.resumeUrl)}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  {t.cv}
                  <ArrowUpRight size={16} />
                </a>
              )}
            </div>
            <SocialLinks links={socials} />
          </>
        ) : (
          <>
            <h1>{t.unavailableTitle}</h1>
            <ContentState locale={locale} />
          </>
        )}
      </div>
      <ArchitectureVisual t={t} />
      <a className="hero-scroll" href="#about">
        <ArrowDown size={16} />
        {t.scroll}
        <span>01 — 06</span>
      </a>
    </section>
  );
}
export function About({
  locale,
  profile,
}: {
  locale: Locale;
  profile: Profile | null;
}) {
  const t = dictionaries[locale];
  return (
    <section id="about" className="section container about-section">
      <Reveal>
        <SectionHeading number="01" label={t.aboutLabel} title={t.about} />
      </Reveal>
      <Reveal className="about-copy">
        {profile ? (
          <>
            <p className="bio">{profile.bio}</p>
            {profile.location && <p className="location">{profile.location}</p>}
            <a href="#experience" className="text-link">
              {t.nav.experience}
              <ArrowUpRight size={16} />
            </a>
          </>
        ) : (
          <ContentState locale={locale} />
        )}
      </Reveal>
    </section>
  );
}
const skillIcons = [Braces, Code2, Database, Terminal, Workflow];
export function Skills({
  locale,
  categories,
}: {
  locale: Locale;
  categories: SkillCategory[] | null;
}) {
  const t = dictionaries[locale];
  return (
    <section id="skills" className="section section-tinted">
      <div className="container">
        <Reveal>
          <SectionHeading
            number="02"
            label={t.skillsLabel}
            title={t.skills}
            description={t.skillsIntro}
          />
        </Reveal>
        {categories?.length ? (
          <div className="skills-grid">
            {categories.map((category, index) => {
              const Icon = skillIcons[index % skillIcons.length];
              return (
                <Reveal
                  className={`skill-card skill-${index}`}
                  key={category.id}
                >
                  <div className="skill-card-top">
                    <Icon size={24} strokeWidth={1.5} />
                    <span className="micro-label">
                      {String(index + 1).padStart(2, "0")}
                    </span>
                  </div>
                  <h3>{category.name}</h3>
                  <ul className="skill-list">
                    {category.skills.map((skill) => (
                      <li key={skill.id}>{skill.name}</li>
                    ))}
                  </ul>
                </Reveal>
              );
            })}
          </div>
        ) : (
          <ContentState locale={locale} empty={categories !== null} />
        )}
      </div>
    </section>
  );
}
export function ExperienceTimeline({
  locale,
  experiences,
}: {
  locale: Locale;
  experiences: Experience[] | null;
}) {
  const t = dictionaries[locale];
  return (
    <section id="experience" className="section container">
      <Reveal>
        <SectionHeading
          number="03"
          label={t.experienceLabel}
          title={t.experience}
          description={t.experienceIntro}
        />
      </Reveal>
      {experiences?.length ? (
        <div className="timeline">
          {experiences.map((experience, index) => (
            <Reveal key={experience.id}>
              <details className="experience-item" open={index === 0}>
                <summary>
                  <span className="timeline-index">
                    {String(index + 1).padStart(2, "0")}
                  </span>
                  <span className="experience-title">
                    <strong>{experience.company}</strong>
                    <span>{experience.position}</span>
                  </span>
                  <span className="experience-date">
                    {formatDate(experience.startDate, locale)} —{" "}
                    {experience.isCurrent
                      ? t.present
                      : experience.endDate
                        ? formatDate(experience.endDate, locale)
                        : t.endUnknown}
                  </span>
                  <Plus className="expand-icon" size={20} />
                </summary>
                <div className="experience-body">
                  <p>{experience.description}</p>
                  {experience.technologies.length > 0 && (
                    <ul className="tags">
                      {experience.technologies.map((tech) => (
                        <li key={tech}>{tech}</li>
                      ))}
                    </ul>
                  )}
                </div>
              </details>
            </Reveal>
          ))}
        </div>
      ) : (
        <ContentState locale={locale} empty={experiences !== null} />
      )}
    </section>
  );
}
export function ProjectsPreview({
  locale,
  projects,
}: {
  locale: Locale;
  projects: Page<Project> | null;
}) {
  const t = dictionaries[locale];
  return (
    <section id="projects" className="section section-tinted">
      <div className="container">
        <Reveal className="section-heading-row">
          <SectionHeading
            number="04"
            label={t.projectsLabel}
            title={t.projects}
            description={t.projectsIntro}
          />
          <Button variant="outline" asChild>
            <Link href={`/${locale}/projects`}>
              {t.allProjects}
              <ArrowUpRight size={18} />
            </Link>
          </Button>
        </Reveal>
        {projects?.items.length ? (
          <div className="projects-grid">
            {projects.items.map((project, index) => (
              <Reveal key={project.id}>
                <ProjectCard project={project} locale={locale} index={index} />
              </Reveal>
            ))}
          </div>
        ) : (
          <ContentState locale={locale} empty={projects !== null} />
        )}
      </div>
    </section>
  );
}
export function EducationSection({
  locale,
  education,
}: {
  locale: Locale;
  education: Education[] | null;
}) {
  const t = dictionaries[locale];
  return (
    <section className="section container education-section">
      <Reveal>
        <SectionHeading
          number="05"
          label={t.educationLabel}
          title={t.education}
        />
      </Reveal>
      <div>
        {education?.length ? (
          education.map((item) => (
            <Reveal className="education-card" key={item.id}>
              <GraduationCap size={32} strokeWidth={1.3} />
              <div>
                <p className="micro-label">
                  {formatDate(item.startDate, locale, item.datePrecision)}
                  {item.endDate &&
                    ` — ${formatDate(item.endDate, locale, item.datePrecision)}`}
                </p>
                <h3>{item.institution}</h3>
                <p>{item.fieldOfStudy}</p>
                <p className="education-degree">{item.degree}</p>
              </div>
            </Reveal>
          ))
        ) : (
          <ContentState locale={locale} empty={education !== null} />
        )}
      </div>
    </section>
  );
}
export function ContactSection({
  locale,
  socials,
}: {
  locale: Locale;
  socials: SocialLink[];
}) {
  const t = dictionaries[locale];
  return (
    <section id="contact" className="section section-contact">
      <div className="container contact-grid">
        <Reveal className="contact-intro">
          <SectionHeading
            number="06"
            label={t.contactLabel}
            title={t.contact}
            description={t.contactIntro}
          />
          <p className="micro-label contact-elsewhere">{t.elsewhere}</p>
          <SocialLinks links={socials} contactOnly />
        </Reveal>
        <Reveal>
          <ContactForm locale={locale} />
        </Reveal>
      </div>
    </section>
  );
}
