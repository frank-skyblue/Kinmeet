import React, {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { CONNECTIONS_PAGE_SIZE } from "../../constants/connectionsPagination";
import { connectionsAPI, blockAPI } from "../../services/api";
import { getErrorMessage } from "../../utils/error";
import KinCard from "./KinCard";
import ReportUserModal from "../common/ReportUserModal";
import ConnectionsPaginationNav from "./ConnectionsPaginationNav";
import type { Connection } from "../../types";
import { primaryActionClass } from "../../constants/ui";

const PAGE_PARAM = "page";
const SCROLL_STORAGE_KEY = "kinmeet:connections:kins:scroll";

type ScrollRestoreRecord = {
  locationKey: string;
  scrollTop: number;
};

const parsePageParam = (value: string | null): number => {
  if (!value) return 1;
  const parsed = Number.parseInt(value, 10);
  if (!Number.isFinite(parsed) || parsed < 1) return 1;
  return parsed;
};

const readScrollRestore = (): ScrollRestoreRecord | null => {
  try {
    const raw = sessionStorage.getItem(SCROLL_STORAGE_KEY);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") return null;
    const record = parsed as Record<string, unknown>;
    if (
      typeof record.locationKey !== "string" ||
      typeof record.scrollTop !== "number" ||
      !Number.isFinite(record.scrollTop)
    ) {
      return null;
    }
    return {
      locationKey: record.locationKey,
      scrollTop: record.scrollTop,
    };
  } catch {
    return null;
  }
};

const writeScrollRestore = (record: ScrollRestoreRecord): void => {
  try {
    sessionStorage.setItem(SCROLL_STORAGE_KEY, JSON.stringify(record));
  } catch {
    // Ignore storage failures; navigation must still work.
  }
};

const clearScrollRestore = (): void => {
  try {
    sessionStorage.removeItem(SCROLL_STORAGE_KEY);
  } catch {
    // Ignore storage failures.
  }
};

export type ConnectionsListProps = {
  /** When true, used inside ConnectionsHub: no page chrome, no outer padding/bg. */
  embedded?: boolean;
};

const ConnectionsList: React.FC<ConnectionsListProps> = ({
  embedded = false,
}) => {
  const [connections, setConnections] = useState<Connection[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState("");
  const [removingUserId, setRemovingUserId] = useState<string | null>(null);
  const [blockingUserId, setBlockingUserId] = useState<string | null>(null);
  const [reportTarget, setReportTarget] = useState<{
    userId: string;
    name: string;
  } | null>(null);
  const [searchParams, setSearchParams] = useSearchParams();
  const location = useLocation();
  const navigate = useNavigate();
  const listScrollRef = useRef<HTMLDivElement>(null);
  // Claim the history entry before page correction can replace its location key.
  const [scrollToRestore, setScrollToRestore] = useState<number | null>(() => {
    const record = readScrollRestore();
    return record?.locationKey === location.key ? record.scrollTop : null;
  });

  const rawPageParam = searchParams.get(PAGE_PARAM);
  const currentPage = parsePageParam(rawPageParam);

  useEffect(() => {
    void loadConnections();
  }, []);

  const totalPages = Math.max(
    1,
    Math.ceil(connections.length / CONNECTIONS_PAGE_SIZE),
  );

  const replacePageParam = useCallback(
    (page: number) => {
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          if (page <= 1) {
            next.delete(PAGE_PARAM);
          } else {
            next.set(PAGE_PARAM, String(page));
          }
          return next;
        },
        { replace: true },
      );
    },
    [setSearchParams],
  );

  useEffect(() => {
    if (isLoading) return;

    const desiredPage = Math.min(currentPage, totalPages);
    const desiredRaw = desiredPage <= 1 ? null : String(desiredPage);
    if (rawPageParam === desiredRaw) return;

    replacePageParam(desiredPage);
  }, [isLoading, currentPage, totalPages, rawPageParam, replacePageParam]);

  const paginatedConnections = useMemo(() => {
    const start = (currentPage - 1) * CONNECTIONS_PAGE_SIZE;
    return connections.slice(start, start + CONNECTIONS_PAGE_SIZE);
  }, [connections, currentPage]);

  useLayoutEffect(() => {
    if (isLoading || scrollToRestore === null) return;
    const finalPage = Math.min(currentPage, totalPages);
    if (rawPageParam !== (finalPage <= 1 ? null : String(finalPage))) return;

    const container = listScrollRef.current;
    if (container) {
      const maxScroll = Math.max(0, container.scrollHeight - container.clientHeight);
      container.scrollTop = Math.min(Math.max(0, scrollToRestore), maxScroll);
    }
    clearScrollRestore();
    setScrollToRestore(null);
  }, [isLoading, currentPage, totalPages, rawPageParam, scrollToRestore]);

  const loadConnections = async () => {
    try {
      setIsLoading(true);
      const response = await connectionsAPI.getConnections();
      if (response.success) {
        setConnections(response.connections);
      }
    } catch (err: unknown) {
      setError("Failed to load kins");
      console.error(err);
    } finally {
      setIsLoading(false);
    }
  };

  const handlePagePrevious = () => {
    replacePageParam(Math.max(1, currentPage - 1));
  };

  const handlePageNext = () => {
    replacePageParam(Math.min(totalPages, currentPage + 1));
  };

  const handleOpenChat = (connectionId: string) => {
    navigate(`/chat/${connectionId}`);
  };

  const handleSaveListScroll = () => {
    writeScrollRestore({
      locationKey: location.key,
      scrollTop: listScrollRef.current?.scrollTop ?? 0,
    });
  };

  const handleRemoveConnectionClick = async (
    otherUserId: string,
    displayName: string,
  ) => {
    const ok = window.confirm(
      `Remove ${displayName} as a kin? You can send them a new Meet request later from Discover.`,
    );
    if (!ok) return;

    setRemovingUserId(otherUserId);
    setError("");
    try {
      await connectionsAPI.removeConnection(otherUserId);
      setConnections((prev) => prev.filter((c) => c._id !== otherUserId));
    } catch (err: unknown) {
      setError(getErrorMessage(err, "Could not remove connection"));
    } finally {
      setRemovingUserId(null);
    }
  };

  const handleBlockConnectionsClick = async (
    otherUserId: string,
    displayName: string,
  ) => {
    const ok = window.confirm(
      `Block ${displayName}? They'll be removed from your kins and won't be able to message you or see you in Discover. Your conversation will be hidden. You can unblock them in Settings & Privacy, but you won't be reconnected.`,
    );
    if (!ok) return;
    setBlockingUserId(otherUserId);
    setError("");
    try {
      await blockAPI.blockUser(otherUserId);
      setConnections((prev) => prev.filter((c) => c._id !== otherUserId));
    } catch (err: unknown) {
      setError(getErrorMessage(err, "Could not block connection"));
    } finally {
      setBlockingUserId(null);
    }
  };

  if (isLoading) {
    return (
      <div
        className={
          embedded
            ? "flex min-h-48 flex-1 flex-col items-center justify-center"
            : "flex min-h-0 flex-1 items-center justify-center bg-canvas px-4 py-4"
        }
      >
        <div className="text-center">
          <div className="animate-spin rounded-full h-16 w-16 border-b-2 border-kin-coral mx-auto mb-4"></div>
          <p className="text-foreground font-inter">Loading kins...</p>
        </div>
      </div>
    );
  }

  const outerClass = embedded
    ? "flex min-h-0 min-w-0 flex-1 flex-col"
    : "flex min-h-0 flex-1 flex-col bg-canvas px-4 py-4";

  return (
    <div className={outerClass}>
      <div className="mx-auto flex w-full max-w-4xl min-h-0 flex-1 flex-col">
        <div
          className={`mx-auto w-full max-w-[40rem] shrink-0 px-1 sm:px-3 ${embedded ? "mb-2" : "mb-3"}`}
        >
          {embedded ? (
            <h2 className="sr-only">My kins</h2>
          ) : (
            <h1 className="mb-0.5 font-montserrat text-sm font-semibold text-foreground">
              My Kins
            </h1>
          )}
          <p className="text-xs text-muted font-inter">
            {connections.length} {connections.length === 1 ? "kin" : "kins"}
          </p>
        </div>

        {error && (
          <div className="mb-3 shrink-0 rounded-kin border border-kin-coral-200 bg-kin-coral-50 px-3 py-2 font-inter text-sm text-kin-coral-700">
            {error}
          </div>
        )}

        {connections.length === 0 ? (
          <div className="flex flex-1 flex-col items-center justify-center py-8 text-center">
            <div className="mb-4 text-5xl">🤝</div>
            <h2 className="mb-2 font-montserrat text-xl font-bold text-foreground">
              No Kins Yet
            </h2>
            <p className="mb-6 text-sm text-muted font-inter">
              Start discovering people from your homeland and send Meet
              requests!
            </p>
            <button
              type="button"
              onClick={() => navigate("/discover")}
              className={`${primaryActionClass} px-6 py-3 rounded-kin-sm font-semibold font-montserrat shadow-kin-soft hover:shadow-kin-medium transition`}
            >
              Discover People
            </button>
          </div>
        ) : (
          <div className="flex min-h-0 flex-1 flex-col">
            <div
              ref={listScrollRef}
              data-testid="connections-list-scroll"
              className="min-h-0 flex-1 overflow-y-auto"
            >
              <ul
                className="mx-auto flex w-full max-w-[40rem] flex-col gap-2.5 px-1 py-2 sm:px-3"
                role="list"
              >
                {paginatedConnections.map((connection) => {
                  const fullName = `${connection.firstName} ${connection.lastName}`;
                  const isRemoving = removingUserId === connection._id;
                  const isBlocking = blockingUserId === connection._id;
                  return (
                    <li key={connection._id}>
                      <KinCard
                        connection={connection}
                        onOpenProfile={handleSaveListScroll}
                        onMessage={() => handleOpenChat(connection._id)}
                        menuItems={[
                          {
                            label: isRemoving ? "Removing…" : "Remove Kin",
                            onSelect: () =>
                              void handleRemoveConnectionClick(
                                connection._id,
                                fullName,
                              ),
                            variant: "destructive",
                            disabled: isRemoving,
                          },
                          {
                            label: "Report",
                            onSelect: () =>
                              setReportTarget({
                                userId: connection._id,
                                name: fullName,
                              }),
                            variant: "destructive",
                          },
                          {
                            label: isBlocking ? "Blocking…" : "Block",
                            onSelect: () =>
                              void handleBlockConnectionsClick(
                                connection._id,
                                fullName,
                              ),
                            variant: "destructive",
                            disabled: isBlocking,
                          },
                        ]}
                      />
                    </li>
                  );
                })}
              </ul>
            </div>
            <ConnectionsPaginationNav
              currentPage={currentPage}
              totalPages={totalPages}
              onPrevious={handlePagePrevious}
              onNext={handlePageNext}
              ariaLabel="Connections pagination"
            />
          </div>
        )}
      </div>
      {reportTarget && (
        <ReportUserModal
          isOpen
          userId={reportTarget.userId}
          displayName={reportTarget.name}
          onClose={() => setReportTarget(null)}
          onBlocked={() =>
            setConnections((prev) =>
              prev.filter((c) => c._id !== reportTarget.userId),
            )
          }
        />
      )}
    </div>
  );
};

export default ConnectionsList;
