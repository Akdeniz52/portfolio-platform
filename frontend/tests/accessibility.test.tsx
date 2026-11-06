import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it, vi } from "vitest";
import axe from "axe-core";
import { LoginForm } from "@/components/admin/login-form";
import { ContactForm } from "@/components/contact-form";
import { ConfirmDelete } from "@/components/admin/confirm-delete";
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
it.each(["en", "tr"] as const)(
  "checks public/admin form semantics in %s with axe",
  async (locale) => {
    const { container } = render(
      <main>
        <h1>Accessibility fixture</h1>
        <ContactForm locale={locale} />
        <LoginForm locale={locale} />
      </main>,
    );
    // JSDOM has no layout/paint engine; contrast needs separate real-browser measurement.
    const result = await axe.run(container, {
      rules: { "color-contrast": { enabled: false } },
    });
    expect(
      result.violations.map((v) => ({
        id: v.id,
        impact: v.impact,
        nodes: v.nodes.map((n) => n.target),
      })),
    ).toEqual([]);
  },
);
it("delete dialog supports Escape and restores keyboard focus without deleting", async () => {
  const remove = vi.fn();
  const { container } = render(
    <ConfirmDelete
      locale="en"
      name="Disposable fixture"
      pending={false}
      onConfirm={remove}
    />,
  );
  const trigger = screen.getByRole("button");
  await userEvent.click(trigger);
  const dialog = screen.getByRole("dialog");
  expect(
    (await axe.run(dialog, { rules: { "color-contrast": { enabled: false } } }))
      .violations,
  ).toEqual([]);
  await userEvent.keyboard("{Escape}");
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  expect(trigger).toHaveFocus();
  expect(remove).not.toHaveBeenCalled();
  expect(container).not.toBeEmptyDOMElement();
});
