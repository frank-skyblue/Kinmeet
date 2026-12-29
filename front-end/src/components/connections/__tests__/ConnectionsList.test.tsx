import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import ConnectionsList from "../ConnectionsList";

const mockConnections = [
  {
    _id: "conn-1",
    username: "marie",
    firstName: "Marie",
    lastName: "Dupont",
    homeCountry: "France",
    currentProvince: "Ontario",
    currentCountry: "Canada",
    languages: ["French", "English"],
    interests: ["Cooking", "Hiking"],
    lookingFor: ["Friendship"],
  },
];

const baseMockConnection = {
  username: "kin",
  lastName: "Test",
  homeCountry: "France",
  currentProvince: "Ontario",
  currentCountry: "Canada",
  languages: ["French"],
  interests: ["Cooking"],
  lookingFor: ["Friendship"] as string[],
};

const buildMockConnections = (count: number) =>
  Array.from({ length: count }, (_, i) => ({
    ...baseMockConnection,
    _id: `conn-${i + 1}`,
    username: `kin${i + 1}`,
    firstName: `Kin${i + 1}`,
  }));

vi.mock("../../../services/api", () => ({
  connectionsAPI: {
    getConnections: vi.fn(),
    removeConnection: vi.fn(),
  },
  blockAPI: {
    blockUser: vi.fn(),
  },
  getPhotoUrl: (p: string) => p,
}));

const mockNavigate = vi.fn();
vi.mock("react-router-dom", async () => {
  const actual =
    await vi.importActual<typeof import("react-router-dom")>(
      "react-router-dom",
    );
  return { ...actual, useNavigate: () => mockNavigate };
});

import { connectionsAPI } from "../../../services/api";
import { render } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";

const LocationProbe = () => {
  const location = useLocation();
  return <div data-testid="location-search">{location.search}</div>;
};

const renderList = (initialEntry = "/connections") =>
  render(
    <MemoryRouter initialEntries={[initialEntry]}>
      <Routes>
        <Route
          path="/connections"
          element={
            <>
              <LocationProbe />
              <ConnectionsList />
            </>
          }
        />
        <Route
          path="/profile/:username"
          element={<h1>Profile page</h1>}
        />
      </Routes>
    </MemoryRouter>,
  );

