import { ArrowUpRight, Code2 } from "lucide-react";
import type { SocialLink } from "@/lib/models";
import { publicSocialUrl } from "@/lib/utils";
export function SocialLinks({
  links,
  contactOnly = false,
}: {
  links: SocialLink[];
  contactOnly?: boolean;
}) {
  return (
    <div className="social-links">
      {links.map(
        (link) =>
          publicSocialUrl(link.platform, link.url) &&
          (!contactOnly ||
            link.platform.trim().toLowerCase() === "linkedin") && (
            <a
              key={link.id}
              href={publicSocialUrl(link.platform, link.url)}
              target="_blank"
              rel="noopener noreferrer"
            >
              {link.platform.trim().toLowerCase() === "github" ? (
                <Code2 size={17} />
              ) : (
                <svg
                  width="17"
                  height="17"
                  viewBox="0 0 24 24"
                  fill="currentColor"
                  aria-hidden="true"
                  focusable="false"
                >
                  <path d="M20.45 2H3.55C2.69 2 2 2.68 2 3.52v16.96C2 21.32 2.69 22 3.55 22h16.9c.86 0 1.55-.68 1.55-1.52V3.52C22 2.68 21.31 2 20.45 2ZM7.93 18.75H4.98V9.2h2.95v9.55ZM6.45 7.9a1.71 1.71 0 1 1 0-3.42 1.71 1.71 0 0 1 0 3.42Zm12.3 10.85H15.8V14.1c0-1.11-.02-2.54-1.55-2.54-1.55 0-1.79 1.21-1.79 2.46v4.73H9.51V9.2h2.83v1.3h.04a3.1 3.1 0 0 1 2.79-1.53c2.99 0 3.54 1.97 3.54 4.53v5.25Z" />
                </svg>
              )}
              {link.platform.trim().toLowerCase() === "github"
                ? "GitHub"
                : "LinkedIn"}
              <ArrowUpRight size={13} />
            </a>
          ),
      )}
    </div>
  );
}
