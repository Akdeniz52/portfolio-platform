"use client";
import { usePathname } from "next/navigation";
import { dictionaries } from "@/lib/i18n";
export default function Loading() {
  const t = dictionaries[usePathname().split("/")[1] === "tr" ? "tr" : "en"];
  return (
    <main
      id="main-content"
      className="container loading-shell"
      aria-busy="true"
    >
      <p role="status" className="sr-only">
        {t.loading}
      </p>
      <div aria-hidden="true">
        <div className="skeleton title" />
        <div className="skeleton" />
        <div className="skeleton large" />
      </div>
    </main>
  );
}