describe("ConnectionsList", () => {
  beforeEach(() => {
    mockNavigate.mockClear();
    sessionStorage.clear();
    vi.mocked(connectionsAPI.getConnections).mockResolvedValue({
      success: true,
      connections: mockConnections,
    });
    vi.mocked(connectionsAPI.removeConnection).mockResolvedValue({
      success: true,
    });
  });

  afterEach(() => {
    sessionStorage.clear();
  });

  it("renders connections with full names", async () => {
    renderList();
    await waitFor(() => {
      expect(screen.getByText("Marie Dupont")).toBeInTheDocument();
    });
    expect(screen.getByText("1 kin")).toBeInTheDocument();
  });

  it("shows empty state when no connections", async () => {
    vi.mocked(connectionsAPI.getConnections).mockResolvedValue({
      success: true,
      connections: [],
    });
    renderList();
    await waitFor(() => {
      expect(screen.getByText("No Kins Yet")).toBeInTheDocument();
    });
  });

  it("renders every language chip and omits empty language rows", async () => {
    vi.mocked(connectionsAPI.getConnections).mockResolvedValue({
      success: true,
      connections: [
        {
          ...mockConnections[0],
          languages: ["Spanish", "English", "Portuguese", "French"],
        },
        {
          ...mockConnections[0],
          _id: "conn-2",
          firstName: "No",
          lastName: "Langs",
          languages: [],
        },
      ],
    });
    renderList();

    await waitFor(() => {
      expect(screen.getByText("Marie Dupont")).toBeInTheDocument();
    });

    expect(screen.getByText("Spanish")).toBeInTheDocument();
    expect(screen.getByText("English")).toBeInTheDocument();
    expect(screen.getByText("Portuguese")).toBeInTheDocument();
    expect(screen.getByText("French")).toBeInTheDocument();
    expect(screen.queryByText("+2")).not.toBeInTheDocument();
    expect(screen.queryByText("From France")).not.toBeInTheDocument();

    const noLangCard = screen
      .getByRole("link", { name: /view no langs's profile/i })
      .closest("article");
    expect(noLangCard).not.toBeNull();
    expect(
      within(noLangCard as HTMLElement).queryByRole("list"),
    ).not.toBeInTheDocument();
  });

  it("renders photo when present and initials when missing", async () => {
    vi.mocked(connectionsAPI.getConnections).mockResolvedValue({
      success: true,
      connections: [
        {
          ...mockConnections[0],
          photo: "/photos/marie.jpg",
        },
        {
          ...mockConnections[0],
          _id: "conn-2",
          firstName: "Alex",
          lastName: "Ng",
          photo: undefined,
        },
      ],
    });
    renderList();

    await waitFor(() => {
      expect(screen.getByText("Marie Dupont")).toBeInTheDocument();
    });

    expect(document.querySelector('img[src="/photos/marie.jpg"]')).not.toBeNull();
    expect(screen.getByText("AN")).toBeInTheDocument();
  });

  it("falls back to initials when a photo fails to load", async () => {
    vi.mocked(connectionsAPI.getConnections).mockResolvedValue({
      success: true,
      connections: [
        {
          ...mockConnections[0],
          photo: "/photos/unavailable.jpg",
        },
      ],
    });
    renderList();

    const photo = await waitFor(() => {
      const image = document.querySelector(
        'img[src="/photos/unavailable.jpg"]',
      );
      expect(image).not.toBeNull();
      return image as HTMLImageElement;
    });
    fireEvent.error(photo);

    expect(
      document.querySelector('img[src="/photos/unavailable.jpg"]'),
    ).toBeNull();
    expect(screen.getByText("MD")).toBeInTheDocument();
  });

  it("opens the profile from the card overlay link", async () => {
    const user = userEvent.setup();
    renderList();
    await waitFor(() =>
      expect(screen.getByText("Marie Dupont")).toBeInTheDocument(),
    );

    const profileLink = screen.getByRole("link", { name: /view marie dupont's profile/i });
    expect(profileLink).toHaveAttribute("href", "/profile/marie");
    await user.click(profileLink);

    expect(await screen.findByRole("heading", { name: "Profile page" })).toBeInTheDocument();
  });

  it("navigates to chat on Message click without opening the profile", async () => {
    const user = userEvent.setup();
    renderList();
    await waitFor(() =>
      expect(screen.getByText("Marie Dupont")).toBeInTheDocument(),
    );

    await user.click(
      screen.getByRole("button", { name: /^message marie dupont$/i }),
    );
    expect(mockNavigate).toHaveBeenCalledWith("/chat/conn-1");
    expect(screen.queryByRole("heading", { name: "Profile page" })).not.toBeInTheDocument();
  });

  it("keeps ActionMenu actions from opening the profile", async () => {
    const user = userEvent.setup();
    const confirmSpy = vi.spyOn(window, "confirm").mockReturnValue(false);
    renderList();
    await waitFor(() =>
      expect(screen.getByText("Marie Dupont")).toBeInTheDocument(),
    );

    await user.click(
      screen.getByRole("button", { name: /more actions for marie dupont/i }),
    );
    expect(screen.getByRole("menu")).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Profile page" })).not.toBeInTheDocument();

    await user.click(screen.getByRole("menuitem", { name: /remove kin/i }));
    expect(screen.queryByRole("heading", { name: "Profile page" })).not.toBeInTheDocument();
    confirmSpy.mockRestore();
  });

  it("calls removeConnection and removes the row when confirmed", async () => {
    const user = userEvent.setup();
    const confirmSpy = vi.spyOn(window, "confirm").mockReturnValue(true);
    renderList();
    await waitFor(() =>
      expect(screen.getByText("Marie Dupont")).toBeInTheDocument(),
    );

    await user.click(
      screen.getByRole("button", { name: /more actions for marie dupont/i }),
    );
    await user.click(screen.getByRole("menuitem", { name: /remove kin/i }));

    await waitFor(() =>
      expect(connectionsAPI.removeConnection).toHaveBeenCalledWith("conn-1"),
    );
    expect(screen.queryByText("Marie Dupont")).not.toBeInTheDocument();
    confirmSpy.mockRestore();
  });

  it("does not show pagination when at most 5 connections", async () => {
    vi.mocked(connectionsAPI.getConnections).mockResolvedValue({
      success: true,
      connections: buildMockConnections(5),
    });
    renderList();
    await waitFor(() => {
      expect(
        screen.getByRole("heading", { name: /Kin1 Test/i, level: 2 }),
      ).toBeInTheDocument();
    });
    expect(
      screen.queryByRole("navigation", { name: /connections pagination/i }),
    ).not.toBeInTheDocument();
  });

  it("paginates 6 connections and updates the page query with replace semantics", async () => {
    const user = userEvent.setup();
    vi.mocked(connectionsAPI.getConnections).mockResolvedValue({
      success: true,
      connections: buildMockConnections(6),
    });
    renderList();
    await waitFor(() => {
      expect(
        screen.getByRole("heading", { name: /Kin1 Test/i, level: 2 }),
      ).toBeInTheDocument();
    });
    expect(
      screen.getByRole("heading", { name: /Kin5 Test/i, level: 2 }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("heading", { name: /Kin6 Test/i, level: 2 }),
    ).not.toBeInTheDocument();
    const pagination = screen.getByRole("navigation", {
      name: /connections pagination/i,
    });
    expect(pagination).toHaveTextContent("1/2");
    expect(screen.getByTestId("location-search")).toHaveTextContent("");

    await user.click(screen.getByRole("button", { name: /^next page$/i }));
    expect(
      screen.getByRole("heading", { name: /Kin6 Test/i, level: 2 }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("heading", { name: /Kin1 Test/i, level: 2 }),
    ).not.toBeInTheDocument();
    expect(pagination).toHaveTextContent("2/2");
    expect(screen.getByTestId("location-search")).toHaveTextContent("?page=2");

    await user.click(screen.getByRole("button", { name: /^previous page$/i }));
    expect(
      screen.getByRole("heading", { name: /Kin1 Test/i, level: 2 }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("heading", { name: /Kin6 Test/i, level: 2 }),
    ).not.toBeInTheDocument();
    expect(screen.getByTestId("location-search")).toHaveTextContent("");
  });

  it("initializes from page query and clamps out-of-range values", async () => {
    vi.mocked(connectionsAPI.getConnections).mockResolvedValue({
      success: true,
      connections: buildMockConnections(6),
    });
    renderList("/connections?page=99");

    await waitFor(() => {
      expect(
        screen.getByRole("heading", { name: /Kin6 Test/i, level: 2 }),
      ).toBeInTheDocument();
    });
    expect(
      screen.queryByRole("heading", { name: /Kin1 Test/i, level: 2 }),
    ).not.toBeInTheDocument();
    await waitFor(() => {
      expect(screen.getByTestId("location-search")).toHaveTextContent("?page=2");
    });
  });

  it("does not call removeConnection when confirm is cancelled", async () => {
    const user = userEvent.setup();
    const confirmSpy = vi.spyOn(window, "confirm").mockReturnValue(false);
    renderList();
    await waitFor(() =>
      expect(screen.getByText("Marie Dupont")).toBeInTheDocument(),
    );

    await user.click(
      screen.getByRole("button", { name: /more actions for marie dupont/i }),
    );
    await user.click(screen.getByRole("menuitem", { name: /remove kin/i }));

    expect(connectionsAPI.removeConnection).not.toHaveBeenCalled();
    expect(screen.getByText("Marie Dupont")).toBeInTheDocument();
    confirmSpy.mockRestore();
  });
});
