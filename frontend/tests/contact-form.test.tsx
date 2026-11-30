import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ContactForm } from "@/components/contact-form";
import { dictionaries } from "@/lib/i18n";
import { submitContact, ContactError } from "@/lib/contact";
import type { TurnstileWidgetProps } from "@/components/turnstile-widget";

let lastWidgetProps: TurnstileWidgetProps | null = null;
let autoVerify = true;

vi.mock("@/lib/contact", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/contact")>()),
  submitContact: vi.fn(),
}));

vi.mock("@/components/turnstile-widget", () => ({
  TurnstileWidget: (props: TurnstileWidgetProps) => {
    lastWidgetProps = props;
    return (
      <div data-testid="mock-turnstile" data-reset={props.resetSignal}>
        <button
          type="button"
          onClick={() => props.onToken("verified-turnstile-token")}
        >
          Complete verification
        </button>
      </div>
    );
  },
}));

function fill(locale: "en" | "tr" = "en") {
  const pairs =
    locale === "tr"
      ? [
          ["Ad soyad", "Test Ziyaretçi"],
          ["E-posta adresi", "visitor@example.test"],
          ["Konu", "Frontend doğrulama"],
          ["Mesaj", "Bileşen testi için örnek Türkçe mesaj."],
        ]
      : [
          ["Full name", "Test Visitor"],
          ["Email address", "visitor@example.test"],
          ["Subject", "Frontend verification"],
          ["Message", "A test message from the component test."],
        ];
  for (const [label, value] of pairs) {
    fireEvent.change(screen.getByLabelText(new RegExp(label)), {
      target: { value },
    });
  }
  if (autoVerify) {
    fireEvent.click(
      screen.getByRole("button", { name: "Complete verification" }),
    );
  }
}

beforeEach(() => {
  lastWidgetProps = null;
  autoVerify = true;
  vi.mocked(submitContact).mockReset();
});

afterEach(() => {
  vi.useRealTimers();
});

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

  it.each(["en", "tr"] as const)(
    "blocks submission in %s when Turnstile token is missing",
    async (locale) => {
      autoVerify = false;
      render(<ContactForm locale={locale} />);
      fill(locale);
      await userEvent.click(
        screen.getByRole("button", { name: dictionaries[locale].send }),
      );
      expect(submitContact).not.toHaveBeenCalled();
      expect(screen.getByRole("status")).toHaveTextContent(
        dictionaries[locale].turnstileMissing,
      );
    },
  );

  it("shows localized expired verification message and resets widget cleanly", async () => {
    autoVerify = false;
    render(<ContactForm locale="tr" />);
    fill("tr");
    await act(async () => {
      lastWidgetProps?.onExpired();
    });
    expect(
      screen.getByText(dictionaries.tr.turnstileExpired),
    ).toBeInTheDocument();
    await userEvent.click(
      screen.getByRole("button", { name: dictionaries.tr.turnstileRetry }),
    );
    expect(screen.getByTestId("mock-turnstile")).toHaveAttribute(
      "data-reset",
      "1",
    );
  });

  it("prevents repeat submission, sends Turnstile token, and resets widget after success", async () => {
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
    expect(submitContact).toHaveBeenCalledWith(
      expect.objectContaining({ turnstileToken: "verified-turnstile-token" }),
      "en",
      expect.any(AbortSignal),
    );
    await act(async () => finish());
    expect(
      await screen.findByText(dictionaries.en.success),
    ).toBeInTheDocument();
    expect(screen.getByLabelText(/Full name/)).toHaveValue("");
    expect(screen.getByTestId("mock-turnstile")).toHaveAttribute(
      "data-reset",
      "1",
    );
  });

  it("retains input on server validation and shows localized Turnstile or field errors", async () => {
    vi.mocked(submitContact).mockRejectedValueOnce(
      new ContactError("validation", { email: ["invalid"] }),
    );
    render(<ContactForm locale="en" />);
    fill();
    await userEvent.click(screen.getByRole("button", { name: "Send message" }));
    expect(
      await screen.findByText(dictionaries.en.emailError),
    ).toBeInTheDocument();
    expect(screen.getByLabelText(/Full name/)).toHaveValue("Test Visitor");

    // Re-verify and simulate backend rejecting expired/reused Turnstile token
    vi.mocked(submitContact).mockRejectedValueOnce(
      new ContactError("validation", {
        turnstile: [
          "Security verification expired or was already used. Please verify again.",
        ],
      }),
    );
    fireEvent.click(
      screen.getByRole("button", { name: "Complete verification" }),
    );
    await userEvent.click(screen.getByRole("button", { name: "Send message" }));
    await waitFor(() =>
      expect(screen.getByRole("status")).toHaveTextContent(
        /expired or was already used/i,
      ),
    );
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
