import { StrictMode } from "react";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import {
  MemoryRouter,
  Route,
  Routes,
  useNavigate,
  useLocation,
} from "react-router-dom";
import ConnectionsHub from "../ConnectionsHub";

vi.mock("../../../contexts/connectionRequestsContext", () => ({
  useConnectionRequests: () => ({
    pendingRequestCount: 2,
    refetchConnectionRequests: vi.fn(),
  }),
}));

vi.mock("../../../services/api", () => ({
  connectionsAPI: {
    getConnections: vi.fn(),
    getConnectionRequests: vi.fn(),
    acceptRequest: vi.fn(),
    ignoreRequest: vi.fn(),
    removeConnection: vi.fn(),
  },
  blockAPI: {
    blockUser: vi.fn(),
  },
  getPhotoUrl: (p: string) => p,
}));

import { connectionsAPI } from "../../../services/api";

const baseConnection = {
  username: "kin",
  lastName: "Test",
  homeCountry: "France",
  currentProvince: "Ontario",
  currentCountry: "Canada",
  languages: ["French", "English", "Spanish"],
  interests: ["Cooking"],
  lookingFor: ["Friendship"] as string[],
};

const buildConnections = (count: number) =>
  Array.from({ length: count }, (_, i) => ({
    ...baseConnection,
    _id: `conn-${i + 1}`,
    username: `kin${i + 1}`,
    firstName: `Kin${i + 1}`,
  }));

const ProfileStub = () => {
  const navigate = useNavigate();
  return (
    <div>
      <button type="button" aria-label="Back" onClick={() => navigate(-1)}>
        Back
      </button>
      <h1>Profile stub</h1>
    </div>
  );
};

const DiscoverStub = () => {
  const navigate = useNavigate();
  return (
    <div>
      <h1>Discover stub</h1>
      <button type="button" onClick={() => navigate("/connections")}>
        Open kins
      </button>
    </div>
  );
};

const LocationProbe = () => (
  <output data-testid="search">{useLocation().search}</output>
);

const renderHub = (initialEntry = "/connections") =>
  render(
    <MemoryRouter initialEntries={[initialEntry]}>
      <LocationProbe />
      <Routes>
        <Route path="/connections" element={<ConnectionsHub />} />
        <Route path="/profile/:username" element={<ProfileStub />} />
        <Route path="/discover" element={<DiscoverStub />} />
      </Routes>
    </MemoryRouter>,
  );

const prepareScrollContainer = (scrollTop: number) => {
  const container = screen.getByTestId("connections-list-scroll");
  container.scrollTop = scrollTop;
  return container;
};

