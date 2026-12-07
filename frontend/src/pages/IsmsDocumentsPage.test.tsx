import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import { api } from "../api/client";
import { IsmsDocumentsPage } from "./IsmsDocumentsPage";

vi.mock("../auth/useAuth", () => ({
  useAuth: () => ({
    user: {
      id: 1,
      email: "admin@example.test",
      firstName: "Alice",
      lastName: "Admin",
      roles: ["ROLE_ADMIN"],
      locale: "fr",
    },
  }),
}));
vi.mock("../i18n/InterfaceLocaleContext", () => ({
  useInterfaceLocale: () => "fr",
}));
vi.mock("../components/confirmation-context", () => ({
  useConfirmation: () => async () => true,
}));

const checklist = {
  items: [
    {
      key: "SCOPE",
      clause: "4.3",
      title: { fr: "Périmètre du SMSI", en: "ISMS scope" },
      state: "MISSING",
      documents: [],
    },
    {
      key: "POLICY",
      clause: "5.2",
      title: {
        fr: "Politique de sécurité de l’information",
        en: "Information security policy",
      },
      state: "APPROVED",
      documents: [{ id: 7, title: "Politique", status: "APPROVED" }],
    },
  ],
  summary: {
    total: 2,
    approved: 1,
    inProgress: 0,
    reviewOverdue: 0,
    missing: 1,
  },
};

const document = {
  id: 55,
  title: "Périmètre du SMSI",
  category: "Politique",
  status: "DRAFT",
  classification: "INTERNAL",
  visibility: "ORGANIZATION",
  content: "Organisation : Acme",
  excerpt: "Organisation : Acme",
  owner: {
    id: 1,
    email: "admin@example.test",
    firstName: "Alice",
    lastName: "Admin",
  },
  approval: {
    approvedBy: null,
    approvedAt: null,
    nextReviewAt: null,
    reviewOverdue: false,
  },
  currentVersion: 1,
  file: null,
  createdAt: "2026-12-07T10:00:00+00:00",
  updatedAt: "2026-12-07T10:00:00+00:00",
  permissions: { read: true, edit: true, manage: true },
  versions: [],
  acl: [],
  shares: [],
};

function renderPage() {
  render(
    <QueryClientProvider
      client={
        new QueryClient({ defaultOptions: { queries: { retry: false } } })
      }
    >
      <MemoryRouter>
        <IsmsDocumentsPage />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("IsmsDocumentsPage", () => {
  it("offers a template only for the missing required documents and opens the created draft", async () => {
    vi.spyOn(api, "get").mockImplementation(async (url: string) => {
      if (url === "/isms-documents/mandatory") return { data: checklist };
      if (url === "/isms-documents/55") return { data: document };
      return { data: [] };
    });
    const post = vi
      .spyOn(api, "post")
      .mockResolvedValue({ data: document, status: 201 });
    renderPage();

    const buttons = await screen.findAllByRole("button", {
      name: "Créer depuis un modèle",
    });
    expect(buttons).toHaveLength(1);
    fireEvent.click(buttons[0]);

    await waitFor(() =>
      expect(post).toHaveBeenCalledWith("/isms-documents/from-template", {
        key: "SCOPE",
      }),
    );
    expect(await screen.findByText("Version 1")).toBeInTheDocument();
  });

  it("opens the existing document when the template was already used", async () => {
    vi.spyOn(api, "get").mockImplementation(async (url: string) => {
      if (url === "/isms-documents/mandatory") return { data: checklist };
      if (url === "/isms-documents/55") return { data: document };
      return { data: [] };
    });
    vi.spyOn(api, "post").mockRejectedValue(
      Object.assign(new Error("conflict"), {
        isAxiosError: true,
        response: { status: 409, data: { id: 55 } },
      }),
    );
    renderPage();

    fireEvent.click(
      await screen.findByRole("button", { name: "Créer depuis un modèle" }),
    );

    expect(await screen.findByText("Version 1")).toBeInTheDocument();
  });
});
