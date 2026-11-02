"use client";
import { useParams } from "next/navigation";
import { Button } from "@/components/ui/button";
import { adminCopy } from "@/lib/admin-content";
export default function AdminFailure({ reset }: { reset: () => void }) {
  const params = useParams();
  const t = adminCopy[params.lang === "tr" ? "tr" : "en"];
  return (
    <main id="admin-main" className="admin-login">
      <div className="admin-card">
        <h1>{t.sessionError}</h1>
        <Button onClick={reset}>
          {params.lang === "tr" ? "Tekrar dene" : "Try again"}
        </Button>
      </div>
    </main>
  );
}
