import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { ContactForm } from "@/components/contact-form";
import { dictionaries } from "@/lib/i18n";
import { submitContact, ContactError } from "@/lib/contact";
vi.mock("@/lib/contact", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/contact")>()),
  submitContact: vi.fn(),
}));
function fill() {
  for (const [label, value] of [
    ["Full name", "Test Visitor"],
    ["Email address", "visitor@example.test"],
    ["Subject", "Frontend verification"],
    ["Message", "A test message from the component test."],
  ]) {
    fireEvent.change(screen.getByLabelText(new RegExp(label)), {
      target: { value },
    });
  }
}
describe("contact form", () => {
  it("announces localized validation without calling the API", async () => {
    render(<ContactForm locale="tr" />);
    await userEvent.click(screen.getByRole("button", { name: "Mesaj gönder" }));
    expect(
      await screen.findByText(dictionaries.tr.nameError),
    ).toBeInTheDocument();
    expect(screen.getByLabelText(/Ad soyad/)).toHaveAttribute(
      "aria-invalid",
      "true",
    );
    expect(submitContact).not.toHaveBeenCalled();
  });
  it("prevents repeat submission and waits for backend confirmation before success/reset", async () => {
    let finish!: () => void;
    vi.mocked(submitContact).mockImplementation(
      () =>
        new Promise<void>((resolve) => {
          finish = resolve;
        }),
    );
    render(<ContactForm locale="en" />);
    fill();
    await userEvent.click(screen.getByRole("button", { name: "Send message" }));
    expect(screen.getByRole("button", { name: "Sending…" })).toBeDisabled();
    expect(screen.queryByText(dictionaries.en.success)).not.toBeInTheDocument();
    expect(submitContact).toHaveBeenCalledTimes(1);
    await act(async () => finish());
    expect(
      await screen.findByText(dictionaries.en.success),
    ).toBeInTheDocument();
    expect(screen.getByLabelText(/Full name/)).toHaveValue("");
  });
  it("retains input on server validation and shows localized field errors", async () => {
    vi.mocked(submitContact).mockRejectedValue(
      new ContactError("validation", { email: ["invalid"] }),
    );
    render(<ContactForm locale="en" />);
    fill();
    await userEvent.click(screen.getByRole("button", { name: "Send message" }));
    expect(
      await screen.findByText(dictionaries.en.emailError),
    ).toBeInTheDocument();
    expect(screen.getByLabelText(/Full name/)).toHaveValue("Test Visitor");
  });
  it("provides cold-start guidance after eight seconds and keeps pending submission disabled", async () => {
    vi.useFakeTimers();
    let finish!: () => void;
    vi.mocked(submitContact).mockImplementation(
      () =>
        new Promise<void>((resolve) => {
          finish = resolve;
        }),
    );
    try {
      render(<ContactForm locale="en" />);
      fill();
      await act(async () => {
        fireEvent.submit(
          screen.getByRole("button", { name: "Send message" }).closest("form")!,
        );
      });
      await act(async () => {
        vi.advanceTimersByTime(8001);
      });
      expect(screen.getByText(dictionaries.en.slow)).toBeInTheDocument();
      expect(screen.getByRole("button", { name: "Sending…" })).toBeDisabled();
      await act(async () => finish());
    } finally {
      vi.useRealTimers();
    }
  });
  it.each(["unavailable", "network", "timeout", "rate"] as const)(
    "never shows false success on %s",
    async (kind) => {
      vi.mocked(submitContact).mockRejectedValue(new ContactError(kind));
      render(<ContactForm locale="en" />);
      fill();
      await userEvent.click(
        screen.getByRole("button", { name: "Send message" }),
      );
      await waitFor(() =>
        expect(screen.getByRole("status")).toHaveTextContent(
          dictionaries.en[kind],
        ),
      );
      expect(
        screen.queryByText(dictionaries.en.success),
      ).not.toBeInTheDocument();
    },
  );
});
