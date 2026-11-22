import Link from "next/link";
import {
  ArrowUpRight,
  Braces,
  Code2,
  Database,
  GraduationCap,
  Terminal,
  Workflow,
} from "lucide-react";
import {
  dictionaries,
  formatDate,
  formatExperienceRange,
  type Locale,
} from "@/lib/i18n";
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
import { SelectedWork } from "./selected-work";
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
    <section id="skills" className="section container skills-section">
      <Reveal>
        <SectionHeading
          number="02"
          label={t.skillsLabel}
          title={t.skills}
          description={t.skillsIntro}
        />
      </Reveal>
      {categories?.length ? (
        <ol className="skills-list">
          {categories.map((category, index) => {
            const Icon = skillIcons[index % skillIcons.length];
            return (
              <li key={category.id} className={`skill-row skill-${index}`}>
                <Reveal className="skill-row-inner">
                  <div className="skill-row-head">
                    <span className="skill-icon" aria-hidden="true">
                      <Icon size={20} strokeWidth={1.5} />
                    </span>
                    <div>
                      <span className="micro-label">
                        {String(index + 1).padStart(2, "0")}
                      </span>
                      <h3>{category.name}</h3>
                    </div>
                  </div>
                  <ul className="skill-list">
                    {category.skills.map((skill) => (
                      <li key={skill.id}>{skill.name}</li>
                    ))}
                  </ul>
                </Reveal>
              </li>
            );
          })}
        </ol>
      ) : (
        <ContentState locale={locale} empty={categories !== null} />
      )}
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
    <section id="experience" className="section container experience-section">
      <Reveal>
        <SectionHeading
          number="03"
          label={t.experienceLabel}
          title={t.experience}
          description={t.experienceIntro}
        />
      </Reveal>
      {experiences?.length ? (
        <ol className="experience-list">
          {experiences.map((experience, index) => (
            <li key={experience.id} className="experience-row">
              <Reveal className="experience-row-inner">
                <div className="experience-meta">
                  <span className="experience-index" aria-hidden="true">
                    {String(index + 1).padStart(2, "0")}
                  </span>
                  <p className="experience-date">
                    {formatExperienceRange(
                      experience.startDate,
                      experience.endDate,
                      experience.isCurrent,
                      locale,
                    )}
                  </p>
                </div>
                <div className="experience-content">
                  <h3 className="experience-org">{experience.company}</h3>
                  <p className="experience-role">{experience.position}</p>
                  <p className="experience-desc">{experience.description}</p>
                  {experience.technologies.length > 0 && (
                    <ul className="tags">
                      {experience.technologies.map((tech) => (
                        <li key={tech}>{tech}</li>
                      ))}
                    </ul>
                  )}
                </div>
              </Reveal>
            </li>
          ))}
        </ol>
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
  return <SelectedWork locale={locale} projects={projects} />;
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
          number="04"
          label={t.educationLabel}
          title={t.education}
        />
      </Reveal>
      <div className="education-list">
        {education?.length ? (
          education.map((item) => (
            <Reveal className="education-card" key={item.id}>
              <span className="education-icon" aria-hidden="true">
                <GraduationCap size={24} strokeWidth={1.5} />
              </span>
              <div className="education-copy">
                <p className="education-date">
                  {formatDate(item.startDate, locale, item.datePrecision)}
                  {item.endDate &&
                    ` – ${formatDate(item.endDate, locale, item.datePrecision)}`}
                </p>
                <h3>{item.institution}</h3>
                <p className="education-field">{item.fieldOfStudy}</p>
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
            number="05"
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
