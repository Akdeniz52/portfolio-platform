import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it, vi } from "vitest";
import { Navigation } from "@/components/navigation";
vi.mock("next/navigation", () => ({
  usePathname: () => "/tr/projects/recomind",
}));
const theme = vi.hoisted(() => ({ setTheme: vi.fn(), resolvedTheme: "dark" }));
vi.mock("next-themes", () => ({ useTheme: () => theme }));
function setup() {
  vi.stubGlobal(
    "IntersectionObserver",
    class {
      observe() {}
      disconnect() {}
    },
  );
  render(<Navigation locale="tr" />);
}
it("preserves locale in navigation and detail path in language switch", () => {
  setup();
  expect(screen.getByRole("link", { name: "English" })).toHaveAttribute(
    "href",
    "/en/projects/recomind",
  );
  expect(screen.getByRole("link", { name: "Projeler" })).toHaveAttribute(
    "href",
    "/tr/projects",
  );
  expect(screen.getByRole("link", { name: "Projeler" })).toHaveAttribute(
    "aria-current",
    "location",
  );
});
it("opens an accessible menu and dismisses with Escape", async () => {
  setup();
  const trigger = screen.getByRole("button", { name: "Menüyü aç" });
  await userEvent.click(trigger);
  expect(screen.getByRole("dialog", { name: "Ana menü" })).toBeInTheDocument();
  await userEvent.keyboard("{Escape}");
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  expect(trigger).toHaveFocus();
});
it("changes the default dark theme to light", () => {
  setup();
  fireEvent.click(
    screen.getByRole("button", { name: "Renk temasını değiştir" }),
  );
  expect(theme.setTheme).toHaveBeenCalledWith("light");
});
