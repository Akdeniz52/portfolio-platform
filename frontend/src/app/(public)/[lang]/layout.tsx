import type { Metadata } from "next";
import { notFound } from "next/navigation";
import "@fontsource-variable/manrope";
import "../../globals.css";
import "../premium-dark.css";
import { Providers } from "@/components/providers";
import { Navigation } from "@/components/navigation";
import { Footer } from "@/components/footer";
import { isLocale, dictionaries } from "@/lib/i18n";
import { getProfile, getSocials, getPublicSettings, optional } from "@/lib/api";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ lang: string }>;
}): Promise<Metadata> {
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
    title: {
      default: title,
      template: "%s · Abdullah Akdeniz",
    },
    description,
    openGraph: {
      title,
      description,
      type: "website",
      locale: lang === "en" ? "en_GB" : "tr_TR",
    },
    twitter: { card: "summary", description },
  };
}
export default async function Layout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ lang: string }>;
}) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const [profile, socials] = await Promise.all([
    optional(getProfile(lang)),
    optional(getSocials(lang)),
  ]);
  return (
    <html lang={lang} suppressHydrationWarning>
      <body className="premium-dark">
        <Providers>
          <a href="#main-content" className="skip-link">
            {dictionaries[lang].skip}
          </a>
          <Navigation locale={lang} />
          {children}
          <Footer locale={lang} profile={profile} socials={socials ?? []} />
        </Providers>
      </body>
    </html>
  );
}
