"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { ConfirmDelete } from "./confirm-delete";
import { adminRequest, AdminRequestError } from "@/lib/admin-client";
import {
  adminCopy,
  emptyContent,
  label,
  sections,
  type AdminPage,
  type Entry,
  type ContentValue,
  type ImageInput,
} from "@/lib/admin-content";
import type { Locale } from "@/lib/i18n";

export function ContentManager({
  locale,
  resource,
  page,
  initial,
  categories = [],
}: {
  locale: Locale;
  resource: string;
  page?: AdminPage;
  initial?: Entry;
  categories?: Entry[];
}) {
  const t = adminCopy[locale],
    config = sections[resource],
    router = useRouter();
  const singleton = resource === "profile" || resource === "settings";
  const [entry, setEntry] = useState<Entry | null>(initial ?? null);
  const [editing, setEditing] = useState(singleton);
  const [values, setValues] = useState<Record<string, ContentValue>>(
    initial?.data ?? emptyContent(resource),
  );
  const [dirty, setDirty] = useState(false),
    [pending, setPending] = useState(false),
    [notice, setNotice] = useState(""),
    [error, setError] = useState(""),
    [partial, setPartial] = useState(false),
    [fields, setFields] = useState<string[]>([]);
  useEffect(() => {
    if (!dirty) return;
    const leave = (e: BeforeUnloadEvent) => {
      e.preventDefault();
    };
    window.addEventListener("beforeunload", leave);
    return () => window.removeEventListener("beforeunload", leave);
  }, [dirty]);
  function begin(item: Entry | null) {
    if (dirty && !window.confirm(t.unsaved)) return;
    setEntry(item);
    setValues(item?.data ?? emptyContent(resource));
    setEditing(true);
    setDirty(false);
    setNotice("");
    setError("");
    setFields([]);
  }
  function change(key: string, value: ContentValue) {
    setValues((v) => ({ ...v, [key]: value }));
    setDirty(true);
  }
  function failure(e: unknown) {
    if (e instanceof AdminRequestError) {
      if ([401, 403].includes(e.status)) {
        window.location.replace(`/${locale}/admin/login?expired=1`);
        return;
      }
      setFields(Object.keys(e.fields).map((x) => x.toLowerCase()));
      setError(
        e.status === 409 ? t.conflict : e.status === 400 ? t.invalid : t.error,
      );
    } else setError(t.error);
  }
  async function refresh() {
    setPending(true);
    setError("");
    try {
      await adminRequest("refresh", "POST");
      setPartial(false);
      setNotice(t.saved);
    } catch (e) {
      failure(e);
    } finally {
      setPending(false);
    }
  }
  async function save() {
    setPending(true);
    setError("");
    setNotice("");
    setFields([]);
    try {
      const data = Object.fromEntries(
        config.fields.map((f) => [
          f.key,
          values[f.key] === "" &&
          (f.kind === "date" || f.kind === "number" || f.kind === "url") &&
          !f.required
            ? null
            : values[f.key],
        ]),
      );
      const path = resource + (entry && !singleton ? "/" + entry.id : "");
      const result = await adminRequest(
        path,
        singleton || entry ? "PUT" : "POST",
        resource === "settings"
          ? data
          : { data, expectedUpdatedAt: entry?.updatedAt },
      );
      if (result.data && resource !== "settings") {
        setEntry(result.data);
        setValues(result.data.data);
      }
      setDirty(false);
      setPartial(!result.refreshed);
      setNotice(result.refreshed ? t.saved : t.partial);
      router.refresh();
    } catch (e) {
      failure(e);
    } finally {
      setPending(false);
    }
  }
  async function remove(item: Entry) {
    setPending(true);
    setError("");
    try {
      const result = await adminRequest(
        `${resource}/${item.id}?version=${encodeURIComponent(item.updatedAt)}`,
        "DELETE",
      );
      setEditing(false);
      setEntry(null);
      setDirty(false);
      setPartial(!result.refreshed);
      setNotice(result.refreshed ? t.deleted : t.partial);
      router.refresh();
    } catch (e) {
      failure(e);
    } finally {
      setPending(false);
    }
  }
  const categoryResource =
    resource === "projects"
      ? "project-categories"
      : resource === "skills"
        ? "skill-categories"
        : null;
  return (
    <>
      <div className="admin-heading">
        <div>
          <p className="eyebrow">{t.private}</p>
          <h1>{label(config.label, locale)}</h1>
        </div>
        <div className="admin-actions">
          {categoryResource && (
            <Button asChild variant="outline">
              <Link href={`/${locale}/admin/${categoryResource}`}>
                {t.categories}
              </Link>
            </Button>
          )}
          {!singleton && !editing && (
            <Button onClick={() => begin(null)}>{t.new}</Button>
          )}
        </div>
      </div>
      {(resource === "profile" || resource === "settings" || editing) && (
        <p className="admin-hint">{t.privacy}</p>
      )}
      {notice && (
        <p role="status" className="admin-notice">
          {notice}
        </p>
      )}
      {error && (
        <p role="alert" className="admin-error">
          {error}
        </p>
      )}
      {partial && (
        <Button
          variant="outline"
          disabled={pending}
          onClick={() => void refresh()}
        >
          {t.retry}
        </Button>
      )}
      {editing ? (
        <form
          className="admin-card admin-editor"
          onSubmit={(e) => {
            e.preventDefault();
            if (!pending) void save();
          }}
        >
          <h2>
            {singleton
              ? label(config.label, locale)
              : entry
                ? t.edit
                : t.create}
          </h2>
          <fieldset disabled={pending}>
            <div className="admin-field-grid">
              {config.fields.map((f) => {
                const id = `field-${f.key}`,
                  invalid = fields.some(
                    (k) =>
                      k === f.key.toLowerCase() ||
                      k.startsWith(f.key.toLowerCase() + "."),
                  );
                const value = values[f.key];
                return (
                  <div
                    key={f.key}
                    className={`admin-field ${f.kind === "textarea" || f.kind === "images" ? "admin-field-wide" : ""}`}
                  >
                    {f.kind === "checkbox" ? (
                      <label className="admin-checkbox">
                        <input
                          id={id}
                          name={f.key}
                          type="checkbox"
                          checked={value === true}
                          onChange={(e) => change(f.key, e.target.checked)}
                        />
                        {label(f.label, locale)}
                      </label>
                    ) : (
                      <>
                        <label htmlFor={id}>
                          {label(f.label, locale)}
                          {f.required ? " *" : ""}
                        </label>
                        {f.kind === "images" ? (
                          <div id={id} className="admin-images">
                            {((value as ImageInput[]) ?? []).map(
                              (img, index) => (
                                <div className="admin-image-row" key={index}>
                                  {(
                                    [
                                      "url",
                                      "altEn",
                                      "altTr",
                                      "sortOrder",
                                    ] as const
                                  ).map((key) => (
                                    <label key={key}>
                                      {key === "url"
                                        ? "URL"
                                        : key === "sortOrder"
                                          ? locale === "en"
                                            ? "Order"
                                            : "Sıra"
                                          : key === "altEn"
                                            ? "Alt · EN"
                                            : "Alt · TR"}
                                      <input
                                        aria-label={`${key} ${index + 1}`}
                                        value={img[key]}
                                        required
                                        type={
                                          key === "sortOrder"
                                            ? "number"
                                            : "text"
                                        }
                                        min={0}
                                        max={100000}
                                        maxLength={key === "url" ? 2048 : 300}
                                        onChange={(e) =>
                                          change(
                                            f.key,
                                            (value as ImageInput[]).map(
                                              (x, i) =>
                                                i === index
                                                  ? {
                                                      ...x,
                                                      [key]:
                                                        key === "sortOrder"
                                                          ? Number(
                                                              e.target.value,
                                                            )
                                                          : e.target.value,
                                                    }
                                                  : x,
                                            ),
                                          )
                                        }
                                      />
                                    </label>
                                  ))}
                                  <Button
                                    type="button"
                                    variant="outline"
                                    onClick={() =>
                                      change(
                                        f.key,
                                        (value as ImageInput[]).filter(
                                          (_, i) => i !== index,
                                        ),
                                      )
                                    }
                                  >
                                    {t.remove}
                                  </Button>
                                </div>
                              ),
                            )}
                            <Button
                              type="button"
                              variant="outline"
                              disabled={
                                ((value as ImageInput[]) ?? []).length >= 20
                              }
                              onClick={() =>
                                change(f.key, [
                                  ...((value as ImageInput[]) ?? []),
                                  {
                                    url: "",
                                    altEn: "",
                                    altTr: "",
                                    sortOrder: ((value as ImageInput[]) ?? [])
                                      .length,
                                  },
                                ])
                              }
                            >
                              {t.addImage}
                            </Button>
                          </div>
                        ) : f.kind === "textarea" ? (
                          <textarea
                            id={id}
                            name={f.key}
                            value={String(value ?? "")}
                            required={f.required}
                            maxLength={f.max}
                            rows={4}
                            aria-invalid={invalid}
                            onChange={(e) => change(f.key, e.target.value)}
                          />
                        ) : f.kind === "category" || f.kind === "select" ? (
                          <select
                            id={id}
                            name={f.key}
                            value={String(value ?? "")}
                            required={f.required}
                            aria-invalid={invalid}
                            onChange={(e) => change(f.key, e.target.value)}
                          >
                            {f.kind === "category" ? (
                              <>
                                <option value="">—</option>
                                {categories.map((c) => (
                                  <option key={c.id} value={c.id}>
                                    {String(
                                      c.data[
                                        locale === "en" ? "nameEn" : "nameTr"
                                      ] ?? c.label,
                                    )}
                                    {c.data.isPublished ? "" : ` (${t.draft})`}
                                  </option>
                                ))}
                              </>
                            ) : (
                              f.options?.map((o) => (
                                <option key={o} value={o}>
                                  {o === "year" || o === "month" || o === "day"
                                    ? t[o]
                                    : o}
                                </option>
                              ))
                            )}
                          </select>
                        ) : (
                          <input
                            id={id}
                            name={f.key}
                            value={
                              f.kind === "tags"
                                ? ((value as string[]) ?? []).join(", ")
                                : String(value ?? "")
                            }
                            type={
                              f.kind === "number"
                                ? "number"
                                : f.kind === "date"
                                  ? "date"
                                  : "text"
                            }
                            inputMode={f.kind === "url" ? "url" : undefined}
                            min={
                              f.kind === "number"
                                ? 0
                                : f.kind === "date"
                                  ? "1900-01-01"
                                  : undefined
                            }
                            max={
                              f.kind === "number"
                                ? f.max
                                : f.kind === "date"
                                  ? "2200-12-31"
                                  : undefined
                            }
                            step={f.key === "gpa" ? "0.01" : 1}
                            required={f.required}
                            maxLength={f.kind === "url" ? 2048 : f.max}
                            aria-invalid={invalid}
                            onChange={(e) =>
                              change(
                                f.key,
                                f.kind === "number" && e.target.value !== ""
                                  ? Number(e.target.value)
                                  : f.kind === "tags"
                                    ? e.target.value
                                        .split(",")
                                        .map((s) => s.trim())
                                    : e.target.value,
                              )
                            }
                          />
                        )}
                      </>
                    )}
                    {invalid && (
                      <small className="admin-error">{t.invalid}</small>
                    )}
                  </div>
                );
              })}
            </div>
          </fieldset>
          <div className="admin-actions">
            <Button type="submit" disabled={pending}>
              {pending ? t.loading : entry || singleton ? t.save : t.create}
            </Button>
            {!singleton && (
              <Button
                type="button"
                variant="outline"
                disabled={pending}
                onClick={() => {
                  if (!dirty || window.confirm(t.unsaved)) {
                    setEditing(false);
                    setDirty(false);
                  }
                }}
              >
                {t.back}
              </Button>
            )}
            {entry && !singleton && (
              <ConfirmDelete
                locale={locale}
                name={entry.label}
                pending={pending}
                onConfirm={() => remove(entry)}
              />
            )}
          </div>
        </form>
      ) : (
        <>
          <div className="admin-records">
            {page?.items.length ? (
              page.items.map((item) => (
                <article className="admin-card admin-record" key={item.id}>
                  <div>
                    <span
                      className={`admin-badge ${item.data.isPublished ? "is-published" : ""}`}
                    >
                      {item.data.isPublished ? t.published : t.draft}
                    </span>
                    <h2>{item.label}</h2>
                    <span className="admin-muted">
                      #{String(item.data.sortOrder ?? 0)}
                    </span>
                  </div>
                  <Button
                    variant="outline"
                    disabled={pending}
                    onClick={() => begin(item)}
                  >
                    {t.edit}
                  </Button>
                </article>
              ))
            ) : (
              <p className="admin-card">{t.empty}</p>
            )}
          </div>
          {page && (
            <div className="admin-pagination">
              <span>
                {page.totalCount} · {page.page} /{" "}
                {Math.max(1, Math.ceil(page.totalCount / page.pageSize))}
              </span>
              {page.page > 1 && (
                <Link href={`?page=${page.page - 1}`}>{t.previous}</Link>
              )}
              {page.page * page.pageSize < page.totalCount && (
                <Link href={`?page=${page.page + 1}`}>{t.next}</Link>
              )}
            </div>
          )}
        </>
      )}
    </>
  );
}
