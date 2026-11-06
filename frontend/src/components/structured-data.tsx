import { serializeJsonLd } from "@/lib/seo";
export function StructuredData({ data }: { data: unknown }) {
  // Escape '<' before embedding JSON so API text cannot terminate the script element.
  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: serializeJsonLd(data) }}
    />
  );
}
