import { notFound } from "next/navigation";
import { isLocale, dictionaries } from "@/lib/i18n";
import { publicMetadata, personSchema } from "@/lib/seo";
import { StructuredData } from "@/components/structured-data";
import { getPublicSettings } from "@/lib/api";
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
export async function generateMetadata({
  params,
}: {
  params: Promise<{ lang: string }>;
}) {
  const { lang } = await params;
  if (!isLocale(lang)) return {};
  const settings = await optional(getPublicSettings(lang));
  const title =
    (lang === "en" ? settings?.siteTitleEn : settings?.siteTitleTr) ||
    "Abdullah Akdeniz — Portfolio";
  const description =
    (lang === "en"
      ? settings?.siteDescriptionEn
      : settings?.siteDescriptionTr) || dictionaries[lang].hero;
  return {
    ...publicMetadata(lang, "", title, description),
    title: { absolute: title },
  };
}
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
      {profile && (
        <StructuredData
          data={personSchema(profile.fullName, profile.title, lang)}
        />
      )}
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
