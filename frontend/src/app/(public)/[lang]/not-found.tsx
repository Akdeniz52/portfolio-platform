"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { dictionaries } from "@/lib/i18n";
import { Button } from "@/components/ui/button";
export default function NotFound() {
  const locale = usePathname().split("/")[1] === "tr" ? "tr" : "en";
  const t = dictionaries[locale];
  return (
    <main id="main-content" className="container error-page">
      <span className="eyebrow">404</span>
      <h1>{t.notFound}</h1>
      <p>{t.notFoundBody}</p>
      <Button asChild>
        <Link href={`/${locale}`}>{t.returnHome}</Link>
      </Button>
    </main>
  );
}
