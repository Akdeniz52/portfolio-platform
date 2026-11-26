import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it, vi, beforeEach } from "vitest";
import { LoginForm } from "@/components/admin/login-form";
import { ContentManager } from "@/components/admin/content-manager";
import { Inbox } from "@/components/admin/inbox";
import { AdminShell } from "@/components/admin/admin-shell";
import { adminRequest, AdminRequestError } from "@/lib/admin-client";
import { emptyContent, type Entry } from "@/lib/admin-content";
const { refresh } = vi.hoisted(() => ({ refresh: vi.fn() }));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh }),
  usePathname: () => "/en/admin/projects",
}));
vi.mock("next-themes", () => ({
  useTheme: () => ({ resolvedTheme: "dark", setTheme: vi.fn() }),
}));
vi.mock("@/lib/admin-client", async (original) => ({
  ...(await original<typeof import("@/lib/admin-client")>()),
  adminRequest: vi.fn(),
}));
beforeEach(() => {
  vi.mocked(adminRequest).mockReset();
});
function loginFill() {
  fireEvent.change(screen.getByLabelText("Administrator email"), {
    target: { value: "test@example.invalid" },
  });
  fireEvent.change(screen.getByLabelText("Password"), {
    target: { value: "TestPassword!482" },
  });
}
it("closes the mobile navigation after selecting a destination", async () => {
  const { container } = render(
    <AdminShell locale="en">
      <button>New record</button>
    </AdminShell>,
  );
  const menu = container.querySelector("details")!;
  await userEvent.click(within(menu).getByText("Admin navigation"));
  expect(menu).toHaveAttribute("open");
  await userEvent.click(
    within(menu).getByRole("link", { name: "Projects" }),
  );
  expect(menu).not.toHaveAttribute("open");
  expect(screen.getByRole("button", { name: "New record" })).toBeVisible();
});
it("experience date survives another field edit and reaches the API as an ISO date", async () => {
  vi.mocked(adminRequest).mockResolvedValue({ saved: true, refreshed: true });
  render(
    <ContentManager
      locale="en"
      resource="experiences"
      page={{ items: [], page: 1, pageSize: 25, totalCount: 0 }}
    />,
  );
  await userEvent.click(screen.getByRole("button", { name: "New record" }));
  for (const [label, value] of [
    ["Company", "Disposable company"],
    ["Position · English", "Test role"],
    ["Position · Turkish", "Test rolü"],
    ["Description · English", "Test description"],
    ["Description · Turkish", "Test açıklaması"],
    ["Start date", "2020-01-01"],
  ])
    fireEvent.change(screen.getByLabelText(new RegExp("^" + label + " ")), {
      target: { value },
    });
  fireEvent.change(screen.getByLabelText(/^Company /), {
    target: { value: "Updated test company" },
  });
  expect(screen.getByLabelText(/^Start date /)).toHaveValue("2020-01-01");
  await userEvent.click(
    screen.getByRole("button", { name: "Create" }),
  );
  await waitFor(() =>
    expect(adminRequest).toHaveBeenCalledWith(
      "experiences",
      "POST",
      expect.objectContaining({
        data: expect.objectContaining({
          startDate: "2020-01-01",
          endDate: null,
          isCurrent: false,
          company: "Updated test company",
        }),
      }),
    ),
  );
});
const project: Entry = {
  id: "11111111-1111-1111-1111-111111111111",
  label: "Test project",
  updatedAt: "2026-01-01T00:00:00Z",
  data: {
    ...emptyContent("projects"),
    title: "Test project",
    slug: "test-project",
    categoryId: "22222222-2222-2222-2222-222222222222",
    summaryEn: "Summary",
    summaryTr: "Özet",
    descriptionEn: "Description",
    descriptionTr: "Açıklama",
  },
};
const category: Entry = {
  id: "22222222-2222-2222-2222-222222222222",
  label: "Test category",
  updatedAt: "",
  data: {
    nameEn: "Test category",
    nameTr: "Test kategorisi",
    isPublished: true,
  },
};
it("login shows generic failure and retains email without revealing account state", async () => {
  vi.mocked(adminRequest).mockRejectedValue(new AdminRequestError(401));
  render(<LoginForm locale="en" />);
  loginFill();
  await userEvent.click(screen.getByRole("button", { name: "Sign in" }));
  expect(await screen.findByRole("alert")).toHaveTextContent("Sign-in failed");
  expect(screen.getByLabelText("Administrator email")).toHaveValue(
    "test@example.invalid",
  );
});
it("login disables pending submission and clears credentials after success", async () => {
  let finish!: (v: unknown) => void;
  vi.mocked(adminRequest).mockImplementation(
    () =>
      new Promise((resolve) => {
        finish = resolve;
      }),
  );
  render(<LoginForm locale="en" />);
  loginFill();
  await userEvent.click(screen.getByRole("button", { name: "Sign in" }));
  expect(screen.getByRole("button", { name: "Please wait…" })).toBeDisabled();
  finish({ signedIn: true });
  await waitFor(() =>
    expect(screen.getByLabelText("Password")).toHaveValue(""),
  );
  expect(adminRequest).toHaveBeenCalledOnce();
});
it("localizes session expiration and service failure", async () => {
  vi.mocked(adminRequest).mockRejectedValue(new AdminRequestError(503));
  render(<LoginForm locale="tr" notice="Oturumunuz sona erdi." />);
  fireEvent.change(screen.getByLabelText("Yönetici e-postası"), {
    target: { value: "test@example.invalid" },
  });
  fireEvent.change(screen.getByLabelText("Parola"), {
    target: { value: "secret" },
  });
  await userEvent.click(screen.getByRole("button", { name: "Giriş yap" }));
  expect(await screen.findByRole("alert")).toHaveTextContent(
    "Hizmete ulaşılamadı",
  );
  expect(screen.getByRole("status")).toHaveTextContent("Oturumunuz sona erdi");
});
it("project create form sends actual bilingual fields and publication controls", async () => {
  vi.mocked(adminRequest).mockResolvedValue({
    saved: true,
    refreshed: true,
    data: project,
  });
  render(
    <ContentManager
      locale="en"
      resource="projects"
      page={{ items: [], page: 1, pageSize: 25, totalCount: 0 }}
      categories={[category]}
    />,
  );
  await userEvent.click(screen.getByRole("button", { name: "New record" }));
  for (const [name, value] of [
    ["Title", "New project"],
    ["URL slug", "new-project"],
    ["Summary · English", "Summary"],
    ["Summary · Turkish", "Özet"],
    ["Description · English", "Description"],
    ["Description · Turkish", "Açıklama"],
  ])
    fireEvent.change(screen.getByLabelText(new RegExp("^" + name)), {
      target: { value },
    });
  await userEvent.selectOptions(
    screen.getByLabelText(/^Category/),
    category.id,
  );
  await userEvent.click(screen.getByLabelText("Published"));
  await userEvent.click(screen.getByRole("button", { name: "Create" }));
  await waitFor(() =>
    expect(adminRequest).toHaveBeenCalledWith(
      "projects",
      "POST",
      expect.objectContaining({
        data: expect.objectContaining({
          title: "New project",
          isPublished: true,
          summaryTr: "Özet",
        }),
      }),
    ),
  );
  expect(await screen.findByRole("status")).toHaveTextContent("saved");
});
it("project form renders and submits localized demo video url fields", async () => {
  vi.mocked(adminRequest).mockResolvedValue({
    saved: true,
    refreshed: true,
    data: project,
  });
  render(
    <ContentManager
      locale="en"
      resource="projects"
      page={{ items: [project], page: 1, pageSize: 25, totalCount: 1 }}
      categories={[category]}
    />,
  );
  await userEvent.click(screen.getByRole("button", { name: "Edit" }));
  fireEvent.change(screen.getByLabelText("Demo video URL (EN)"), {
    target: {
      value: "/media/projects/recomind/video/recomind-demo-final-en.mp4",
    },
  });
  fireEvent.change(screen.getByLabelText("Demo video URL (TR)"), {
    target: {
      value: "/media/projects/recomind/video/recomind-demo-final-tr.mp4",
    },
  });
  await userEvent.click(screen.getByRole("button", { name: "Save changes" }));
  await waitFor(() =>
    expect(adminRequest).toHaveBeenCalledWith(
      "projects/" + project.id,
      "PUT",
      expect.objectContaining({
        data: expect.objectContaining({
          demoVideoUrlEn:
            "/media/projects/recomind/video/recomind-demo-final-en.mp4",
          demoVideoUrlTr:
            "/media/projects/recomind/video/recomind-demo-final-tr.mp4",
        }),
      }),
    ),
  );
});
it("edit includes concurrency version and deletion requires a confirmation dialog", async () => {
  vi.mocked(adminRequest).mockResolvedValue({
    saved: true,
    refreshed: true,
    data: project,
  });
  render(
    <ContentManager
      locale="en"
      resource="projects"
      page={{ items: [project], page: 1, pageSize: 25, totalCount: 1 }}
      categories={[category]}
    />,
  );
  await userEvent.click(screen.getByRole("button", { name: "Edit" }));
  fireEvent.change(screen.getByLabelText(/^Title/), {
    target: { value: "Edited" },
  });
  await userEvent.click(screen.getByRole("button", { name: "Save changes" }));
  await waitFor(() =>
    expect(adminRequest).toHaveBeenCalledWith(
      "projects/" + project.id,
      "PUT",
      expect.objectContaining({ expectedUpdatedAt: project.updatedAt }),
    ),
  );
  await userEvent.click(screen.getByRole("button", { name: "Delete" }));
  const dialog = screen.getByRole("dialog");
  expect(adminRequest).toHaveBeenCalledTimes(1);
  await userEvent.click(within(dialog).getByRole("button", { name: "Cancel" }));
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  await userEvent.click(screen.getByRole("button", { name: "Delete" }));
  await userEvent.click(
    within(screen.getByRole("dialog")).getByRole("button", { name: "Delete" }),
  );
  await waitFor(() =>
    expect(adminRequest).toHaveBeenCalledWith(
      expect.stringContaining("?version="),
      "DELETE",
    ),
  );
});
it("partial save offers refresh without repeating the write", async () => {
  vi.mocked(adminRequest)
    .mockResolvedValueOnce({ saved: true, refreshed: false, data: project })
    .mockResolvedValueOnce({ refreshed: true });
  render(
    <ContentManager
      locale="en"
      resource="projects"
      initial={project}
      page={{ items: [project], page: 1, pageSize: 25, totalCount: 1 }}
      categories={[category]}
    />,
  );
  await userEvent.click(screen.getByRole("button", { name: "Edit" }));
  await userEvent.click(screen.getByRole("button", { name: "Save changes" }));
  await userEvent.click(
    await screen.findByRole("button", { name: "Retry public refresh" }),
  );
  await waitFor(() =>
    expect(adminRequest).toHaveBeenLastCalledWith("refresh", "POST"),
  );
  expect(adminRequest).toHaveBeenCalledTimes(2);
});
it.each(["experiences", "skills", "education"])(
  "renders real %s creation fields without seeded mock records",
  async (resource) => {
    render(
      <ContentManager
        locale="tr"
        resource={resource}
        page={{ items: [], page: 1, pageSize: 25, totalCount: 0 }}
        categories={[category]}
      />,
    );
    expect(screen.getByText("Henüz kayıt yok.")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Yeni kayıt" }));
    expect(screen.getByRole("button", { name: "Oluştur" })).toBeEnabled();
    expect(screen.getByLabelText("Yayında")).not.toBeChecked();
  },
);
it("validation failure retains edited data and highlights server-rejected field", async () => {
  vi.mocked(adminRequest).mockRejectedValue(
    new AdminRequestError(400, { title: ["invalid"] }),
  );
  render(
    <ContentManager
      locale="en"
      resource="projects"
      page={{ items: [project], page: 1, pageSize: 25, totalCount: 1 }}
      categories={[category]}
    />,
  );
  await userEvent.click(screen.getByRole("button", { name: "Edit" }));
  await userEvent.click(screen.getByRole("button", { name: "Save changes" }));
  expect(await screen.findByRole("alert")).toHaveTextContent("Check");
  expect(screen.getByLabelText(/^Title/)).toHaveAttribute(
    "aria-invalid",
    "true",
  );
  expect(screen.getByLabelText(/^Title/)).toHaveValue("Test project");
});
it("inbox exposes sender only inside protected management, marks read/unread and confirms deletion", async () => {
  vi.mocked(adminRequest).mockResolvedValue({ saved: true });
  const message = {
    id: project.id,
    name: "Test sender",
    email: "visitor@example.invalid",
    subject: "Test message",
    message: "Private message body",
    isRead: false,
    createdAt: "2026-01-01T00:00:00Z",
  };
  render(
    <Inbox
      locale="en"
      filter=""
      page={{ items: [message], page: 1, pageSize: 25, totalCount: 1 }}
    />,
  );
  await userEvent.click(screen.getByRole("button", { name: /Test message/ }));
  expect(screen.getByText("visitor@example.invalid")).toBeInTheDocument();
  await userEvent.click(screen.getByRole("button", { name: "Mark read" }));
  await userEvent.click(
    await screen.findByRole("button", { name: "Mark unread" }),
  );
  await waitFor(() =>
    expect(adminRequest).toHaveBeenLastCalledWith(
      "contact-messages/" + project.id,
      "PATCH",
      { isRead: false },
    ),
  );
  await userEvent.click(screen.getByRole("button", { name: "Delete" }));
  expect(screen.getByRole("dialog")).toBeInTheDocument();
  expect(adminRequest).toHaveBeenCalledTimes(2);
});
it("provides desktop and mobile localized navigation and actual logout action", async () => {
  vi.mocked(adminRequest).mockResolvedValue({ signedOut: true });
  render(
    <AdminShell locale="en">
      <p>Private content</p>
    </AdminShell>,
  );
  expect(
    screen.getAllByRole("navigation", {
      name: "Admin navigation",
      hidden: true,
    }),
  ).toHaveLength(2);
  expect(
    screen.getAllByRole("link", { name: "Projects", hidden: true })[0],
  ).toHaveAttribute("aria-current", "page");
  expect(screen.getByText("Private content")).toBeInTheDocument();
  await userEvent.click(screen.getByRole("button", { name: "Sign out" }));
  expect(adminRequest).toHaveBeenCalledWith("session", "DELETE");
});
