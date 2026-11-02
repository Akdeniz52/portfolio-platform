"use client";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { adminCopy } from "@/lib/admin-content";
import { adminRequest, AdminRequestError } from "@/lib/admin-client";
import type { Locale } from "@/lib/i18n";
export function LoginForm({
  locale,
  notice,
}: {
  locale: Locale;
  notice?: string;
}) {
  const t = adminCopy[locale];
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  return (
    <form
      className="admin-login-form"
      onSubmit={async (event) => {
        event.preventDefault();
        if (pending) return;
        const form = event.currentTarget;
        const data = new FormData(form);
        setPending(true);
        setError("");
        try {
          await adminRequest("session", "POST", {
            email: data.get("email"),
            password: data.get("password"),
          });
          form.reset();
          window.location.replace(`/${locale}/admin`);
        } catch (e) {
          setError(
            e instanceof AdminRequestError &&
              [400, 401, 403, 429].includes(e.status)
              ? t.credentials
              : t.error,
          );
          setPending(false);
        }
      }}
    >
      {notice && <p role="status">{notice}</p>}
      <label htmlFor="admin-email">{t.email}</label>
      <input
        id="admin-email"
        name="email"
        type="email"
        autoComplete="username"
        required
        maxLength={254}
      />
      <label htmlFor="admin-password">{t.password}</label>
      <input
        id="admin-password"
        name="password"
        type="password"
        autoComplete="current-password"
        required
        maxLength={128}
      />
      {error && (
        <p className="admin-error" role="alert">
          {error}
        </p>
      )}
      <Button type="submit" disabled={pending}>
        {pending ? t.loading : t.login}
      </Button>
    </form>
  );
}
