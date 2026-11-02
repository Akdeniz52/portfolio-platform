import { render, within } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { Hero, ContactSection } from "@/components/home-sections";
import { Footer } from "@/components/footer";
import { SocialLinks } from "@/components/social-links";
import type { Profile, SocialLink } from "@/lib/models";

vi.mock("next/link", () => ({
  default: ({ children, ...props }: React.ComponentProps<"a">) => (
    <a {...props}>{children}</a>
  ),
}));
vi.mock("@/components/reveal", () => ({
  Reveal: ({
    children,
    className,
  }: React.PropsWithChildren<{ className?: string }>) => (
    <div className={className}>{children}</div>
  ),
}));
const profile: Profile = {
  id: "fixture",
  fullName: "Test Developer",
  title: "Engineer",
  bio: "Privacy-safe test biography.",
  location: null,
  avatarUrl: null,
  resumeUrl: null,
};
const links: SocialLink[] = [
  {
    id: "li",
    platform: "LinkedIn",
    url: "https://www.linkedin.com/in/example",
  },
  { id: "gh", platform: "GitHub", url: "https://github.com/example" },
  { id: "email", platform: "Email", url: "mailto:private-owner@example.test" },
  { id: "phone", platform: "Phone", url: "tel:+12025550123" },
  {
    id: "spoof",
    platform: "LinkedIn",
    url: "https://www.linkedin.com.evil.test/in/example",
  },
  {
    id: "query",
    platform: "LinkedIn",
    url: "https://www.linkedin.com/in/example?email=private-owner@example.test",
  },
];
it.each(["en", "tr"] as const)(
  "keeps only form and LinkedIn as contact channels in %s",
  (locale) => {
    const { container } = render(
      <>
        <Hero locale={locale} profile={profile} socials={links} />
        <ContactSection locale={locale} socials={links} />
        <Footer locale={locale} profile={profile} socials={links} />
      </>,
    );
    expect(container.innerHTML).not.toMatch(
      /mailto:|tel:|private-owner|12025550123/i,
    );
    const contact = within(container.querySelector("#contact")! as HTMLElement);
    expect(contact.getAllByRole("textbox")).toHaveLength(4);
    expect(contact.getByRole("link", { name: "LinkedIn" })).toHaveAttribute(
      "rel",
      "noopener noreferrer",
    );
    expect(
      contact.queryByRole("link", { name: "GitHub" }),
    ).not.toBeInTheDocument();
    const footer = within(container.querySelector("footer")!);
    expect(footer.getByRole("link", { name: "LinkedIn" })).toHaveAttribute(
      "target",
      "_blank",
    );
    expect(
      footer.queryByRole("link", { name: "GitHub" }),
    ).not.toBeInTheDocument();
    expect(
      within(container.querySelector("#home")! as HTMLElement).getByRole(
        "link",
        { name: "GitHub" },
      ),
    ).toBeInTheDocument();
  },
);
it("omits empty or unsafe social channels without invented fallback links", () => {
  const { container } = render(
    <SocialLinks links={links.slice(2)} contactOnly />,
  );
  expect(container.querySelectorAll("a")).toHaveLength(0);
});
