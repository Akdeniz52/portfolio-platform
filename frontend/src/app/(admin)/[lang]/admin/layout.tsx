import type { Metadata } from "next";
import { notFound } from "next/navigation";
import "@fontsource-variable/manrope";
import "../../../globals.css";
import "../../../admin.css";
import { Providers } from "@/components/providers";
import { isLocale } from "@/lib/i18n";
export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Portfolio studio",
  robots: { index: false, follow: false },
};
export default async function AdminRoot({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ lang: string }>;
}) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  return (
    <html lang={lang} suppressHydrationWarning>
      <body>
        <Providers>
          <a className="skip-link" href="#admin-main">
            {lang === "en" ? "Skip to content" : "İçeriğe geç"}
          </a>
          {children}
        </Providers>
      </body>
    </html>
  );
}
