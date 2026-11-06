import { render, fireEvent, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { Inbox } from "@/components/admin/inbox";
import { Hero } from "@/components/home-sections";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
vi.mock("@/components/reveal", () => ({
  Reveal: ({ children }: React.PropsWithChildren) => <div>{children}</div>,
}));

it("renders untrusted inbox fields as text, including selected message details", () => {
  const payload = '<img src=x onerror="alert(1)"><script>alert(1)</script>';
  const { container } = render(
    <Inbox
      locale="en"
      filter=""
      page={{
        page: 1,
        pageSize: 20,
        totalCount: 1,
        items: [
          {
            id: "fixture",
            name: payload,
            email: "fixture@example.invalid",
            subject: "Injection fixture",
            message: payload,
            isRead: false,
            createdAt: "2026-01-01T00:00:00Z",
          },
        ],
      }}
    />,
  );
  fireEvent.click(screen.getByRole("button", { name: /Injection fixture/ }));
  expect(container.querySelector(".admin-message-body")?.textContent).toBe(
    payload,
  );
  expect(container.querySelectorAll("img,script,[onerror]")).toHaveLength(0);
});

it("escapes published profile text rather than interpreting markup", () => {
  const payload = '<svg onload="alert(1)">Security fixture</svg>';
  const { container } = render(
    <Hero
      locale="en"
      socials={[]}
      profile={{
        id: "fixture",
        fullName: payload,
        title: payload,
        bio: payload,
        location: null,
        avatarUrl: null,
        resumeUrl: null,
      }}
    />,
  );
  expect(container.textContent).toContain(payload);
  expect(container.querySelectorAll("[onload],script")).toHaveLength(0);
});
