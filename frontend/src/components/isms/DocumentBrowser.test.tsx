import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { IsmsDocument } from "../../api/types";
import { DocumentBrowser } from "./DocumentBrowser";

const make = (id: number, extra: Partial<IsmsDocument> = {}): IsmsDocument => ({
  id,
  title: `Document ${id}`,
  category: "Politique",
  status: "DRAFT",
  classification: "INTERNAL",
  visibility: "ORGANIZATION",
  excerpt: "",
  owner: {
    id: 1,
    email: "a@example.test",
    firstName: "Alice",
    lastName: "Martin",
  },
  approval: {
    approvedBy: null,
    approvedAt: null,
    nextReviewAt: null,
    reviewOverdue: false,
  },
  currentVersion: 1,
  file: null,
  createdAt: "2026-12-01T10:00:00+00:00",
  updatedAt: `2026-12-0${(id % 9) + 1}T10:00:00+00:00`,
  permissions: { read: true, edit: true, manage: true },
  ...extra,
});

const documents = [
  make(1, { title: "Politique de sécurité", status: "APPROVED" }),
  make(2, { title: "Procédure de sauvegarde", category: "Procédure" }),
  make(3, {
    title: "Registre des incidents",
    category: "Registre",
    owner: {
      id: 2,
      email: "b@example.test",
      firstName: "Bob",
      lastName: "Durand",
    },
  }),
];

function renderBrowser(
  extra: Partial<Parameters<typeof DocumentBrowser>[0]> = {},
) {
  const props = {
    documents,
    loading: false,
    userId: 1,
    locale: "fr" as const,
    category: null,
    onCategoryChange: vi.fn(),
    onOpen: vi.fn(),
    onEdit: vi.fn(),
    collaborators: [
      { id: 1, firstName: "Alice", lastName: "Martin" },
      { id: 2, firstName: "Bob", lastName: "Durand" },
    ],
    onBulk: vi.fn().mockResolvedValue(undefined),
    ...extra,
  };
  render(<DocumentBrowser {...props} />);
  return props;
}

