import { notFound } from "next/navigation";
import { adminData } from "@/lib/admin-server";
import {
  sections,
  type Entry,
  type AdminPage,
  type Message,
  type ContentValue,
} from "@/lib/admin-content";
import { isLocale, type Locale } from "@/lib/i18n";
import { ContentManager } from "@/components/admin/content-manager";
import { Inbox } from "@/components/admin/inbox";
async function categories(resource: string, locale: Locale) {
  const results: Entry[] = [];
  let page = 1;
  while (true) {
    const data = await adminData<AdminPage>(
      `${resource}?page=${page}&pageSize=50`,
      locale,
    );
    results.push(...data.items);
    if (results.length >= data.totalCount || !data.items.length) return results;
    page++;
  }
}
export default async function Section({
  params,
  searchParams,
}: {
  params: Promise<{ lang: string; section: string }>;
  searchParams: Promise<{ page?: string; isRead?: string }>;
}) {
  const { lang, section } = await params;
  if (
    !isLocale(lang) ||
    (!Object.hasOwn(sections, section) && section !== "contact-messages")
  )
    notFound();
  const query = await searchParams;
  const page = Math.min(
    10000,
    Math.max(1, Number.parseInt(query.page ?? "1", 10) || 1),
  );
  if (section === "contact-messages") {
    const filter = ["true", "false"].includes(query.isRead ?? "")
      ? query.isRead!
      : "";
    const data = await adminData<{
      items: Message[];
      page: number;
      pageSize: number;
      totalCount: number;
    }>(
      `contact-messages?page=${page}&pageSize=25${filter ? "&isRead=" + filter : ""}`,
      lang,
    );
    return <Inbox locale={lang} page={data} filter={filter} />;
  }
  if (section === "profile") {
    const initial = await adminData<Entry>("profile", lang);
    return (
      <ContentManager
        key={section}
        locale={lang}
        resource={section}
        initial={initial}
      />
    );
  }
  if (section === "settings") {
    const data = await adminData<Record<string, ContentValue>>(
      "settings",
      lang,
    );
    return (
      <ContentManager
        key={section}
        locale={lang}
        resource={section}
        initial={{ id: "", label: "", updatedAt: "", data }}
      />
    );
  }
  const [data, options] = await Promise.all([
    adminData<AdminPage>(`${section}?page=${page}&pageSize=25`, lang),
    section === "projects" || section === "skills"
      ? categories(
          section === "projects" ? "project-categories" : "skill-categories",
          lang,
        )
      : Promise.resolve([]),
  ]);
  return (
    <ContentManager
      key={section}
      locale={lang}
      resource={section}
      page={data}
      categories={options}
    />
  );
}
