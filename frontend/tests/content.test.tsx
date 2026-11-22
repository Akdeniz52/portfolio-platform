import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { ProjectCard } from "@/components/project-card";
import {
  dictionaries,
  formatDate,
  formatExperienceRange,
  switchLocalePath,
} from "@/lib/i18n";
import {
  EducationSection,
  ExperienceTimeline,
} from "@/components/home-sections";
import { projectQuery, projectsHref } from "@/lib/project-query";
import { safeUrl } from "@/lib/utils";
import type { Project } from "@/lib/models";
vi.mock("next/link", () => ({
  default: ({ children, ...props }: React.ComponentProps<"a">) => (
    <a {...props}>{children}</a>
  ),
}));
// This content test does not exercise viewport animation or browser observers.
vi.mock("@/components/reveal", () => ({
  Reveal: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));
const project: Project = {
  id: "test",
  slug: "test-project",
  title: "Test project",
  summary: "A test fixture, never shipped as portfolio data.",
  imageUrl: null,
  githubUrl: null,
  demoUrl: null,
  isFeatured: true,
  category: { slug: "full-stack", name: "Full-stack" },
  technologies: ["C#"],
};
describe("localized content", () => {
  it.each([
    ["en", "Computer Engineering"],
    ["tr", "Bilgisayar Mühendisliği"],
  ] as const)(
    "renders confirmed education years without month/day in %s",
    (locale, fieldOfStudy) => {
      render(
        <EducationSection
          locale={locale}
          education={[
            {
              id: "00000000-0000-0000-0000-000000000020",
              institution: "Mersin University",
              degree:
                locale === "en" ? "Undergraduate studies" : "Lisans eğitimi",
              fieldOfStudy,
              startDate: "2021-01-01",
              endDate: "2026-01-01",
              datePrecision: "year",
              gpa: 3.54,
            },
          ]}
        />,
      );
      expect(screen.getByText("2021 – 2026")).toBeInTheDocument();
      expect(screen.getByText(fieldOfStudy)).toBeInTheDocument();
    },
  );

  it.each([
    ["en", "Software Developer", "Nov 2025 – Jun 2026"],
    ["tr", "Yazılım Geliştirici", "Kasım 2025 – Haziran 2026"],
  ] as const)(
    "renders confirmed Mersin experience dates and title in %s",
    (locale, position, range) => {
      render(
        <ExperienceTimeline
          locale={locale}
          experiences={[
            {
              id: "00000000-0000-0000-0000-000000000012",
              company: "Mersin University — Information Technology Department",
              position,
              description: "Existing description",
              startDate: "2025-11-01",
              endDate: "2026-06-01",
              isCurrent: false,
              datePrecision: "month",
              technologies: [],
            },
          ]}
        />,
      );
      expect(screen.getByText(position)).toBeInTheDocument();
      expect(screen.getByText(range)).toBeInTheDocument();
      expect(
        screen.queryByText(dictionaries[locale].endUnknown),
      ).not.toBeInTheDocument();
    },
  );
  it.each(["en", "tr"] as const)(
    "preserves current and unknown-date behavior in %s",
    (locale) => {
      expect(formatExperienceRange("2025-11-01", null, true, locale)).toContain(
        dictionaries[locale].present,
      );
      expect(
        formatExperienceRange("2025-11-01", null, false, locale),
      ).toContain(dictionaries[locale].endUnknown);
    },
  );
  it("uses level two headings under the project listing title", () => {
    render(
      <ProjectCard locale="en" project={project} index={0} headingLevel={2} />,
    );
    expect(
      screen.getByRole("heading", { level: 2, name: project.title }),
    ).toBeInTheDocument();
  });
  it.each(["en", "tr"] as const)(
    "renders project links and optional assets truthfully in %s",
    (locale) => {
      render(<ProjectCard locale={locale} project={project} index={0} />);
      expect(
        screen.getByRole("link", { name: dictionaries[locale].details }),
      ).toHaveAttribute("href", `/${locale}/projects/test-project`);
      expect(
        screen.queryByText(dictionaries[locale].live),
      ).not.toBeInTheDocument();
      expect(
        screen.queryByText(dictionaries[locale].repository),
      ).not.toBeInTheDocument();
      expect(screen.getByRole("img")).toHaveAccessibleName(
        `Test project — ${dictionaries[locale].concept}`,
      );
    },
  );
  it("switches locale while preserving nested routes", () => {
    expect(switchLocalePath("/en/projects/recomind", "tr")).toBe(
      "/tr/projects/recomind",
    );
    expect(switchLocalePath("/tr", "en")).toBe("/en");
  });
  it("formats date precision without inventing days", () => {
    expect(formatDate("2022-01-01", "tr", "year")).toBe("2022");
    expect(formatDate("2026-07-01", "en")).toBe("Jul 2026");
  });
  it("bounds pagination and rejects malformed categories", () => {
    expect(projectQuery({ page: "-1", category: "../admin" })).toEqual({
      page: 1,
      category: "",
    });
    expect(projectQuery({ page: "10001" }).page).toBe(1);
    expect(projectQuery({ page: "2", category: "full-stack" })).toEqual({
      page: 2,
      category: "full-stack",
    });
    expect(projectsHref("tr", 2, "full-stack")).toBe(
      "/tr/projects?page=2&category=full-stack",
    );
  });
  it("rejects unsafe links", () => {
    expect(safeUrl("javascript:alert(1)")).toBeUndefined();
    expect(safeUrl("//evil.test")).toBeUndefined();
    expect(safeUrl("/\\evil.test")).toBeUndefined();
    expect(safeUrl("https://example.test/project")).toBe(
      "https://example.test/project",
    );
  });
});
