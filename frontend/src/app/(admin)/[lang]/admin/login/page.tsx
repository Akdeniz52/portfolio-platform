import Link from "next/link";
import { notFound } from "next/navigation";
import { ShieldCheck } from "lucide-react";
import { LoginForm } from "@/components/admin/login-form";
import { adminCopy } from "@/lib/admin-content";
import { isLocale } from "@/lib/i18n";
export default async function Login({
  params,
  searchParams,
}: {
  params: Promise<{ lang: string }>;
  searchParams: Promise<{ expired?: string; logout?: string }>;
}) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const query = await searchParams,
    t = adminCopy[lang];
  return (
    <main id="admin-main" className="admin-login">
      <div className="admin-login-card">
        <div className="admin-login-brand">
          <span>ak.</span>
          <ShieldCheck size={26} />
        </div>
        <p className="eyebrow">{t.private}</p>
        <h1>{t.login}</h1>
        <p className="admin-muted">{t.loginNote}</p>
        <LoginForm
          locale={lang}
          notice={
            query.expired
              ? t.expired
              : query.logout === "uncertain"
                ? t.signOutWarning
                : query.logout
                  ? t.logoutDone
                  : undefined
          }
        />
        <div className="admin-login-footer">
          <Link href={`/${lang}`}>{t.website}</Link>
          <Link href={`/${lang === "en" ? "tr" : "en"}/admin/login`}>
            {lang === "en" ? "Türkçe" : "English"}
          </Link>
        </div>
      </div>
    </main>
  );
}
