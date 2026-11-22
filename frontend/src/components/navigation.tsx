"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { useTheme } from "next-themes";
import * as Dialog from "@radix-ui/react-dialog";
import { ArrowUpRight, Menu, Moon, Sun, X } from "lucide-react";
import { dictionaries, switchLocalePath, type Locale } from "@/lib/i18n";
import { Button } from "./ui/button";

export function Navigation({ locale }: { locale: Locale }) {
  const t = dictionaries[locale];
  const pathname = usePathname();
  const { resolvedTheme, setTheme } = useTheme();
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState("home");
  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        const current = entries.find((entry) => entry.isIntersecting);
        if (current) setActive(current.target.id);
      },
      { rootMargin: "-15% 0px -65% 0px" },
    );
    document
      .querySelectorAll("main section[id]")
      .forEach((section) => observer.observe(section));
    return () => observer.disconnect();
  }, [pathname]);
  const projectPage = pathname.includes("/projects");
  const links = Object.entries(t.nav).map(([id, label]) => {
    const isActive = projectPage ? id === "projects" : active === id;
    return (
      <Link
        key={id}
        href={id === "projects" ? `/${locale}/projects` : `/${locale}#${id}`}
        aria-current={isActive ? "location" : undefined}
        className={isActive ? "nav-link active" : "nav-link"}
        onClick={() => setOpen(false)}
      >
        {label}
      </Link>
    );
  });
  const otherLocale = locale === "en" ? "tr" : "en";
  return (
    <header className="site-header">
      <div className="container header-inner">
        <Link
          href={`/${locale}#home`}
          className="brand"
          aria-label="Abdullah Akdeniz"
        >
          <span className="brand-symbol">
            ak<span className="brand-dot">.</span>
          </span>
          <span className="brand-name">
            <span>/</span> Abdullah Akdeniz
          </span>
        </Link>
        <nav className="desktop-nav" aria-label={t.mainNav}>
          {links}
        </nav>
        <div className="header-tools">
          <Link
            className="locale-switch"
            href={switchLocalePath(pathname, otherLocale)}
            hrefLang={otherLocale}
            aria-label={t.language}
            onClick={(event) => {
              event.preventDefault();
              window.location.assign(
                switchLocalePath(pathname, otherLocale) +
                  window.location.search +
                  window.location.hash,
              );
            }}
          >
            <span className={locale === "en" ? "selected" : ""}>EN</span>
            <span className="locale-separator">/</span>
            <span className={locale === "tr" ? "selected" : ""}>TR</span>
          </Link>
          <Button
            variant="ghost"
            size="icon"
            aria-label={t.theme}
            onClick={() =>
              setTheme(resolvedTheme === "dark" ? "light" : "dark")
            }
          >
            <Sun className="sun-icon" size={18} />
            <Moon className="moon-icon" size={18} />
          </Button>
          <Dialog.Root open={open} onOpenChange={setOpen}>
            <Dialog.Trigger asChild>
              <Button
                variant="ghost"
                size="icon"
                className="mobile-trigger"
                aria-label={t.menu}
              >
                <Menu size={22} />
              </Button>
            </Dialog.Trigger>
            <Dialog.Portal>
              <Dialog.Overlay className="menu-overlay" />
              <Dialog.Content className="mobile-menu">
                <div className="mobile-menu-top">
                  <Dialog.Title>{t.mainNav}</Dialog.Title>
                  <Dialog.Close asChild>
                    <Button variant="ghost" size="icon" aria-label={t.close}>
                      <X />
                    </Button>
                  </Dialog.Close>
                </div>
                <Dialog.Description className="sr-only">
                  {t.nav.home} · {t.nav.projects} · {t.nav.contact}
                </Dialog.Description>
                <nav aria-label={t.mainNav}>{links}</nav>
                <Link
                  href={`/${locale}#contact`}
                  onClick={() => setOpen(false)}
                  className="menu-contact"
                >
                  {t.contactMe}
                  <ArrowUpRight />
                </Link>
              </Dialog.Content>
            </Dialog.Portal>
          </Dialog.Root>
        </div>
      </div>
    </header>
  );
}
