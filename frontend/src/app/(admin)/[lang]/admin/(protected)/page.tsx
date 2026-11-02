import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowUpRight } from "lucide-react";
import { adminData } from "@/lib/admin-server";
import { adminCopy, label, sections } from "@/lib/admin-content";
import { isLocale } from "@/lib/i18n";
const stats = [
  ["totalProjects", "Total projects", "Toplam proje"],
  ["publishedProjects", "Published projects", "Yayımlanmış proje"],
  ["draftProjects", "Draft projects", "Taslak proje"],
  ["totalSkills", "Skills", "Yetkinlik"],
  ["totalExperiences", "Experience entries", "Deneyim kaydı"],
  ["totalMessages", "Contact messages", "İletişim mesajı"],
  ["unreadMessages", "Unread messages", "Okunmamış mesaj"],
] as const;
export default async function Dashboard({
  params,
}: {
  params: Promise<{ lang: string }>;
}) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const data = await adminData<Record<string, number>>("dashboard", lang),
    t = adminCopy[lang];
  return (
    <>
      <div className="admin-heading">
        <div>
          <p className="eyebrow">{t.title}</p>
          <h1>{t.overview}</h1>
          <p className="admin-muted">{t.dashboardNote}</p>
        </div>
      </div>
      <div className="admin-stats">
        {stats.map(([key, en, tr]) => (
          <article className="admin-card admin-stat" key={key}>
            <span>{lang === "en" ? en : tr}</span>
            <strong>{data[key]}</strong>
            <span className="admin-stat-line" />
          </article>
        ))}
      </div>
      <div className="admin-quick-links">
        {["projects", "profile", "contact-messages"].map((key) => (
          <Link className="admin-card" href={`/${lang}/admin/${key}`} key={key}>
            {key === "contact-messages"
              ? t.messages
              : label(sections[key].label, lang)}
            <ArrowUpRight size={22} />
          </Link>
        ))}
      </div>
      <p className="admin-hint">{t.privacy}</p>
    </>
  );
}
