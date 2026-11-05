"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState, useEffect } from "react";
import { useTheme } from "next-themes";
import {
  LayoutDashboard,
  Folder,
  BriefcaseBusiness,
  GraduationCap,
  Braces,
  UserRound,
  Link2,
  Inbox,
  Settings,
  ArrowUpRight,
  LogOut,
  SunMoon,
} from "lucide-react";
import { adminCopy, sections, label } from "@/lib/admin-content";
import { adminRequest, AdminRequestError } from "@/lib/admin-client";
import { switchLocalePath, type Locale } from "@/lib/i18n";
import { Button } from "@/components/ui/button";
const navigation = [
  ["", LayoutDashboard],
  ["projects", Folder],
  ["experiences", BriefcaseBusiness],
  ["education", GraduationCap],
  ["skills", Braces],
  ["profile", UserRound],
  ["social-links", Link2],
  ["contact-messages", Inbox],
  ["settings", Settings],
] as const;
export function AdminShell({
  locale,
  children,
}: {
  locale: Locale;
  children: React.ReactNode;
}) {
  const t = adminCopy[locale];
  const pathname = usePathname();
  const { resolvedTheme, setTheme } = useTheme();
  const [pending, setPending] = useState(false);
  useEffect(() => {
    const verify = () => {
      void adminRequest("session").catch((e) => {
        if (e instanceof AdminRequestError && [401, 403].includes(e.status))
          window.location.replace(`/${locale}/admin/login?expired=1`);
      });
    };
    window.addEventListener("pageshow", verify);
    window.addEventListener("focus", verify);
    return () => {
      window.removeEventListener("pageshow", verify);
      window.removeEventListener("focus", verify);
    };
  }, [locale]);
  const links = navigation.map(([key, Icon]) => {
    const href = `/${locale}/admin${key ? "/" + key : ""}`;
    return (
      <Link
        key={key}
        href={href}
        aria-current={pathname === href ? "page" : undefined}
        onClick={(event) =>
          event.currentTarget.closest("details")?.removeAttribute("open")
        }
      >
        <Icon size={18} />
        {key === ""
          ? t.overview
          : key === "contact-messages"
            ? t.messages
            : label(sections[key].label, locale)}
      </Link>
    );
  });
  async function logout() {
    if (pending) return;
    setPending(true);
    try {
      await adminRequest("session", "DELETE");
      window.location.replace(`/${locale}/admin/login?logout=1`);
    } catch (e) {
      if (e instanceof AdminRequestError && e.signedOut)
        window.location.replace(`/${locale}/admin/login?logout=uncertain`);
      else setPending(false);
    }
  }
  return (
    <div className="admin-workspace">
      <aside className="admin-sidebar">
        <Link href={`/${locale}/admin`} className="admin-brand">
          <span>ak.</span>
          {t.title}
        </Link>
        <p className="micro-label">{t.private}</p>
        <nav aria-label={t.menu}>{links}</nav>
        <a
          className="admin-view-site"
          href={`/${locale}`}
          target="_blank"
          rel="noopener noreferrer"
        >
          {t.website}
          <ArrowUpRight size={16} />
        </a>
      </aside>
      <div className="admin-main">
        <header className="admin-topbar">
          <details className="admin-mobile-menu">
            <summary>{t.menu}</summary>
            <nav aria-label={t.menu}>{links}</nav>
          </details>
          <span className="admin-top-label">{t.private}</span>
          <div>
            <Link
              href={switchLocalePath(pathname, locale === "en" ? "tr" : "en")}
            >
              {locale === "en" ? "TR" : "EN"}
            </Link>
            <Button
              variant="ghost"
              size="icon"
              aria-label={t.theme}
              onClick={() =>
                setTheme(resolvedTheme === "dark" ? "light" : "dark")
              }
            >
              <SunMoon size={18} />
            </Button>
            <Button
              variant="outline"
              onClick={() => void logout()}
              disabled={pending}
            >
              <LogOut size={16} />
              {t.logout}
            </Button>
          </div>
        </header>
        <main id="admin-main" className="admin-content">
          {children}
        </main>
      </div>
    </div>
  );
}
