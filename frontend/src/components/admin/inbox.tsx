"use client";
import Link from "next/link";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { ConfirmDelete } from "./confirm-delete";
import { adminCopy, type Message } from "@/lib/admin-content";
import { adminRequest, AdminRequestError } from "@/lib/admin-client";
import type { Locale } from "@/lib/i18n";
export function Inbox({
  locale,
  page,
  filter,
}: {
  locale: Locale;
  page: {
    items: Message[];
    page: number;
    pageSize: number;
    totalCount: number;
  };
  filter: string;
}) {
  const t = adminCopy[locale],
    router = useRouter();
  const [selected, setSelected] = useState<Message | null>(null),
    [pending, setPending] = useState(false),
    [error, setError] = useState(""),
    [notice, setNotice] = useState("");
  async function mutate(item: Message, remove = false) {
    setPending(true);
    setError("");
    try {
      await adminRequest(
        `contact-messages/${item.id}`,
        remove ? "DELETE" : "PATCH",
        remove ? {} : { isRead: !item.isRead },
      );
      setSelected(remove ? null : { ...item, isRead: !item.isRead });
      setNotice(remove ? t.deleted : t.updated);
      router.refresh();
    } catch (e) {
      if (e instanceof AdminRequestError && [401, 403].includes(e.status))
        window.location.replace(`/${locale}/admin/login?expired=1`);
      else setError(t.error);
    } finally {
      setPending(false);
    }
  }
  return (
    <>
      <div className="admin-heading">
        <div>
          <p className="eyebrow">{t.private}</p>
          <h1>{t.messages}</h1>
        </div>
        <div className="admin-actions">
          {[
            ["", t.all],
            ["false", t.unread],
            ["true", t.read],
          ].map(([value, title]) => (
            <Link
              key={value}
              aria-current={filter === value ? "page" : undefined}
              href={`?isRead=${value}`}
            >
              {title}
            </Link>
          ))}
        </div>
      </div>
      {error && (
        <p role="alert" className="admin-error">
          {error}
        </p>
      )}
      {notice && (
        <p role="status" className="admin-notice">
          {notice}
        </p>
      )}
      <div className="admin-inbox">
        <div className="admin-message-list">
          {page.items.length ? (
            page.items.map((item) => (
              <button
                type="button"
                className={`admin-card admin-message ${selected?.id === item.id ? "is-selected" : ""}`}
                key={item.id}
                onClick={() => setSelected(item)}
              >
                <span className="admin-badge">
                  {item.isRead ? t.read : t.unread}
                </span>
                <strong>{item.subject}</strong>
                <span>{item.name}</span>
                <time dateTime={item.createdAt}>
                  {new Date(item.createdAt).toLocaleDateString(
                    locale === "en" ? "en-GB" : "tr-TR",
                    { timeZone: "UTC" },
                  )}
                </time>
              </button>
            ))
          ) : (
            <p className="admin-card">{t.empty}</p>
          )}
        </div>
        {selected && (
          <article className="admin-card admin-message-detail">
            <h2>{selected.subject}</h2>
            <p>{selected.name}</p>
            <p className="admin-sender">{selected.email}</p>
            <p className="admin-message-body">{selected.message}</p>
            <div className="admin-actions">
              <Button disabled={pending} onClick={() => void mutate(selected)}>
                {selected.isRead ? t.markUnread : t.markRead}
              </Button>
              <ConfirmDelete
                key={selected.id}
                locale={locale}
                name={selected.subject}
                pending={pending}
                onConfirm={() => mutate(selected, true)}
              />
            </div>
          </article>
        )}
      </div>
      <div className="admin-pagination">
        <span>
          {page.totalCount} · {page.page}
        </span>
        {page.page > 1 && (
          <Link href={`?page=${page.page - 1}&isRead=${filter}`}>
            {t.previous}
          </Link>
        )}
        {page.page * page.pageSize < page.totalCount && (
          <Link href={`?page=${page.page + 1}&isRead=${filter}`}>{t.next}</Link>
        )}
      </div>
    </>
  );
}
