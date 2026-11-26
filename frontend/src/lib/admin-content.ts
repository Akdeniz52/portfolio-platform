import type { Locale } from "./i18n";
export type Field = {
  key: string;
  label: [string, string];
  kind?:
    | "textarea"
    | "number"
    | "date"
    | "checkbox"
    | "url"
    | "tags"
    | "images"
    | "category"
    | "select";
  required?: boolean;
  max?: number;
  options?: string[];
};
export type ContentValue =
  string | number | boolean | null | string[] | ImageInput[];
export interface ImageInput {
  url: string;
  altEn: string;
  altTr: string;
  sortOrder: number;
}
export interface Entry {
  id: string;
  label: string;
  updatedAt: string;
  data: Record<string, ContentValue>;
}
export interface AdminPage {
  items: Entry[];
  page: number;
  pageSize: number;
  totalCount: number;
}
export interface Message {
  id: string;
  name: string;
  email: string;
  subject: string;
  message: string;
  isRead: boolean;
  createdAt: string;
}
const field = (
  key: string,
  en: string,
  tr: string,
  kind?: Field["kind"],
  required = false,
  max?: number,
): Field => ({ key, label: [en, tr], kind, required, max });
const published = [
  field("isPublished", "Published", "Yayında", "checkbox"),
  field(
    "sortOrder",
    "Display order",
    "Gösterim sırası",
    "number",
    true,
    100000,
  ),
];
const names = [
  field("nameEn", "Name · English", "Ad · İngilizce", undefined, true, 100),
  field("nameTr", "Name · Turkish", "Ad · Türkçe", undefined, true, 100),
];
export const sections: Record<
  string,
  { label: [string, string]; fields: Field[] }
