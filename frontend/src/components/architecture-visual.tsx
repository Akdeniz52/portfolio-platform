import { Braces, Database, Monitor } from "lucide-react";
import type { Dictionary } from "@/lib/i18n";

export function ArchitectureVisual({ t }: { t: Dictionary }) {
  return (
    <div
      className="layered-architecture"
      role="img"
      aria-label={t.illustration}
    >
      <div className="architecture-scene" aria-hidden="true">
        <div className="architecture-atmosphere" />
        <div className="stack-panel stack-frontend">
          <Monitor />
          <div>
            <strong>Frontend</strong>
            <span>Next.js · React · TypeScript</span>
          </div>
        </div>
        <div className="stack-connection connection-first" />
        <div className="stack-panel stack-backend">
          <Braces />
          <div>
            <strong>Backend API</strong>
            <span>ASP.NET Core · REST · C#</span>
          </div>
        </div>
        <div className="stack-connection connection-second" />
        <div className="stack-panel stack-database">
          <Database />
          <div>
            <strong>{t.data}</strong>
            <span>PostgreSQL · SQL</span>
          </div>
        </div>
      </div>
      <p>{t.systemNote}</p>
    </div>
  );
}
