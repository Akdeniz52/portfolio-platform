export const locales = ["en", "tr"] as const;
export type Locale = (typeof locales)[number];
export function isLocale(value: string): value is Locale {
  return value === "en" || value === "tr";
}

const en = {
  nav: {
    home: "Home",
    about: "About",
    skills: "Skills",
    experience: "Experience",
    projects: "Projects",
    contact: "Contact",
  },
  skip: "Skip to content",
  menu: "Open navigation",
  close: "Close navigation",
  theme: "Switch color theme",
  language: "Türkçe",
  mainNav: "Main navigation",
  hello: "Hi, I'm",
  hero: "Building reliable backend systems and solving complex technical problems.",
  viewProjects: "Explore my work",
  contactMe: "Let's talk",
  cv: "Download CV",
  scroll: "A little more about me",
  system: "A connected perspective",
  systemNote: "From the interface to the data beneath it.",
  interface: "Interface",
  logic: "Application",
  data: "Database",
  illustration: "Conceptual architecture illustration",
  about: "The person behind the code.",
  aboutLabel: "About me",
  education: "A foundation in engineering.",
  educationLabel: "Education",
  skills: "The tools. The thinking.",
  skillsLabel: "Technical toolkit",
  skillsIntro:
    "Technologies and concepts I work with, from backend services to the systems that support them.",
  experience: "Learning through real work.",
  experienceLabel: "Experience",
  experienceIntro:
    "Practical experience across software development, enterprise applications and technical support.",
  present: "Present",
  endUnknown: "End date unconfirmed",
  expand: "View experience",
  projects: "Ideas, put into practice.",
  projectsLabel: "Selected work",
  projectsIntro:
    "A closer look at the applications I've built and the problems behind them.",
  allProjects: "All projects",
  details: "Explore project",
  concept: "Concept illustration",
  live: "Live demo",
  repository: "Source code",
  all: "All work",
  previous: "Previous",
  next: "Next",
  page: "Page",
  of: "of",
  filters: "Project categories",
  back: "Back to projects",
  overview: "Overview",
  goal: "The goal",
  architecture: "Architecture",
  challenges: "Challenges",
  solutions: "Solutions",
  technologies: "Built with",
  gallery: "Project images",
  demoVideo: "Demo video",
  demoVideoNote: "Silent walkthrough with on-screen captions.",
  videoFallback: "Download the video (MP4)",
  openImage: "Open full-size screenshot",
  contact: "Let's connect.",
  contactLabel: "Get in touch",
  contactIntro:
    "Have a project in mind, a role to discuss, or a technical question? I'd like to hear from you.",
  contactNote:
    "Your message is saved securely. Your email is used to reply to your enquiry.",
  elsewhere: "Connect on LinkedIn",
  name: "Full name",
  email: "Email address",
  subject: "Subject",
  message: "Message",
  send: "Send message",
  sending: "Sending…",
  slow: "The service is waking up. This may take a little longer; please keep this page open.",
  success: "Your message has been saved. Thank you for getting in touch.",
  invalid: "Please check the highlighted fields.",
  unavailable:
    "The service is temporarily unavailable. Please try again later.",
  network:
    "We couldn't confirm delivery. Check your connection before trying again; your message may have been saved.",
  timeout:
    "Delivery wasn't confirmed in time. Your message may have been saved. Please avoid sending it again immediately.",
  rate: "Too many attempts. Please wait a minute before trying again.",
  retryAfter: "Please wait {seconds} seconds before trying again.",
  rejected:
    "Your message could not be accepted. Please check the fields and try again.",
  nameError: "Enter a name between 2 and 100 characters.",
  emailError: "Enter a valid email address (up to 254 characters).",
  subjectError: "Enter a subject between 3 and 200 characters.",
  messageError: "Enter a message between 10 and 5,000 characters.",
  controlsError: "Remove unsupported control characters.",
  turnstileLabel: "Security verification",
  turnstileMissing: "Please complete the security verification before sending.",
  turnstileExpired:
    "Security verification expired or was already used. Please verify again.",
  turnstileFailed: "Security verification failed. Please complete it again.",
  turnstileUnavailable:
    "Security verification could not be loaded. Please refresh and try again.",
  turnstileRetry: "Reset verification",
  unavailableTitle: "A brief pause.",
  unavailableBody:
    "The content service is temporarily unavailable. Please try again shortly.",
  retry: "Try again",
  empty: "Nothing published here yet.",
  notFound: "This page isn't here.",
  notFoundBody: "It may have moved, or isn't published. Let's take you back.",
  returnHome: "Back to home",
  loading: "Loading content…",
  rights: "Designed with care. Built with purpose.",
};
export type Dictionary = typeof en;
const tr: Dictionary = {
  nav: {
    home: "Ana sayfa",
    about: "Hakkımda",
    skills: "Yetkinlikler",
    experience: "Deneyim",
    projects: "Projeler",
    contact: "İletişim",
  },
  skip: "İçeriğe geç",
  menu: "Menüyü aç",
  close: "Menüyü kapat",
  theme: "Renk temasını değiştir",
  language: "English",
  mainNav: "Ana menü",
  hello: "Merhaba, ben",
  hero: "Güvenilir backend sistemleri geliştiriyor, karmaşık teknik sorunlara çözüm üretiyorum.",
  viewProjects: "Projelerimi keşfet",
  contactMe: "İletişime geç",
  cv: "Özgeçmişi indir",
  scroll: "Beni biraz daha yakından tanıyın",
  system: "Bir bütüne bakmak",
  systemNote: "Arayüzden, arkasındaki veriye kadar.",
  interface: "Arayüz",
  logic: "Uygulama",
  data: "Veritabanı",
  illustration: "Kavramsal mimari çizimi",
  about: "Kodun arkasındaki insan.",
  aboutLabel: "Hakkımda",
  education: "Mühendislikle başlayan bir yol.",
  educationLabel: "Eğitim",
  skills: "Araçlar ve düşünme biçimi.",
  skillsLabel: "Teknik yetkinlikler",
  skillsIntro:
    "Backend servislerinden onları destekleyen sistemlere, üzerinde çalıştığım teknolojiler ve kavramlar.",
  experience: "Gerçek işlerle öğrenmek.",
  experienceLabel: "Deneyim",
  experienceIntro:
    "Yazılım geliştirme, kurumsal uygulamalar ve teknik destek alanlarında uygulamalı deneyim.",
  present: "Devam ediyor",
  endUnknown: "Bitiş tarihi doğrulanmadı",
  expand: "Deneyimi incele",
  projects: "Fikirden uygulamaya.",
  projectsLabel: "Seçili çalışmalar",
  projectsIntro:
    "Geliştirdiğim uygulamalara ve çözmeye çalıştığım problemlere daha yakından bakın.",
  allProjects: "Tüm projeler",
  details: "Projeyi incele",
  concept: "Kavramsal çizim",
  live: "Canlı demo",
  repository: "Kaynak kod",
  all: "Tüm çalışmalar",
  previous: "Önceki",
  next: "Sonraki",
  page: "Sayfa",
  of: "/",
  filters: "Proje kategorileri",
  back: "Projelere dön",
  overview: "Genel bakış",
  goal: "Amaç",
  architecture: "Mimari",
  challenges: "Karşılaşılan sorunlar",
  solutions: "Çözümler",
  technologies: "Kullanılan teknolojiler",
  gallery: "Proje görselleri",
  demoVideo: "Demo videosu",
  demoVideoNote: "Ekran içi açıklamalı sessiz tanıtım videosu.",
  videoFallback: "Videoyu indir (MP4)",
  openImage: "Ekran görüntüsünü tam boyutta aç",
  contact: "İletişime geçelim.",
  contactLabel: "İletişim",
  contactIntro:
    "Bir proje fikriniz, görüşmek istediğiniz bir pozisyon veya teknik bir sorunuz mu var? Mesajınızı bekliyorum.",
  contactNote:
    "Mesajınız güvenli şekilde kaydedilir. E-posta adresiniz, talebinizi yanıtlamak için kullanılır.",
  elsewhere: "LinkedIn üzerinden bağlantı kurun",
  name: "Ad soyad",
  email: "E-posta adresi",
  subject: "Konu",
  message: "Mesaj",
  send: "Mesaj gönder",
  sending: "Gönderiliyor…",
  slow: "Servis başlatılıyor. Biraz daha sürebilir; lütfen bu sayfayı açık tutun.",
  success: "Mesajınız kaydedildi. İletişime geçtiğiniz için teşekkür ederim.",
  invalid: "Lütfen işaretli alanları kontrol edin.",
  unavailable:
    "Servis geçici olarak kullanılamıyor. Lütfen daha sonra tekrar deneyin.",
  network:
    "Mesajın ulaştığını doğrulayamadık. Yeniden denemeden önce bağlantınızı kontrol edin; mesajınız kaydedilmiş olabilir.",
  timeout:
    "İşlem zamanında doğrulanamadı. Mesajınız kaydedilmiş olabilir. Lütfen hemen tekrar göndermeyin.",
  rate: "Çok fazla deneme yapıldı. Lütfen bir dakika bekleyin.",
  retryAfter: "Yeniden denemeden önce {seconds} saniye bekleyin.",
  rejected: "Mesaj kabul edilemedi. Alanları kontrol edip tekrar deneyin.",
  nameError: "2–100 karakter uzunluğunda bir ad girin.",
  emailError: "Geçerli bir e-posta adresi girin (en fazla 254 karakter).",
  subjectError: "3–200 karakter uzunluğunda bir konu girin.",
  messageError: "10–5.000 karakter uzunluğunda bir mesaj girin.",
  controlsError: "Desteklenmeyen kontrol karakterlerini kaldırın.",
  turnstileLabel: "Güvenlik doğrulaması",
  turnstileMissing: "Göndermeden önce güvenlik doğrulamasını tamamlayın.",
  turnstileExpired:
    "Güvenlik doğrulamasının süresi doldu veya daha önce kullanıldı. Lütfen yeniden doğrulayın.",
  turnstileFailed:
    "Güvenlik doğrulaması başarısız oldu. Lütfen tekrar doğrulayın.",
  turnstileUnavailable:
    "Güvenlik doğrulaması yüklenemedi. Lütfen sayfayı yenileyip tekrar deneyin.",
  turnstileRetry: "Doğrulamayı yenile",
  unavailableTitle: "Kısa bir ara.",
  unavailableBody:
    "İçerik servisi geçici olarak kullanılamıyor. Lütfen biraz sonra tekrar deneyin.",
  retry: "Tekrar dene",
  empty: "Burada henüz yayımlanmış içerik yok.",
  notFound: "Bu sayfa burada değil.",
  notFoundBody:
    "Taşınmış veya henüz yayımlanmamış olabilir. Ana sayfaya dönelim.",
  returnHome: "Ana sayfaya dön",
  loading: "İçerik yükleniyor…",
  rights: "Özenle tasarlandı. Bir amaçla geliştirildi.",
};
export const dictionaries: Record<Locale, Dictionary> = { en, tr };
export function switchLocalePath(path: string, locale: Locale) {
  return path.replace(/^\/(en|tr)(?=\/|$)/, `/${locale}`);
}
export function formatDate(
  value: string,
  locale: Locale,
  precision: "year" | "month" | "day" = "month",
  monthStyle: "short" | "long" = "short",
) {
  return new Intl.DateTimeFormat(locale === "tr" ? "tr-TR" : "en-GB", {
    year: "numeric",
    ...(precision !== "year" ? { month: monthStyle } : {}),
    ...(precision === "day" ? { day: "numeric" as const } : {}),
    timeZone: "UTC",
  }).format(new Date(value));
}

export function formatExperienceRange(
  start: string,
  end: string | null,
  isCurrent: boolean,
  locale: Locale,
) {
  const date = (value: string) =>
    formatDate(value, locale, "month", locale === "tr" ? "long" : "short");
  return `${date(start)} – ${isCurrent ? dictionaries[locale].present : end ? date(end) : dictionaries[locale].endUnknown}`;
}
