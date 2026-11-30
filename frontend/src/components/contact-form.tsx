"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { ArrowUpRight, CheckCircle2, LoaderCircle } from "lucide-react";
import { dictionaries, type Locale } from "@/lib/i18n";
import { contactSchema, ContactError, submitContact } from "@/lib/contact";
import type { ContactRequest } from "@/lib/models";
import { Button } from "./ui/button";
import { TurnstileWidget } from "./turnstile-widget";

export function ContactForm({ locale }: { locale: Locale }) {
  const t = dictionaries[locale];
  const [notice, setNotice] = useState("");
  const [success, setSuccess] = useState(false);
  const [slow, setSlow] = useState(false);
  const [turnstileToken, setTurnstileToken] = useState("");
  const [turnstileError, setTurnstileError] = useState("");
  const [turnstileUnavailable, setTurnstileUnavailable] = useState(false);
  const [resetSignal, setResetSignal] = useState(0);
  const controller = useRef<AbortController | null>(null);
  const statusRef = useRef<HTMLDivElement>(null);
  const {
    register,
    handleSubmit,
    reset,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<ContactRequest>({
    resolver: zodResolver(contactSchema(t)),
    defaultValues: {
      name: "",
      email: "",
      subject: "",
      message: "",
      website: "",
      turnstileToken: "",
    },
  });
  useEffect(() => () => controller.current?.abort(), []);

  const handleTurnstileToken = useCallback((token: string) => {
    setTurnstileToken(token);
    setTurnstileError("");
    setTurnstileUnavailable(false);
  }, []);

  const handleTurnstileExpired = useCallback(() => {
    setTurnstileToken("");
    setTurnstileError(t.turnstileExpired);
  }, [t.turnstileExpired]);

  const handleTurnstileError = useCallback(() => {
    setTurnstileToken("");
    setTurnstileError(t.turnstileFailed);
  }, [t.turnstileFailed]);

  const handleTurnstileUnavailable = useCallback(() => {
    setTurnstileToken("");
    setTurnstileUnavailable(true);
    setTurnstileError(t.turnstileUnavailable);
  }, [t.turnstileUnavailable]);

  const resetTurnstile = useCallback(() => {
    setTurnstileToken("");
    setTurnstileError("");
    setResetSignal((count) => count + 1);
  }, []);

  async function onSubmit(data: ContactRequest) {
    if (controller.current) return;
    const token = turnstileToken.trim();
    if (!token) {
      const message = turnstileUnavailable
        ? t.turnstileUnavailable
        : turnstileError || t.turnstileMissing;
      setTurnstileError(message);
      setSuccess(false);
      setNotice(message);
      requestAnimationFrame(() => statusRef.current?.focus());
      return;
    }
    controller.current = new AbortController();
    setNotice("");
    setTurnstileError("");
    setSuccess(false);
    setSlow(false);
    const slowTimer = setTimeout(() => setSlow(true), 8000);
    const timeout = setTimeout(() => controller.current?.abort(), 60000);
    try {
      await submitContact(
        { ...data, turnstileToken: token },
        locale,
        controller.current.signal,
      );
      setSuccess(true);
      setNotice(t.success);
      reset();
      setTurnstileToken("");
      setResetSignal((count) => count + 1);
    } catch (error) {
      const failure =
        error instanceof ContactError ? error : new ContactError("network");
      setTurnstileToken("");
      setResetSignal((count) => count + 1);
      if (failure.kind === "validation") {
        const messages = {
          name: t.nameError,
          email: t.emailError,
          subject: t.subjectError,
          message: t.messageError,
        };
        let hasFieldError = false;
        for (const name of ["name", "email", "subject", "message"] as const) {
          if (failure.fields[name]) {
            setError(name, { type: "server", message: messages[name] });
            hasFieldError = true;
          }
        }
        const turnstileMsg = failure.fields.turnstile?.[0];
        if (turnstileMsg) {
          setTurnstileError(turnstileMsg);
          setNotice(turnstileMsg);
        } else if (hasFieldError) {
          setNotice(t.invalid);
        } else {
          setNotice(t.rejected);
        }
      } else {
        setNotice(
          failure.kind === "rate" && failure.retrySeconds
            ? t.retryAfter.replace("{seconds}", String(failure.retrySeconds))
            : t[failure.kind],
        );
      }
    } finally {
      clearTimeout(slowTimer);
      clearTimeout(timeout);
      controller.current = null;
      setSlow(false);
      // Announce and focus only after a user-initiated submission has completed.
      requestAnimationFrame(() => statusRef.current?.focus());
    }
  }
  return (
    <form
      className="contact-form"
      onSubmit={(event) => {
        void handleSubmit(onSubmit)(event);
      }}
      noValidate
      aria-busy={isSubmitting}
    >
      <div className="form-grid">
        {(["name", "email", "subject", "message"] as const).map((name) => (
          <div
            key={name}
            className={
              name === "subject" || name === "message"
                ? "field field-wide"
                : "field"
            }
          >
            <label htmlFor={`contact-${name}`}>
              {t[name]}
              <span aria-hidden="true"> *</span>
            </label>
            {name === "message" ? (
              <textarea
                id={`contact-${name}`}
                rows={5}
                required
                maxLength={5000}
                {...register(name)}
                aria-invalid={!!errors[name]}
                aria-describedby={errors[name] ? `${name}-error` : undefined}
              />
            ) : (
              <input
                id={`contact-${name}`}
                type={name === "email" ? "email" : "text"}
                autoComplete={
                  name === "name" ? "name" : name === "email" ? "email" : "off"
                }
                required
                maxLength={name === "name" ? 100 : name === "email" ? 254 : 200}
                {...register(name)}
                aria-invalid={!!errors[name]}
                aria-describedby={errors[name] ? `${name}-error` : undefined}
              />
            )}
            {errors[name] && (
              <p className="field-error" id={`${name}-error`}>
                {errors[name]?.message}
              </p>
            )}
          </div>
        ))}
      </div>
      <div className="honeypot" aria-hidden="true">
        <label htmlFor="contact-website">Website</label>
        <input
          id="contact-website"
          tabIndex={-1}
          autoComplete="off"
          {...register("website")}
        />
      </div>
      <div
        className="turnstile-field"
        role="group"
        aria-label={t.turnstileLabel}
      >
        <TurnstileWidget
          locale={locale}
          resetSignal={resetSignal}
          onToken={handleTurnstileToken}
          onExpired={handleTurnstileExpired}
          onError={handleTurnstileError}
          onUnavailable={handleTurnstileUnavailable}
        />
        {turnstileError && !turnstileUnavailable && (
          <div className="turnstile-feedback">
            <p className="field-error" id="turnstile-error">
              {turnstileError}
            </p>
            <button
              type="button"
              className="text-link turnstile-retry"
              onClick={resetTurnstile}
            >
              {t.turnstileRetry}
            </button>
          </div>
        )}
      </div>
      <div
        ref={statusRef}
        tabIndex={-1}
        role="status"
        aria-live="polite"
        className={`form-notice ${success ? "success" : ""}`}
      >
        {success && notice && <CheckCircle2 size={20} />}
        {slow ? t.slow : notice}
      </div>
      <div className="form-bottom">
        <p>{t.contactNote}</p>
        <Button type="submit" disabled={isSubmitting}>
          {isSubmitting ? t.sending : t.send}
          {isSubmitting ? (
            <LoaderCircle className="spin" size={18} />
          ) : (
            <ArrowUpRight size={18} />
          )}
        </Button>
      </div>
    </form>
  );
}
