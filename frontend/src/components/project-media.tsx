import Image from "next/image";
import { dictionaries, type Locale } from "@/lib/i18n";
import { safeUrl } from "@/lib/utils";

const SAFE_VIDEO_PATH =
  /^\/media\/projects\/(?:[a-z0-9][a-z0-9._-]*\/)*[a-z0-9][a-z0-9._-]*\.mp4$/;

export function safeProjectVideoUrl(
  value: string | null | undefined,
): string | undefined {
  const url = safeUrl(value);
  if (!url || url.includes("..")) return undefined;
  return SAFE_VIDEO_PATH.test(url) ? url : undefined;
}

export function ProjectVideo({
  src,
  poster,
  title,
  locale,
}: {
  src: string | null | undefined;
  poster: string | null | undefined;
  title: string;
  locale: Locale;
}) {
  const videoSrc = safeProjectVideoUrl(src);
  if (!videoSrc) return null;
  const posterUrl = safeUrl(poster);
  const t = dictionaries[locale];
  return (
    <section className="detail-video" aria-labelledby="project-demo-video">
      <h2 id="project-demo-video">{t.demoVideo}</h2>
      <p className="video-note">{t.demoVideoNote}</p>
      <div className="project-video">
        <video
          controls
          preload="none"
          playsInline
          poster={posterUrl}
          aria-label={`${title} — ${t.demoVideo}`}
        >
          <source src={videoSrc} type="video/mp4" />
          <a href={videoSrc} download>
            {t.videoFallback}
          </a>
        </video>
      </div>
    </section>
  );
}

export function ProjectGallery({
  images,
  locale,
}: {
  images: { url: string; alt: string }[];
  locale: Locale;
}) {
  const valid = images
    .map((image) => ({ url: safeUrl(image.url), alt: image.alt }))
    .filter((image): image is { url: string; alt: string } => !!image.url);
  if (valid.length === 0) return null;
  const t = dictionaries[locale];
  return (
    <section aria-labelledby="project-gallery">
      <h2 id="project-gallery">{t.gallery}</h2>
      <ul className="gallery-grid">
        {valid.map((image) => (
          <li key={image.url}>
            <a
              className="gallery-tile"
              href={image.url}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={`${image.alt} — ${t.openImage}`}
            >
              <figure className="gallery-image">
                <Image
                  src={image.url}
                  alt={image.alt}
                  fill
                  sizes="(max-width: 760px) 100vw, 420px"
                  unoptimized
                />
              </figure>
            </a>
          </li>
        ))}
      </ul>
    </section>
  );
}