describe("DocumentBrowser", () => {
  beforeEach(() => localStorage.clear());
  afterEach(cleanup);

  it("lists categories with their counts and reports the chosen one", () => {
    const props = renderBrowser();
    const sidebar = screen.getByRole("list", { name: "Catégories" });
    expect(
      within(sidebar).getByText("Toutes les catégories"),
    ).toBeInTheDocument();
    expect(within(sidebar).getByText("Procédure")).toBeInTheDocument();
    fireEvent.click(within(sidebar).getByText("Registre"));
    expect(props.onCategoryChange).toHaveBeenCalledWith("Registre");
  });

  it("filters by the category given by the address and offers to reset", () => {
    renderBrowser({ category: "Procédure" });
    expect(
      screen.getByText("Procédure de sauvegarde", { selector: "h6" }),
    ).toBeInTheDocument();
    expect(
      screen.queryByText("Politique de sécurité", { selector: "h6" }),
    ).not.toBeInTheDocument();
    expect(
      screen.getByText(/1 document\(s\) dans « Procédure »/),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /Réinitialiser les filtres \(1\)/ }),
    ).toBeInTheDocument();
  });

  it("searches without regard to accents", () => {
    renderBrowser();
    fireEvent.change(screen.getByLabelText("Rechercher"), {
      target: { value: "securite" },
    });
    expect(
      screen.getByText("Politique de sécurité", { selector: "h6" }),
    ).toBeInTheDocument();
    expect(
      screen.queryByText("Registre des incidents", { selector: "h6" }),
    ).not.toBeInTheDocument();
  });

  it("narrows to my documents and tells when nothing matches", () => {
    renderBrowser();
    fireEvent.click(screen.getByLabelText("Mes documents"));
    expect(
      screen.queryByText("Registre des incidents", { selector: "h6" }),
    ).not.toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Rechercher"), {
      target: { value: "inexistant" },
    });
    expect(
      screen.getByText("Aucun document ne correspond à ces critères."),
    ).toBeInTheDocument();
  });

  it("switches to the list view and remembers it", () => {
    renderBrowser();
    fireEvent.click(screen.getByRole("button", { name: "Affichage en liste" }));
    expect(
      screen.getByRole("table", { name: "Documents" }),
    ).toBeInTheDocument();
    expect(localStorage.getItem("riskpilot.isms.view")).toBe("list");
    cleanup();
    renderBrowser();
    expect(
      screen.getByRole("table", { name: "Documents" }),
    ).toBeInTheDocument();
  });

  it("opens and edits a document from the list view", () => {
    const props = renderBrowser();
    fireEvent.click(screen.getByRole("button", { name: "Affichage en liste" }));
    fireEvent.click(
      screen.getByRole("button", { name: "Politique de sécurité" }),
    );
    expect(props.onOpen).toHaveBeenCalledWith(documents[0]);
    fireEvent.click(
      screen.getByRole("button", { name: "Modifier Registre des incidents" }),
    );
    expect(props.onEdit).toHaveBeenCalledWith(documents[2]);
  });

  it("paginates large collections", () => {
    const many = Array.from({ length: 30 }, (_, index) => make(index + 10));
    renderBrowser({ documents: many });
    expect(screen.getAllByRole("heading", { level: 6 })).toHaveLength(12);
    fireEvent.click(screen.getByRole("button", { name: "Go to page 3" }));
    expect(screen.getAllByRole("heading", { level: 6 })).toHaveLength(6);
  });

  it("runs bulk actions on the selected documents and clears the selection", async () => {
    const props = renderBrowser();
    expect(
      screen.queryByRole("toolbar", { name: "Actions groupées" }),
    ).not.toBeInTheDocument();
    fireEvent.click(
      screen.getByLabelText("Sélectionner Politique de sécurité"),
    );
    fireEvent.click(
      screen.getByLabelText("Sélectionner Registre des incidents"),
    );
    expect(
      screen.getByText("2 document(s) sélectionné(s)"),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Archiver" }));
    await waitFor(() =>
      expect(props.onBulk).toHaveBeenCalledWith("ARCHIVE", null, [1, 3]),
    );
    await waitFor(() =>
      expect(
        screen.queryByRole("toolbar", { name: "Actions groupées" }),
      ).not.toBeInTheDocument(),
    );
  });

  it("sends the selected drafts to review and offers to export the selection", async () => {
    const props = renderBrowser();
    fireEvent.click(
      screen.getByLabelText("Sélectionner Politique de sécurité"),
    );
    expect(
      screen.getByRole("button", { name: "Exporter la sélection" }),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Envoyer en revue" }));
    await waitFor(() =>
      expect(props.onBulk).toHaveBeenCalledWith("REVIEW", null, [1]),
    );
  });

  it("changes the category of the selection through a dialog", async () => {
    const props = renderBrowser();
    fireEvent.click(
      screen.getByLabelText("Sélectionner Procédure de sauvegarde"),
    );
    fireEvent.click(
      screen.getByRole("button", { name: "Changer de catégorie" }),
    );
    const apply = screen.getByRole("button", { name: "Appliquer" });
    expect(apply).toBeDisabled();
    fireEvent.change(screen.getByLabelText("Catégorie"), {
      target: { value: "  Preuves " },
    });
    fireEvent.click(apply);
    await waitFor(() =>
      expect(props.onBulk).toHaveBeenCalledWith("CATEGORY", "Preuves", [2]),
    );
  });

  it("changes the classification from a menu", async () => {
    const props = renderBrowser();
    fireEvent.click(
      screen.getByLabelText("Sélectionner Politique de sécurité"),
    );
    fireEvent.click(
      screen.getByRole("button", { name: "Changer de classification" }),
    );
    fireEvent.click(await screen.findByRole("menuitem", { name: "Restreint" }));
    await waitFor(() =>
      expect(props.onBulk).toHaveBeenCalledWith(
        "CLASSIFICATION",
        "RESTRICTED",
        [1],
      ),
    );
  });

  it("selects a whole page in the list view and drops the selection when a filter changes", () => {
    renderBrowser();
    fireEvent.click(screen.getByRole("button", { name: "Affichage en liste" }));
    fireEvent.click(screen.getByLabelText("Sélectionner la page"));
    expect(
      screen.getByText("3 document(s) sélectionné(s)"),
    ).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Rechercher"), {
      target: { value: "sauvegarde" },
    });
    expect(
      screen.queryByRole("toolbar", { name: "Actions groupées" }),
    ).not.toBeInTheDocument();
  });
});
