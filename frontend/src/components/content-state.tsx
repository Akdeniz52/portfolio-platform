import { ArrowUpRight, WifiOff } from "lucide-react";
import { dictionaries, type Locale } from "@/lib/i18n";
export function ContentState({
  locale,
  empty = false,
}: {
  locale: Locale;
  empty?: boolean;
}) {
  const t = dictionaries[locale];
  return (
    <div className="content-state" role="status">
      {!empty && <WifiOff size={22} />}
      <p>{empty ? t.empty : t.unavailableBody}</p>
      {!empty && (
        <a href="" className="text-link">
          {t.retry}
          <ArrowUpRight size={16} />
        </a>
      )}
    </div>
  );
}
export function SectionHeading({
  number,
  label,
  title,
  description,
}: {
  number: string;
  label: string;
  title: string;
  description?: string;
}) {
  return (
    <div className="section-heading">
      <p className="eyebrow">
        <span className="tiny-line" aria-hidden="true" />
        <span className="eyebrow-index">{number}</span> {label}
      </p>
      <h2>{title}</h2>
      {description && <p className="section-description">{description}</p>}
    </div>
  );
}
