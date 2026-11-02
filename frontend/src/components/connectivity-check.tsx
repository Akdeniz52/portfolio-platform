"use client";

import { useState } from "react";

type Status = { api: boolean; database: boolean };

export function ConnectivityCheck() {
  const [status, setStatus] = useState<Status | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function check() {
    setPending(true);
    setError(null);
    setStatus(null);
    try {
      const response = await fetch("/api/connectivity", {
        cache: "no-store",
        signal: AbortSignal.timeout(10000),
      });
      const result = await response.json();
      if (
        typeof result.api !== "boolean" ||
        typeof result.database !== "boolean"
      ) {
        throw new Error("Invalid diagnostic response");
      }
      setStatus(result);
    } catch {
      setError(
        "The connectivity check could not complete. Verify that the frontend is running and try again.",
      );
    } finally {
      setPending(false);
    }
  }

  return (
    <section
      aria-label="Connectivity diagnostics"
      className="mt-10 rounded-2xl border border-slate-700 bg-slate-900 p-6"
    >
      <button
        type="button"
        onClick={check}
        disabled={pending}
        className="rounded-lg bg-blue-500 px-5 py-3 font-semibold text-white hover:bg-blue-600 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-cyan-300 disabled:opacity-60"
      >
        {pending ? "Checking connections…" : "Check connections"}
      </button>
      <div
        role="status"
        aria-live="polite"
        className="mt-5 leading-7 text-slate-300"
      >
        {!pending && !status && !error && (
          <p>Connections have not been checked yet.</p>
        )}
        {status && (
          <ul>
            <li>
              ASP.NET Core API: {status.api ? "Connected" : "Unavailable"}
            </li>
            <li>
              PostgreSQL:{" "}
              {status.database
                ? "Connected — SELECT 1 succeeded"
                : "Unavailable"}
            </li>
          </ul>
        )}
        {error && <p>{error}</p>}
      </div>
    </section>
  );
}
