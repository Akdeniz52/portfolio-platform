import {
  Braces,
  Database,
  Layers3,
  ArrowDown,
  ArrowUpRight,
} from "lucide-react";
import type { Dictionary } from "@/lib/i18n";
export function ArchitectureVisual({ t }: { t: Dictionary }) {
  return (
    <div className="architecture-art" role="img" aria-label={t.illustration}>
      <div className="art-top">
        <span className="micro-label">{t.system}</span>
        <ArrowUpRight size={18} />
      </div>
      <div className="architecture-stack" aria-hidden="true">
        <div className="architecture-node node-interface">
          <div className="node-icon">
            <Layers3 size={24} />
          </div>
          <div>
            <span className="micro-label">01 / {t.interface}</span>
            <strong>Frontend</strong>
          </div>
          <span className="node-dots">···</span>
        </div>
        <div className="architecture-connector">
          <span />
          <ArrowDown size={14} />
          <span />
        </div>
        <div className="architecture-node node-api">
          <div className="node-icon">
            <Braces size={27} />
          </div>
          <div>
            <span className="micro-label">02 / {t.logic}</span>
            <strong>Backend API</strong>
          </div>
          <span className="node-status" />
        </div>
        <div className="architecture-connector">
          <span />
          <ArrowDown size={14} />
          <span />
        </div>
        <div className="architecture-node node-data">
          <div className="node-icon">
            <Database size={24} />
          </div>
          <div>
            <span className="micro-label">03 / {t.data}</span>
            <strong>{t.data}</strong>
          </div>
          <div className="data-lines">
            <i />
            <i />
            <i />
          </div>
        </div>
      </div>
      <div className="art-bottom">
        <span className="art-cross">+</span>
        <span>{t.systemNote}</span>
        <span className="art-cross">+</span>
      </div>
    </div>
  );
}
