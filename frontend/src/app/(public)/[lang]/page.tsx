import { notFound } from "next/navigation";
import { isLocale } from "@/lib/i18n";
import {
  getProfile,
  getSocials,
  getSkills,
  getExperiences,
  getEducation,
  getProjects,
  optional,
} from "@/lib/api";
import {
  Hero,
  About,
  Skills,
  ExperienceTimeline,
  ProjectsPreview,
  EducationSection,
  ContactSection,
} from "@/components/home-sections";
export const revalidate = 300;
// Generate on first visit; builds never require the API or database to be awake.
export function generateStaticParams() {
  return [];
}
export default async function Home({
  params,
}: {
  params: Promise<{ lang: string }>;
}) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const [profile, socials, skills, experiences, education, projects] =
    await Promise.all([
      optional(getProfile(lang)),
      optional(getSocials(lang)),
      optional(getSkills(lang)),
      optional(getExperiences(lang)),
      optional(getEducation(lang)),
      optional(getProjects(lang, 1, "", 2)),
    ]);
  return (
    <main id="main-content">
      <Hero locale={lang} profile={profile} socials={socials ?? []} />
      <About locale={lang} profile={profile} />
      <Skills locale={lang} categories={skills} />
      <ExperienceTimeline locale={lang} experiences={experiences} />
      <ProjectsPreview locale={lang} projects={projects} />
      <EducationSection locale={lang} education={education} />
      <ContactSection locale={lang} socials={socials ?? []} />
    </main>
  );
}