describe("ConnectionsHub", () => {
  beforeEach(() => {
    sessionStorage.clear();
    vi.spyOn(HTMLElement.prototype, "scrollHeight", "get").mockReturnValue(900);
    vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockReturnValue(300);
    window.matchMedia = vi.fn((query: string) => ({
      matches: false,
      media: query,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
      onchange: null,
    })) as unknown as typeof window.matchMedia;
    vi.mocked(connectionsAPI.getConnections).mockResolvedValue({
      success: true,
      connections: [],
    });
    vi.mocked(connectionsAPI.getConnectionRequests).mockResolvedValue({
      success: true,
      requests: [],
    });
  });

  afterEach(() => {
    sessionStorage.clear();
  });

  it("defaults to My kins tab and loads kins", async () => {
    renderHub();
    const kinsTab = screen.getByRole("tab", { name: /^my kins$/i });
    expect(kinsTab).toHaveAttribute("aria-selected", "true");
    await waitFor(() => {
      expect(screen.getByText("No Kins Yet")).toBeInTheDocument();
    });
    expect(connectionsAPI.getConnections).toHaveBeenCalled();
  });

  it("shows Requests tab with pending count from context", async () => {
    renderHub();
    await waitFor(() => {
      expect(connectionsAPI.getConnections).toHaveBeenCalled();
    });
    const requestsTab = screen.getByRole("tab", { name: /requests/i });
    expect(requestsTab).toHaveTextContent("2");
  });

  it("opens requests panel when URL has tab=requests", async () => {
    renderHub("/connections?tab=requests");
    await waitFor(() => {
      expect(screen.getByText("No Pending Requests")).toBeInTheDocument();
    });
    expect(screen.getByRole("tab", { name: /requests/i })).toHaveAttribute(
      "aria-selected",
      "true",
    );
    expect(connectionsAPI.getConnectionRequests).toHaveBeenCalled();
  });

  it("treats invalid tab query as My kins", async () => {
    renderHub("/connections?tab=nope");
    await waitFor(() => {
      expect(screen.getByText("No Kins Yet")).toBeInTheDocument();
    });
    expect(screen.getByRole("tab", { name: /^my kins$/i })).toHaveAttribute(
      "aria-selected",
      "true",
    );
  });

  it("switches to requests when Requests tab is clicked and clears page", async () => {
    const user = userEvent.setup();
    vi.mocked(connectionsAPI.getConnections).mockResolvedValue({
      success: true,
      connections: buildConnections(6),
    });
    renderHub("/connections?page=2");
    await waitFor(() => {
      expect(
        screen.getByRole("heading", { name: /Kin6 Test/i, level: 2 }),
      ).toBeInTheDocument();
    });

    await user.click(screen.getByRole("tab", { name: /requests/i }));

    await waitFor(() => {
      expect(screen.getByText("No Pending Requests")).toBeInTheDocument();
    });
    expect(screen.getByRole("tab", { name: /requests/i })).toHaveAttribute(
      "aria-selected",
      "true",
    );
    expect(screen.getByTestId("search")).toHaveTextContent("?tab=requests");
  });

  it("restores page and list scroll after a profile round trip with delayed reload", async () => {
    const user = userEvent.setup();
    const connections = buildConnections(6);
    let resolveSecondLoad:
      | ((value: { success: true; connections: typeof connections }) => void)
      | null = null;

    vi.mocked(connectionsAPI.getConnections)
      .mockResolvedValueOnce({
        success: true,
        connections,
      })
      .mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            resolveSecondLoad = resolve;
          }),
      );

    renderHub("/connections?page=2");

    await waitFor(() => {
      expect(
        screen.getByRole("heading", { name: /Kin6 Test/i, level: 2 }),
      ).toBeInTheDocument();
    });

    prepareScrollContainer(180);

    await user.click(
      screen.getByRole("link", { name: /view kin6 test's profile/i }),
    );
    expect(
      await screen.findByRole("heading", { name: "Profile stub" }),
    ).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /^back$/i }));

    expect(await screen.findByText("Loading kins...")).toBeInTheDocument();
    expect(resolveSecondLoad).not.toBeNull();

    await act(async () => {
      resolveSecondLoad?.({ success: true, connections });
    });

    await waitFor(() => {
      expect(
        screen.getByRole("heading", { name: /Kin6 Test/i, level: 2 }),
      ).toBeInTheDocument();
    });

    await waitFor(() => {
      expect(screen.getByTestId("connections-list-scroll").scrollTop).toBe(180);
    });
  });

  it("does not restore an old scroll record when My Kins is opened from another entry", async () => {
    const user = userEvent.setup();
    const connections = buildConnections(6);

    vi.mocked(connectionsAPI.getConnections).mockResolvedValue({
      success: true,
      connections,
    });

    sessionStorage.setItem(
      "kinmeet:connections:kins:scroll",
      JSON.stringify({ locationKey: "stale-key", scrollTop: 220 }),
    );

    render(
      <MemoryRouter initialEntries={["/discover"]}>
        <Routes>
          <Route path="/connections" element={<ConnectionsHub />} />
          <Route path="/profile/:username" element={<ProfileStub />} />
          <Route path="/discover" element={<DiscoverStub />} />
        </Routes>
      </MemoryRouter>,
    );

    // Start from Discover, then open My Kins as a fresh history entry.
    expect(screen.getByRole("heading", { name: "Discover stub" })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /open kins/i }));

    await waitFor(() => {
      expect(
        screen.getByRole("heading", { name: /Kin1 Test/i, level: 2 }),
      ).toBeInTheDocument();
    });

    const container = prepareScrollContainer(0);
    await waitFor(() => {
      expect(container.scrollTop).toBe(0);
    });
    expect(sessionStorage.getItem("kinmeet:connections:kins:scroll")).toContain(
      "stale-key",
    );
  });

  it("clamps the restored page when the list shrinks after returning", async () => {
    const user = userEvent.setup();
    const fullList = buildConnections(6);
    const shrunkList = buildConnections(3);

    vi.mocked(connectionsAPI.getConnections)
      .mockResolvedValueOnce({
        success: true,
        connections: fullList,
      })
      .mockResolvedValueOnce({
        success: true,
        connections: shrunkList,
      });

    renderHub("/connections?page=2");

    await waitFor(() => {
      expect(
        screen.getByRole("heading", { name: /Kin6 Test/i, level: 2 }),
      ).toBeInTheDocument();
    });

    await user.click(
      screen.getByRole("link", { name: /view kin6 test's profile/i }),
    );
    expect(
      await screen.findByRole("heading", { name: "Profile stub" }),
    ).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /^back$/i }));

    await waitFor(() => {
      expect(
        screen.getByRole("heading", { name: /Kin1 Test/i, level: 2 }),
      ).toBeInTheDocument();
    });
    expect(
      screen.queryByRole("navigation", { name: /connections pagination/i }),
    ).not.toBeInTheDocument();
  });

  it.each([
    { height: 900, expected: 180 },
    { height: 400, expected: 100 },
    { height: 300, expected: 0 },
  ])("restores and clamps scroll to $expected after the page is corrected", async ({ height, expected }) => {
    vi.mocked(connectionsAPI.getConnections)
      .mockResolvedValueOnce({ success: true, connections: buildConnections(13) })
      .mockResolvedValueOnce({ success: true, connections: buildConnections(10) });
    renderHub("/connections?page=3&source=test");
    const link = await screen.findByRole("link", {
      name: /view kin11 test's profile/i,
    });
    prepareScrollContainer(180);
    await userEvent.click(link);
    vi.spyOn(HTMLElement.prototype, "scrollHeight", "get").mockReturnValue(height);
    await userEvent.click(screen.getByRole("button", { name: /^back$/i }));
    await screen.findByRole("link", { name: /view kin6 test's profile/i });
    await waitFor(() => {
      expect(screen.getByTestId("search")).toHaveTextContent("?page=2&source=test");
      expect(screen.getByTestId("connections-list-scroll").scrollTop).toBe(expected);
      expect(sessionStorage.getItem("kinmeet:connections:kins:scroll")).toBeNull();
    });
  });

  it("consumes the matching scroll record in StrictMode even with no scrollable space", async () => {
    vi.mocked(connectionsAPI.getConnections).mockResolvedValue({
      success: true,
      connections: buildConnections(3),
    });
    vi.spyOn(HTMLElement.prototype, "scrollHeight", "get").mockReturnValue(300);
    sessionStorage.setItem(
      "kinmeet:connections:kins:scroll",
      JSON.stringify({ locationKey: "default", scrollTop: 180 }),
    );
    render(
      <StrictMode>
        <MemoryRouter><ConnectionsHub /></MemoryRouter>
      </StrictMode>,
    );
    await screen.findByRole("link", { name: /view kin1 test's profile/i });
    expect(screen.getByTestId("connections-list-scroll").scrollTop).toBe(0);
    expect(sessionStorage.getItem("kinmeet:connections:kins:scroll")).toBeNull();
  });
});
