import Link from "next/link";
import { dictionaries, type Locale } from "@/lib/i18n";
import type { Profile, SocialLink } from "@/lib/models";
import { SocialLinks } from "./social-links";
export function Footer({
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
    <footer className="site-footer container">
      <div className="footer-main">
        <div>
          <Link className="footer-name" href={`/${locale}#home`}>
            {profile?.fullName ?? "Abdullah Akdeniz"}
            <span>↗</span>
          </Link>
          {profile && <p>{profile.title}</p>}
        </div>
        <div className="footer-links">
          <Link href={`/${locale}#home`}>{t.nav.home}</Link>
          <Link href={`/${locale}/projects`}>{t.nav.projects}</Link>
          <Link href={`/${locale}#contact`}>{t.nav.contact}</Link>
        </div>
        <SocialLinks links={socials} contactOnly />
      </div>
      <div className="footer-bottom">
        <span>
          © {new Date().getFullYear()} {profile?.fullName ?? "Abdullah Akdeniz"}
        </span>
        <span>{t.rights}</span>
      </div>
    </footer>
  );
}
