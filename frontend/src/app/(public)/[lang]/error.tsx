"use client";
import { usePathname } from "next/navigation";
import { dictionaries } from "@/lib/i18n";
import { Button } from "@/components/ui/button";
export default function ErrorPage({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const t = dictionaries[usePathname().split("/")[1] === "tr" ? "tr" : "en"];
  return (
    <main id="main-content" className="container error-page">
      <h1>{t.unavailableTitle}</h1>
      <p>{t.unavailableBody}</p>
      <Button onClick={reset}>{t.retry}</Button>
    </main>
  );
}