> = {
  projects: {
    label: ["Projects", "Projeler"],
    fields: [
      field("title", "Title", "Başlık", undefined, true, 150),
      field("slug", "URL slug", "URL kısa adı", undefined, true, 120),
      field("categoryId", "Category", "Kategori", "category", true),
      field(
        "summaryEn",
        "Summary · English",
        "Özet · İngilizce",
        "textarea",
        true,
        500,
      ),
      field(
        "summaryTr",
        "Summary · Turkish",
        "Özet · Türkçe",
        "textarea",
        true,
        500,
      ),
      field(
        "descriptionEn",
        "Description · English",
        "Açıklama · İngilizce",
        "textarea",
        true,
        20000,
      ),
      field(
        "descriptionTr",
        "Description · Turkish",
        "Açıklama · Türkçe",
        "textarea",
        true,
        20000,
      ),
      field(
        "technologies",
        "Technologies (comma separated)",
        "Teknolojiler (virgülle ayırın)",
        "tags",
      ),
      field("imageUrl", "Cover image URL", "Kapak görseli URL", "url"),
      field("githubUrl", "Repository URL", "Kod deposu URL", "url"),
      field("demoUrl", "Live demo URL", "Canlı demo URL", "url"),
      field(
        "demoVideoUrlEn",
        "Demo video URL (EN)",
        "Demo videosu URL (EN)",
        "url",
      ),
      field(
        "demoVideoUrlTr",
        "Demo video URL (TR)",
        "Demo videosu URL (TR)",
        "url",
      ),
      field("images", "Project images", "Proje görselleri", "images"),
      ...(
        [
          ["goal", "Goal", "Amaç"],
          ["architecture", "Architecture", "Mimari"],
          ["challenges", "Challenges", "Zorluklar"],
          ["solutions", "Solutions", "Çözümler"],
        ] as const
      ).flatMap(([key, en, tr]) => [
        field(
          key + "En",
          en + " · English",
          tr + " · İngilizce",
          "textarea",
          false,
          20000,
        ),
        field(
          key + "Tr",
          en + " · Turkish",
          tr + " · Türkçe",
          "textarea",
          false,
          20000,
        ),
      ]),
      field("isFeatured", "Featured", "Öne çıkan", "checkbox"),
      ...published,
    ],
  },
  experiences: {
    label: ["Experience", "Deneyim"],
    fields: [
      field("company", "Company", "Kurum", undefined, true, 150),
      field(
        "positionEn",
        "Position · English",
        "Pozisyon · İngilizce",
        undefined,
        true,
        150,
      ),
      field(
        "positionTr",
        "Position · Turkish",
        "Pozisyon · Türkçe",
        undefined,
        true,
        150,
      ),
      field(
        "descriptionEn",
        "Description · English",
        "Açıklama · İngilizce",
        "textarea",
        true,
        10000,
      ),
      field(
        "descriptionTr",
        "Description · Turkish",
        "Açıklama · Türkçe",
        "textarea",
        true,
        10000,
      ),
      field("startDate", "Start date", "Başlangıç tarihi", "date", true),
      field(
        "endDate",
        "End date (leave empty if unconfirmed)",
        "Bitiş tarihi (doğrulanmadıysa boş bırakın)",
        "date",
      ),
      field(
        "isCurrent",
        "Currently employed",
        "Görev devam ediyor",
        "checkbox",
      ),
      field(
        "technologies",
        "Technologies (comma separated)",
        "Teknolojiler (virgülle ayırın)",
        "tags",
      ),
      ...published,
    ],
  },
  education: {
    label: ["Education", "Eğitim"],
    fields: [
      field("institution", "Institution", "Kurum", undefined, true, 150),
      ...(
        [
          ["degree", "Degree", "Derece"],
          ["fieldOfStudy", "Field of study", "Bölüm"],
        ] as const
      ).flatMap(([key, en, tr]) => [
        field(
          key + "En",
          en + " · English",
          tr + " · İngilizce",
          undefined,
          true,
          150,
        ),
        field(
          key + "Tr",
          en + " · Turkish",
          tr + " · Türkçe",
          undefined,
          true,
          150,
        ),
      ]),
      field("startDate", "Start date", "Başlangıç tarihi", "date", true),
      field("endDate", "End date", "Bitiş tarihi", "date"),
      {
        ...field(
          "datePrecision",
          "Date precision",
          "Tarih hassasiyeti",
          "select",
          true,
        ),
        options: ["year", "month", "day"],
      },
      field(
        "gpa",
        "GPA (optional, 0–4)",
        "Not ortalaması (isteğe bağlı, 0–4)",
        "number",
        false,
        4,
      ),
      field(
        "gpaVerified",
        "I verified the GPA; clear it if uncertain",
        "Not ortalamasını doğruladım; belirsizse boş bırakın",
        "checkbox",
      ),
      ...published,
    ],
  },
  skills: {
    label: ["Skills", "Yetkinlikler"],
    fields: [
      field("name", "Skill name", "Yetkinlik adı", undefined, true, 100),
      field("categoryId", "Category", "Kategori", "category", true),
      field(
        "icon",
        "Icon name (optional)",
        "Simge adı (isteğe bağlı)",
        undefined,
        false,
        100,
      ),
      ...published,
    ],
  },
  "skill-categories": {
    label: ["Skill categories", "Yetkinlik kategorileri"],
    fields: [...names, ...published],
  },
  "project-categories": {
    label: ["Project categories", "Proje kategorileri"],
    fields: [
      ...names,
      field("slug", "URL slug", "URL kısa adı", undefined, true, 120),
      ...published,
    ],
  },
  profile: {
    label: ["Profile", "Profil"],
    fields: [
      field("fullName", "Full name", "Ad soyad", undefined, true, 150),
      field(
        "titleEn",
        "Professional title · English",
        "Mesleki unvan · İngilizce",
        undefined,
        true,
        150,
      ),
      field(
        "titleTr",
        "Professional title · Turkish",
        "Mesleki unvan · Türkçe",
        undefined,
        true,
        150,
      ),
      field(
        "bioEn",
        "Biography · English",
        "Biyografi · İngilizce",
        "textarea",
        true,
        10000,
      ),
      field(
        "bioTr",
        "Biography · Turkish",
        "Biyografi · Türkçe",
        "textarea",
        true,
        10000,
      ),
      field(
        "location",
        "General location (optional)",
        "Genel konum (isteğe bağlı)",
        undefined,
        false,
        150,
      ),
      field(
        "avatarUrl",
        "Reviewed profile image URL",
        "İncelenmiş profil görseli URL",
        "url",
      ),
      field(
        "resumeUrl",
        "Reviewed CV file URL",
        "İncelenmiş özgeçmiş dosyası URL",
        "url",
      ),
      field(
        "assetsReviewed",
        "I reviewed the actual files: no private phone/email information",
        "Gerçek dosyaları inceledim: özel telefon/e-posta bilgisi içermiyor",
        "checkbox",
      ),
      ...published,
    ],
  },
  "social-links": {
    label: ["Social links", "Profesyonel bağlantılar"],
    fields: [
      {
        ...field("platform", "Platform", "Platform", "select", true),
        options: ["LinkedIn", "GitHub"],
      },
      field(
        "url",
        "Verified profile URL",
        "Doğrulanmış profil URL",
        "url",
        true,
      ),
      ...published,
    ],
  },
  settings: {
    label: ["Settings", "Ayarlar"],
    fields: [
      field(
        "siteTitleEn",
        "Site title · English",
        "Site başlığı · İngilizce",
        undefined,
        false,
        150,
      ),
      field(
        "siteTitleTr",
        "Site title · Turkish",
        "Site başlığı · Türkçe",
        undefined,
        false,
        150,
      ),
      field(
        "siteDescriptionEn",
        "Site description · English",
        "Site açıklaması · İngilizce",
        "textarea",
        false,
        500,
      ),
      field(
        "siteDescriptionTr",
        "Site description · Turkish",
        "Site açıklaması · Türkçe",
        "textarea",
        false,
        500,
      ),
    ],
  },
};
export function label(value: [string, string], locale: Locale) {
  return value[locale === "en" ? 0 : 1];
}
export function emptyContent(resource: string): Record<string, ContentValue> {
  return Object.fromEntries(
    sections[resource].fields.map((f) => [
      f.key,
      f.kind === "checkbox"
        ? false
        : f.kind === "images" || f.kind === "tags"
          ? []
          : f.kind === "number" && f.required
            ? 0
            : (f.options?.[0] ?? ""),
    ]),
  );
}
export const adminCopy = {
  en: {
    title: "Portfolio studio",
    private: "Private workspace",
    overview: "Overview",
    website: "View website",
    logout: "Sign out",
    login: "Sign in",
    email: "Administrator email",
    password: "Password",
    loading: "Please wait…",
    save: "Save changes",
    create: "Create",
    edit: "Edit",
    remove: "Delete",
    cancel: "Cancel",
    confirm: "Delete this record?",
    confirmBody:
      "This action cannot be undone. Related project images and tags are also removed.",
    saved: "Changes saved and public content refreshed.",
    partial:
      "Saved, but public content could not be refreshed. Retry refresh; do not resubmit the change.",
    retry: "Retry public refresh",
    refresh: "Refresh public content",
    error:
      "The service is unavailable or the request failed. Your changes have not been confirmed.",
    conflict:
      "This record changed, or a unique value/related record prevents saving. Reload and check the values.",
    invalid:
      "Check the highlighted fields. Public text cannot include private email or phone details.",
    credentials: "Sign-in failed. Check your credentials or try again later.",
    expired: "Your session expired. Please sign in again.",
    empty: "No records yet.",
    draft: "Draft",
    published: "Published",
    new: "New record",
    back: "Back to list",
    previous: "Previous",
    next: "Next",
    unread: "Unread",
    read: "Read",
    markRead: "Mark read",
    markUnread: "Mark unread",
    messages: "Messages",
    all: "All",
    categories: "Manage categories",
    theme: "Switch color theme",
    menu: "Admin navigation",
    unsaved: "You have unsaved changes. Discard them?",
    addImage: "Add image",
    privacy:
      "Public contact is limited to the form and LinkedIn. Never publish private phone numbers or email addresses. Review actual files before linking them.",
    signOutWarning:
      "Local session cleared. Backend revocation could not be confirmed; the session expires within eight hours.",
    sessionError:
      "Administration is temporarily unavailable. Try again shortly.",
    dashboardNote: "Current database totals",
    loginNote:
      "Authorized administrators only. Public registration is disabled.",
    logoutDone: "You are signed out.",
    updated: "Message updated.",
    deleted: "Record deleted.",
    year: "Year",
    month: "Month",
    day: "Day",
  },
  tr: {
    title: "Portfolyo stüdyosu",
    private: "Özel çalışma alanı",
    overview: "Genel bakış",
    website: "Siteyi görüntüle",
    logout: "Çıkış yap",
    login: "Giriş yap",
    email: "Yönetici e-postası",
    password: "Parola",
    loading: "Lütfen bekleyin…",
    save: "Değişiklikleri kaydet",
    create: "Oluştur",
    edit: "Düzenle",
    remove: "Sil",
    cancel: "Vazgeç",
    confirm: "Bu kayıt silinsin mi?",
    confirmBody:
      "Bu işlem geri alınamaz. Projeye bağlı görseller ve etiketler de silinir.",
    saved: "Değişiklikler kaydedildi ve public içerik yenilendi.",
    partial:
      "Kayıt başarılı ancak public içerik yenilenemedi. Kaydı tekrar göndermeden yenilemeyi deneyin.",
    retry: "Public yenilemeyi tekrar dene",
    refresh: "Public içeriği yenile",
    error:
      "Hizmete ulaşılamadı veya istek başarısız oldu. Değişikliğinizin kaydı doğrulanamadı.",
    conflict:
      "Kayıt değişti veya benzersizlik/ilişki kuralı kaydı engelliyor. Yenileyip değerleri kontrol edin.",
    invalid:
      "İşaretli alanları kontrol edin. Public metinlerde özel e-posta veya telefon bilgisi bulunamaz.",
    credentials:
      "Giriş başarısız. Bilgilerinizi kontrol edin veya daha sonra tekrar deneyin.",
    expired: "Oturumunuz sona erdi. Lütfen tekrar giriş yapın.",
    empty: "Henüz kayıt yok.",
    draft: "Taslak",
    published: "Yayında",
    new: "Yeni kayıt",
    back: "Listeye dön",
    previous: "Önceki",
    next: "Sonraki",
    unread: "Okunmamış",
    read: "Okunmuş",
    markRead: "Okundu işaretle",
    markUnread: "Okunmadı işaretle",
    messages: "Mesajlar",
    all: "Tümü",
    categories: "Kategorileri yönet",
    theme: "Renk temasını değiştir",
    menu: "Yönetim menüsü",
    unsaved: "Kaydedilmemiş değişiklikler var. Vazgeçilsin mi?",
    addImage: "Görsel ekle",
    privacy:
      "Public iletişim yalnızca form ve LinkedIn üzerinden sağlanır. Özel telefon/e-posta bilgilerini yayımlamayın. Bağlantı vermeden önce gerçek dosyaları inceleyin.",
    signOutWarning:
      "Yerel oturum kapatıldı. Sunucu iptali doğrulanamadı; oturum en geç sekiz saat içinde sona erer.",
    sessionError:
      "Yönetim alanına geçici olarak ulaşılamıyor. Biraz sonra tekrar deneyin.",
    dashboardNote: "Güncel veritabanı toplamları",
    loginNote: "Yalnızca yetkili yöneticiler içindir. Public kayıt kapalıdır.",
    logoutDone: "Oturum kapatıldı.",
    updated: "Mesaj güncellendi.",
    deleted: "Kayıt silindi.",
    year: "Yıl",
    month: "Ay",
    day: "Gün",
  },
};
