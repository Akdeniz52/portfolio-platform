import { render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { SelectedWork } from "@/components/selected-work";
import { dictionaries } from "@/lib/i18n";
vi.mock("next/link", () => ({
  default: ({ children, ...props }: React.ComponentProps<"a">) => (
    <a {...props}>{children}</a>
  ),
}));
it.each(["en", "tr"] as const)(
  "renders supplied project data and localized detail routes in %s",
  (locale) => {
    render(
      <SelectedWork
        locale={locale}
        projects={{
          page: 1,
          pageSize: 2,
          totalCount: 1,
          items: [
            {
              id: "fixture",
              slug: "verified-project",
              title: "Verified project",
              summary: "Actual supplied summary",
              imageUrl: null,
              githubUrl: null,
              demoUrl: null,
              isFeatured: true,
              category: { slug: "backend", name: "Backend" },
              technologies: [],
            },
          ],
        }}
      />,
    );
    expect(
      screen.getByRole("heading", { name: "Verified project" }),
    ).toBeVisible();
    expect(screen.getByText("Actual supplied summary")).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: /Verified project/ }),
    ).toHaveAttribute("href", `/${locale}/projects/verified-project`);
    expect(
      screen.getByRole("link", { name: dictionaries[locale].allProjects }),
    ).toHaveAttribute("href", `/${locale}/projects`);
  },
);
it("does not fabricate projects during an outage or an empty response", () => {
  const { rerender } = render(<SelectedWork locale="en" projects={null} />);
  expect(screen.queryByRole("list")).not.toBeInTheDocument();
  rerender(
    <SelectedWork
      locale="en"
      projects={{ page: 1, pageSize: 2, totalCount: 0, items: [] }}
    />,
  );
  expect(screen.queryByRole("list")).not.toBeInTheDocument();
});
