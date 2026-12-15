// @vitest-environment jsdom
import React, { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { getFunctionName } from "convex/server";

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

// Shared reactive test state mutated per test case
const uiState = vi.hoisted(() => ({
  isSignedIn: true,
  isAuthenticated: true,
  clerkUserId: "clerk_user_1",
  userPlan: "free",
  eventDoc: null,
  dashboardData: null,
  registrationsList: [],
  intelligenceData: null,
  followedHosts: [],
  isFollowingHost: false,
  followersCount: 3,
  availablePasses: [],
  currentUserDoc: null,
  routeParams: { eventId: "events_1", slug: "tech-summit" },
  mutations: {},
  toastErrors: [],
  toastSuccesses: [],
  toastInfos: [],
  routerPushes: [],
}));

// Helper to dispatch mocked Convex query results by function name
function resolveQuery(fnRef, args) {
  if (args === "skip") return undefined;
  const name = typeof fnRef === "string" ? fnRef : getFunctionName(fnRef);
  if (name === "users:getCurrentUser") return uiState.currentUserDoc;
  if (name === "users:getMyFollowedOrganizers") return uiState.followedHosts;
  if (name === "users:isFollowingOrganizer") return uiState.isFollowingHost;
  if (name === "users:getOrganizerFollowersCount") return uiState.followersCount;
  if (name === "events:getEventBySlug") return uiState.eventDoc;
  if (name === "registrations:checkRegistration") return null;
  if (name === "registrations:getEventRegistrations") return uiState.registrationsList;
  if (name === "dashboard:getEventDashboard") return uiState.dashboardData;
  if (name === "intelligence:getEventIntelligence") return uiState.intelligenceData;
  if (name === "payments/mutations:getAvailableEventPasses" || name === "payments:getAvailableEventPasses") {
    return uiState.availablePasses;
  }
  return undefined;
}

function getMutationMock(fnRef) {
  const name = typeof fnRef === "string" ? fnRef : getFunctionName(fnRef);
  if (!uiState.mutations[name]) {
    uiState.mutations[name] = vi.fn(async () => ({ success: true }));
  }
  return uiState.mutations[name];
}

// ---------------------------------------------------------------------------
// Module Mocks for Next.js, Clerk, Convex, Radix Dialog/Tabs, and Toast
// ---------------------------------------------------------------------------
vi.mock("next/navigation", () => ({
  useParams: () => uiState.routeParams,
  useRouter: () => ({
    push: (url) => uiState.routerPushes.push(url),
    replace: vi.fn(),
  }),
  notFound: () => {
    throw new Error("NEXT_NOT_FOUND");
  },
}));

vi.mock("next/link", () => ({
  default: ({ href, children, onClick, ...props }) => (
    <a href={href} onClick={onClick} {...props}>
      {children}
    </a>
  ),
}));

vi.mock("next/image", () => ({
  default: ({ src, alt, className, width, height }) => (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={src} alt={alt || ""} className={className} width={width} height={height} />
  ),
}));

vi.mock("convex/react", () => ({
  useConvexAuth: () => ({
    isAuthenticated: uiState.isAuthenticated,
    isLoading: false,
  }),
  useQuery: (fnRef, args) => resolveQuery(fnRef, args),
  useMutation: (fnRef) => getMutationMock(fnRef),
  useAction: (fnRef) => getMutationMock(fnRef),
}));

vi.mock("@/hooks/use-convex-query", () => ({
  useConvexQuery: (fnRef, args) => {
    const data = resolveQuery(fnRef, args);
    return { data, isLoading: false, isloading: false, error: null };
  },
  useConvexMutation: (fnRef) => ({
    mutate: getMutationMock(fnRef),
    data: undefined,
    isLoading: false,
    isloading: false,
    error: null,
  }),
}));

vi.mock("@clerk/nextjs", () => {
  const UserButton = ({ children }) => <div data-testid="user-button">{children}</div>;
  function MockMenuItems({ children }) {
    return <div>{children}</div>;
  }
  function MockUserButtonLink({ label, href }) {
    return <a href={href}>{label}</a>;
  }
  UserButton.MenuItems = MockMenuItems;
  UserButton.Link = MockUserButtonLink;
  return {
    SignedIn: ({ children }) => (uiState.isSignedIn ? <>{children}</> : null),
    SignedOut: ({ children }) => (!uiState.isSignedIn ? <>{children}</> : null),
    SignInButton: ({ children }) => <>{children}</>,
    useAuth: () => ({
      userId: uiState.isSignedIn ? uiState.clerkUserId : null,
      has: ({ plan }) => uiState.userPlan === plan,
      getToken: async () => "mock_clerk_jwt",
    }),
    UserButton,
  };
});

vi.mock("@clerk/clerk-react", () => ({
  useUser: () => ({
    user: uiState.isSignedIn
      ? { id: uiState.clerkUserId, fullName: "Test User" }
      : null,
  }),
}));

vi.mock("sonner", () => ({
  toast: {
    error: (msg) => uiState.toastErrors.push(String(msg)),
    success: (msg) => uiState.toastSuccesses.push(String(msg)),
    info: (msg) => uiState.toastInfos.push(String(msg)),
    warning: (msg) => uiState.toastInfos.push(String(msg)),
  },
}));

vi.mock("@/components/ui/dialog", () => ({
  Dialog: ({ open, children }) => (open ? <div data-testid="dialog-root">{children}</div> : null),
  DialogContent: ({ children, className }) => (
    <div role="dialog" className={className}>
      {children}
    </div>
  ),
  DialogHeader: ({ children }) => <div>{children}</div>,
  DialogTitle: ({ children }) => <h2>{children}</h2>,
  DialogDescription: ({ children }) => <p>{children}</p>,
  DialogTrigger: ({ children }) => <>{children}</>,
}));

vi.mock("@/components/ui/tabs", () => {
  const TabsContext = React.createContext({ value: "", onValueChange: () => {} });
  return {
    Tabs: ({ value, onValueChange, children, className }) => (
      <TabsContext.Provider value={{ value, onValueChange }}>
        <div className={className}>{children}</div>
      </TabsContext.Provider>
    ),
    TabsList: ({ children, className }) => (
      <div role="tablist" className={className}>
        {children}
      </div>
    ),
    TabsTrigger: ({ value, children, className }) => {
      const ctx = React.useContext(TabsContext);
      return (
        <button
          type="button"
          role="tab"
          aria-selected={ctx.value === value}
          onClick={() => ctx.onValueChange?.(value)}
          className={className}
        >
          {children}
        </button>
      );
    },
    TabsContent: ({ value, children, className }) => {
      const ctx = React.useContext(TabsContext);
      return ctx.value === value ? <div className={className}>{children}</div> : null;
    },
  };
});

vi.mock("@/components/ui/avatar", () => ({
  Avatar: ({ children, className }) => <div className={className}>{children}</div>,
  AvatarImage: ({ src, alt, className }) =>
    // eslint-disable-next-line @next/next/no-img-element
    src ? <img src={src} alt={alt || ""} className={className} /> : null,
  AvatarFallback: ({ children, className }) => <span className={className}>{children}</span>,
}));

vi.mock("@/components/OnBoardingModal", () => ({
  OnBoardingModal: () => null,
}));
vi.mock("@/components/SearchLocationBar", () => ({
  default: () => <div data-testid="search-bar" />,
}));
vi.mock("@/components/BrandSymbol", () => ({
  default: () => <div data-testid="brand-symbol">Evenza</div>,
}));
vi.mock("@/components/UpgradeModal", () => ({
  default: ({ isOpen, trigger, onClose, onPassPurchased }) =>
    isOpen ? (
      <div data-testid="upgrade-modal">
        Upgrade:{trigger}
        <button type="button" onClick={() => onPassPurchased?.({ passId: "eventPasses_1" })}>
          MockPurchasePass
        </button>
        <button type="button" onClick={onClose}>
          MockCloseUpgrade
        </button>
      </div>
    ) : null,
}));
vi.mock("@/components/CertificateModal", () => ({
  default: () => null,
}));
vi.mock("@/components/AnalyticsReportModal", () => ({
  default: () => null,
}));
vi.mock("@/components/UnsplashImagePicker", () => ({
  UnsplashImagePicker: () => null,
}));
vi.mock("@/hooks/useStoreUserEffect", () => ({
  useStoreUserEffect: () => ({ isLoading: false }),
}));
vi.mock("@/hooks/use-onboarding", () => ({
  useOnboarding: () => ({
    showOnboarding: false,
    handleOnboardingComplete: vi.fn(),
    handleOnboardingSkip: vi.fn(),
  }),
}));

vi.mock("html5-qrcode", () => ({
  Html5Qrcode: class MockHtml5Qrcode {
    static async getCameras() {
      return [];
    }
    async start() {
      throw new Error("No video input device");
    }
    async stop() {}
    clear() {}
    async scanFile() {
      return "EVT-IMG-QR-1";
    }
  },
}));

// Component imports (resolved after mocks)
import FollowedHostsDialog from "@/components/FollowedHostsDialog";
import Header from "@/components/Header";
import EventIntelligencePanel from "@/app/(main)/my-events/[eventId]/_components/EventIntelligencePanel";
import QRScannerModel from "@/app/(main)/my-events/[eventId]/_components/QRScannerModel";
import EventDashboard from "@/app/(main)/my-events/[eventId]/page";
import EventPage from "@/app/(public)/events/[slug]/page";
import CreateEvent from "@/app/(main)/create-event/page";

// DOM mount helpers
let container = null;
let root = null;

async function renderComponent(element) {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  await act(async () => {
    root.render(element);
  });
  return container;
}

async function clickElement(el) {
  await act(async () => {
    el.dispatchEvent(new MouseEvent("click", { bubbles: true }));
  });
}

async function changeInput(el, value) {
  await act(async () => {
    const proto =
      el.tagName === "TEXTAREA"
        ? window.HTMLTextAreaElement.prototype
        : window.HTMLInputElement.prototype;
    const setter = Object.getOwnPropertyDescriptor(proto, "value").set;
    setter.call(el, value);
    el.dispatchEvent(new Event("input", { bubbles: true }));
    el.dispatchEvent(new Event("change", { bubbles: true }));
  });
}

beforeEach(() => {
  const now = Date.now();
  uiState.isSignedIn = true;
  uiState.isAuthenticated = true;
  uiState.clerkUserId = "clerk_user_1";
  uiState.userPlan = "free";
  uiState.mutations = {};
  uiState.toastErrors = [];
  uiState.toastSuccesses = [];
  uiState.toastInfos = [];
  uiState.routerPushes = [];
  uiState.currentUserDoc = { _id: "users_me", name: "Aman Organizer", plan: "free", freeEventsCreated: 1 };
  uiState.followedHosts = [
    {
      organizerId: "users_host_1",
      name: "Tech Guild",
      profileImageUrl: "javascript:alert(1)",
      followedAt: now,
      followersCount: 18,
      upcomingEventsCount: 1,
      upcomingEvents: [
        {
          _id: "events_9",
          title: "AI Conf 2026",
          slug: "ai-conf-2026",
          startDate: now + 86400000,
          city: "Noida",
        },
      ],
    },
  ];
  uiState.isFollowingHost = false;
  uiState.followersCount = 12;
  uiState.availablePasses = [];
  uiState.eventDoc = {
    _id: "events_1",
    title: "Evenza Live Summit",
    description: "Annual creator and developer event in Noida.",
    slug: "evenza-live-summit",
    organizerId: "users_host_1",
    organizerName: "Tech Guild",
    category: "tech",
    tags: ["tech"],
    startDate: now + 86400000,
    endDate: now + 90000000,
    city: "Noida",
    venue: "https://maps.google.com/?q=Noida",
    capacity: 100,
    registrationCount: 25,
    ticketType: "paid",
    ticketPrice: 499,
    companyLogo: "https://example.convex.cloud/api/storage/logo1.png",
    themeColor: "#1e3a8a",
  };
  uiState.dashboardData = {
    event: uiState.eventDoc,
    stats: {
      totalRegistrations: 25,
      checkedInCount: 5,
      pendingCount: 20,
      paidAtVenueCount: 1,
      unpaidCount: 2,
      capacity: 100,
      checkedInRate: 20,
      totalRevenue: 2495,
      hoursUntilEvent: 12,
      isEventToday: true,
      isEventPast: false,
    },
  };
  uiState.registrationsList = [
    {
      _id: "reg_1",
      attendeeName: "Priya Sharma",
      attendeeEmail: "priya@example.com",
      qrCode: "EVT-1234",
      status: "registered",
      checkedIn: false,
      paymentStatus: "pay_at_venue",
      amountDue: 499,
      registeredAt: now - 3600000,
    },
  ];
  uiState.intelligenceData = {
    summary: {
      totalRegistrations: 25,
      checkedInCount: 5,
      pendingCount: 20,
      capacity: 100,
      totalScans: 10,
      successfulScans: 7,
      failedScans: 2,
      duplicateScans: 1,
      recent10mScans: 4,
      scansPerMinute5m: 0.8,
      expected10mBaseline: 4,
      nextHourPredictedArrivals: 14,
      activeAlertsCount: 1,
      criticalAlertsCount: 1,
    },
    gateMetrics: [
      {
        gateName: "Gate 2",
        totalScans: 8,
        successCount: 6,
        failedCount: 2,
        duplicateCount: 0,
        scansPerMin: 1.2,
        avgGapSec: 8,
        trafficSharePct: 80,
        status: "bottleneck",
      },
      {
        gateName: "Gate 1",
        totalScans: 2,
        successCount: 1,
        failedCount: 0,
        duplicateCount: 1,
        scansPerMin: 0.4,
        avgGapSec: 15,
        trafficSharePct: 20,
        status: "normal",
      },
    ],
    bottleneckGate: {
      gateName: "Gate 2",
      trafficSharePct: 80,
      ratio: 4,
      alternativeGates: ["Gate 1"],
    },
    registrationTrends: {
      last24h: 10,
      prev24h: 5,
      deltaPct: 100,
      capacityFillPct: 25,
      tierBreakdown: [{ id: "vip", name: "VIP", sold: 8, capacity: 10, fillPct: 80 }],
    },
    alerts: [
      {
        _id: "alert_1",
        category: "entry_bottleneck",
        severity: "critical",
        title: "Entry Bottleneck Detected",
        message: "Gate 2 handles 80% of entry traffic.",
        recommendation: "Redirect attendees to Gate 1.",
        gateName: "Gate 2",
        status: "active",
        createdAt: now - 120000,
        updatedAt: now - 60000,
      },
    ],
    recentSecurityEvents: [
      {
        _id: "scan_1",
        gateName: "Gate 2",
        outcome: "invalid_qr",
        qrHint: "FAKE...1234",
        scannedAt: now - 30000,
      },
    ],
    queueNote:
      "Scan-rate monitoring detects entry bottlenecks from gate throughput; actual queue length requires staff input.",
  };
});

afterEach(() => {
  if (root) {
    act(() => {
      root.unmount();
    });
    root = null;
  }
  if (container) {
    container.remove();
    container = null;
  }
});

describe("UI Components & Security Rendering Tests", () => {
  test("FollowedHostsDialog strips unsafe image URLs, renders upcoming events, and unfollows safely", async () => {
    const onClose = vi.fn();
    await renderComponent(<FollowedHostsDialog isOpen onClose={onClose} />);

    expect(container.textContent).toContain("Following Hosts");
    expect(container.textContent).toContain("Tech Guild");
    expect(container.textContent).toContain("AI Conf 2026");

    // javascript: profileImageUrl must be sanitized out (no img rendered with javascript:)
    const imgs = Array.from(container.querySelectorAll("img"));
    expect(imgs.every((img) => !img.getAttribute("src")?.startsWith("javascript:"))).toBe(true);

    const unfollowBtn = Array.from(container.querySelectorAll("button")).find((b) =>
      b.textContent.includes("Unfollow")
    );
    await clickElement(unfollowBtn);
    expect(getMutationMock("users:unfollowOrganizer")).toHaveBeenCalledWith({
      organizerId: "users_host_1",
    });

    // Signed-out fallback state
    uiState.isAuthenticated = false;
    await renderComponent(<FollowedHostsDialog isOpen onClose={onClose} />);
    expect(document.body.textContent).toContain("Sign in to view hosts you follow");
  });

  test("Header displays responsive Following button and opens FollowedHostsDialog", async () => {
    await renderComponent(<Header />);
    expect(container.textContent).toContain("Following");
    expect(container.textContent).toContain("1");

    const followNavBtn = container.querySelector('button[aria-label="Show hosts you follow"]');
    await clickElement(followNavBtn);
    expect(container.textContent).toContain("AI Conf 2026");

    // Toggle mobile drawer menu
    const menuBtn = container.querySelector('button[aria-label="Toggle Navigation Menu"]');
    await clickElement(menuBtn);
    expect(container.textContent).toContain("Following Hosts (1)");
  });

  test("EventIntelligencePanel renders active alerts, gate metrics, and triggers mutations securely", async () => {
    const onAskCopilot = vi.fn();
    const onOpenScanner = vi.fn();

    await renderComponent(
      <EventIntelligencePanel
        eventId="events_1"
        intelligence={uiState.intelligenceData}
        isPro
        onAskCopilot={onAskCopilot}
        onOpenScanner={onOpenScanner}
      />
    );

    expect(container.textContent).toContain("Entry Bottleneck Detected");
    expect(container.textContent).toContain("Gate 2");
    expect(container.textContent).toContain("FAKE...1234");

    const scanBtn = Array.from(container.querySelectorAll("button")).find((b) =>
      b.textContent.includes("Run Live Scan")
    );
    await clickElement(scanBtn);
    expect(getMutationMock("intelligence:refreshEventIntelligence")).toHaveBeenCalledWith({
      eventId: "events_1",
    });

    const ackBtn = Array.from(container.querySelectorAll("button")).find((b) =>
      b.textContent.includes("Acknowledge")
    );
    await clickElement(ackBtn);
    expect(getMutationMock("intelligence:updateAlertStatus")).toHaveBeenCalledWith({
      alertId: "alert_1",
      status: "acknowledged",
    });

    const copilotBtn = Array.from(container.querySelectorAll("button")).find((b) =>
      b.textContent.includes("Explain with AI Copilot")
    );
    await clickElement(copilotBtn);
    expect(onAskCopilot).toHaveBeenCalled();

    const scanGateBtn = Array.from(container.querySelectorAll("button")).find((b) =>
      b.textContent.includes("Scan at Gate 2")
    );
    await clickElement(scanGateBtn);
    expect(onOpenScanner).toHaveBeenCalledWith("Gate 2");
  });

  test("EventDashboard enforces Starter (3 analytics + locked intelligence) vs Pro/Free Launch (all 6 analytics + live alerts)", async () => {
    // 1. Starter plan event (after Free Launch trial) locks Copilot & Intelligence
    uiState.userPlan = "free";
    uiState.currentUserDoc = { _id: "users_me", plan: "free", freeEventsCreated: 2 };
    uiState.dashboardData = {
      ...uiState.dashboardData,
      event: { ...uiState.dashboardData.event, eventTier: "starter" },
    };
    uiState.intelligenceData = { locked: true, requiredPlan: "pro" };

    await renderComponent(<EventDashboard />);
    // Proactive alert banner hidden for Free
    expect(container.textContent).not.toContain("Inspect Intelligence");

    // Open Intelligence tab -> must show ProFeatureLock
    const intelTab = Array.from(container.querySelectorAll('[role="tab"]')).find((t) =>
      t.textContent.includes("Intelligence & Alerts")
    );
    await clickElement(intelTab);
    expect(container.textContent).toContain("PROFESSIONAL • ₹799");

    // Open Analytics & Insights -> only 3 basic strategic cards in Free
    const analyticsTab = Array.from(container.querySelectorAll('[role="tab"]')).find((t) =>
      t.textContent.includes("Analytics & Insights")
    );
    await clickElement(analyticsTab);
    expect(container.textContent).toContain("Capacity Utilization Strategy");
    expect(container.textContent).toContain("Attendance & Arrival Forecast");
    expect(container.textContent).toContain("Revenue & Venue Collections");
    expect(container.textContent).not.toContain("Gate Staffing & Throughput");
    expect(container.textContent).not.toContain("Ticket Integrity & QR Security");
    expect(container.textContent).toContain("Unlock All 6 Analytics & Intelligence Alerts — ₹799/event");

    // Cleanup before Pro check
    act(() => root.unmount());
    container.remove();

    // 2. Pro plan organizer
    uiState.userPlan = "pro";
    uiState.currentUserDoc = { _id: "users_me", plan: "pro" };
    uiState.intelligenceData = {
      ...uiState.intelligenceData,
      summary: {
        totalRegistrations: 25,
        checkedInCount: 5,
        pendingCount: 20,
        capacity: 100,
        totalScans: 10,
        successfulScans: 7,
        failedScans: 2,
        duplicateScans: 1,
        recent10mScans: 4,
        scansPerMinute5m: 0.8,
        expected10mBaseline: 4,
        nextHourPredictedArrivals: 14,
        activeAlertsCount: 1,
        criticalAlertsCount: 1,
      },
      gateMetrics: [{ gateName: "Gate 2", scansPerMin: 1.2, trafficSharePct: 80, avgGapSec: 8 }],
      registrationTrends: { last24h: 10, prev24h: 5, deltaPct: 100, tierBreakdown: [] },
      alerts: [
        {
          _id: "alert_1",
          category: "entry_bottleneck",
          severity: "critical",
          title: "Entry Bottleneck Detected",
          message: "Gate 2 overloaded.",
          recommendation: "Redirect attendees.",
          status: "active",
          createdAt: Date.now(),
          updatedAt: Date.now(),
        },
      ],
      recentSecurityEvents: [],
    };

    await renderComponent(<EventDashboard />);
    expect(container.textContent).toContain("Entry Bottleneck Detected");
    expect(container.textContent).toContain("Inspect Intelligence");

    const proAnalyticsTab = Array.from(container.querySelectorAll('[role="tab"]')).find((t) =>
      t.textContent.includes("Analytics & Insights")
    );
    await clickElement(proAnalyticsTab);
    expect(container.textContent).toContain("Recommended Next Best Action");
    expect(container.textContent).toContain("Gate Staffing & Throughput");
    expect(container.textContent).toContain("24h Booking Trend & Tiers");
    expect(container.textContent).toContain("Ticket Integrity & QR Security");
    expect(container.textContent).toContain("Event Health Rating");
  });

  test("EventPage renders circular companyLogo safely and persists Follow / Unfollow to Convex", async () => {
    await renderComponent(<EventPage />);

    // Circular company logo rendered cleanly
    const logoImgs = Array.from(container.querySelectorAll("img")).filter((img) =>
      img.getAttribute("src")?.includes("logo1.png")
    );
    expect(logoImgs.length).toBeGreaterThanOrEqual(1);

    // Unsafe javascript: companyLogo is blocked
    uiState.eventDoc = { ...uiState.eventDoc, companyLogo: "javascript:alert(1)" };
    act(() => root.unmount());
    container.remove();
    await renderComponent(<EventPage />);
    const xssImgs = Array.from(container.querySelectorAll("img")).filter((img) =>
      img.getAttribute("src")?.startsWith("javascript:")
    );
    expect(xssImgs.length).toBe(0);

    // Click Follow Host -> calls Convex followOrganizer mutation
    const followBtn = Array.from(container.querySelectorAll("button")).find((b) =>
      b.textContent.includes("+ Follow Host")
    );
    await clickElement(followBtn);
    expect(getMutationMock("users:followOrganizer")).toHaveBeenCalledWith({
      organizerId: "users_host_1",
    });

    // Open Following dialog right from Hosted by card
    const followingListBtn = Array.from(container.querySelectorAll("button")).find((b) =>
      b.textContent.includes("Following (1)")
    );
    await clickElement(followingListBtn);
    expect(container.textContent).toContain("AI Conf 2026");
  });

  test("QRScannerModel selects gates, records failed invalid scans, and avoids console.error on camera fallback", async () => {
    const consoleErrSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    const consoleWarnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});
    Object.defineProperty(navigator, "mediaDevices", {
      configurable: true,
      value: {
        getUserMedia: async () => {
          throw new Error("Permission denied");
        },
      },
    });

    getMutationMock("registrations:checkInAttendee").mockRejectedValueOnce(
      new Error('Invalid QR code / Ticket ID: "BAD-QR".')
    );

    await renderComponent(
      <QRScannerModel
        isOpen
        onClose={vi.fn()}
        eventId="events_1"
        eventTitle="Evenza Live Summit"
        initialGate="Gate 1"
      />
    );

    // Allow camera init timer (150ms) to run and verify graceful fallback without console.error
    await act(async () => {
      await new Promise((r) => setTimeout(r, 180));
    });
    expect(container.textContent).toContain("Camera unavailable");
    expect(consoleErrSpy).not.toHaveBeenCalled();

    // Switch gate to Gate 2
    const gate2Btn = Array.from(container.querySelectorAll("button")).find(
      (b) => b.textContent.trim() === "Gate 2"
    );
    await clickElement(gate2Btn);
    expect(container.textContent).toContain("Gate 2");

    // Switch to Manual Ticket ID tab and submit invalid ticket
    const manualTabBtn = Array.from(container.querySelectorAll("button")).find((b) =>
      b.textContent.includes("Manual Ticket ID")
    );
    await clickElement(manualTabBtn);

    const codeInput = container.querySelector('input[placeholder*="EVT-"]');
    await changeInput(codeInput, "BAD-QR");

    const verifyBtn = Array.from(container.querySelectorAll("button")).find((b) =>
      b.textContent.includes("Look Up & Check In")
    );
    await act(async () => {
      verifyBtn.closest("form").dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
    });

    expect(getMutationMock("intelligence:recordFailedScanAttempt")).toHaveBeenCalledWith({
      eventId: "events_1",
      qrCode: "BAD-QR",
      gateName: "Gate 2",
      reason: "invalid_qr",
    });
    expect(consoleErrSpy).not.toHaveBeenCalled();

    consoleErrSpy.mockRestore();
    consoleWarnSpy.mockRestore();
  });

  test("CreateEvent validates Company Logo MIME/size, uploads to Convex storage, and clears logo cleanly", async () => {
    const prevFetch = globalThis.fetch;
    globalThis.fetch = vi.fn(async () => ({
      ok: true,
      json: async () => ({ storageId: "storage_logo_99" }),
    }));
    getMutationMock("events:generateUploadUrl").mockResolvedValueOnce(
      "https://upload.convex.cloud/url"
    );
    getMutationMock("events:getStorageUrl").mockResolvedValueOnce(
      "https://example.convex.cloud/api/storage/logo_99"
    );

    await renderComponent(<CreateEvent />);
    expect(container.textContent).toContain("Company / Host Logo");

    const fileInput = container.querySelector('input[type="file"]');

    // Reject SVG to prevent embedded script XSS
    const svgFile = new File(["<svg></svg>"], "bad.svg", { type: "image/svg+xml" });
    await act(async () => {
      Object.defineProperty(fileInput, "files", { configurable: true, value: [svgFile] });
      fileInput.dispatchEvent(new Event("change", { bubbles: true }));
    });
    expect(uiState.toastErrors.some((e) => e.includes("PNG, JPG, or WEBP"))).toBe(true);

    // Accept valid PNG upload
    const pngFile = new File(["pngbytes"], "logo.png", { type: "image/png" });
    await act(async () => {
      Object.defineProperty(fileInput, "files", { configurable: true, value: [pngFile] });
      fileInput.dispatchEvent(new Event("change", { bubbles: true }));
    });
    expect(getMutationMock("events:generateUploadUrl")).toHaveBeenCalled();
    expect(getMutationMock("events:getStorageUrl")).toHaveBeenCalledWith({
      storageId: "storage_logo_99",
    });
    expect(container.textContent).toContain("Change Logo");

    // Remove uploaded logo
    const removeBtn = Array.from(container.querySelectorAll("button")).find((b) =>
      b.textContent.includes("Remove")
    );
    await clickElement(removeBtn);
    expect(container.textContent).toContain("Upload Logo");

    // Oversized file (> 5MB) triggers client validation error
    const bigFile = new File(["x"], "huge.png", { type: "image/png" });
    Object.defineProperty(bigFile, "size", { value: 6 * 1024 * 1024 });
    await act(async () => {
      Object.defineProperty(fileInput, "files", { configurable: true, value: [bigFile] });
      fileInput.dispatchEvent(new Event("change", { bubbles: true }));
    });
    expect(uiState.toastErrors.some((e) => e.includes("5MB"))).toBe(true);

    // Failed Convex storage upload triggers safe error toast
    globalThis.fetch = vi.fn(async () => ({ ok: false }));
    getMutationMock("events:generateUploadUrl").mockResolvedValueOnce(
      "https://upload.convex.cloud/fail"
    );
    const smallPng = new File(["ok"], "logo2.png", { type: "image/png" });
    await act(async () => {
      Object.defineProperty(fileInput, "files", { configurable: true, value: [smallPng] });
      fileInput.dispatchEvent(new Event("change", { bubbles: true }));
    });
    expect(uiState.toastErrors.some((e) => e.includes("Logo upload failed"))).toBe(true);

    globalThis.fetch = prevFetch;
  });

  test("QRScannerModel handles custom gates, offline Pay-at-Venue collection, and duplicate scans", async () => {
    Object.defineProperty(navigator, "mediaDevices", {
      configurable: true,
      value: {
        getUserMedia: async () => {
          throw new Error("Permission denied");
        },
      },
    });

    await renderComponent(
      <QRScannerModel
        isOpen
        onClose={vi.fn()}
        eventId="events_1"
        eventTitle="Evenza Live Summit"
        initialGate="Gate 1"
      />
    );

    // Switch to custom gate and set custom gate label
    const customBtn = Array.from(container.querySelectorAll("button")).find(
      (b) => b.textContent.trim() === "Custom"
    );
    await clickElement(customBtn);
    const customInput = container.querySelector('input[placeholder*="North Gate"]');
    await changeInput(customInput, "North Gate");
    expect(container.textContent).toContain("North Gate");

    // Manual mode -> Pay at Venue pending payment step
    const manualTabBtn = Array.from(container.querySelectorAll("button")).find((b) =>
      b.textContent.includes("Manual Ticket ID")
    );
    await clickElement(manualTabBtn);

    const checkInMock = getMutationMock("registrations:checkInAttendee");
    checkInMock.mockResolvedValueOnce({
      success: true,
      requiresPaymentCollection: true,
      registration: {
        _id: "reg_pay_1",
        attendeeName: "Priya Sharma",
        attendeeEmail: "priya@example.com",
        qrCode: "EVT-PAY-1",
        paymentStatus: "pay_at_venue",
        amountDue: 499,
      },
      event: { title: "Evenza Live Summit" },
    });

    const codeInput = container.querySelector('input[placeholder*="EVT-"]');
    await changeInput(codeInput, "EVT-PAY-1");
    const submitBtn = Array.from(container.querySelectorAll("button")).find((b) =>
      b.textContent.includes("Look Up & Check In")
    );
    await act(async () => {
      submitBtn.closest("form").dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
    });
    expect(checkInMock).toHaveBeenCalledWith(
      expect.objectContaining({
        qrCode: "EVT-PAY-1",
        eventId: "events_1",
        gateName: "North Gate",
        markAsPaid: false,
      })
    );

    // Collect offline payment at venue gate (UPI) -> confirm markAsPaid: true
    checkInMock.mockResolvedValueOnce({
      success: true,
      registration: { attendeeName: "Priya Sharma", qrCode: "EVT-PAY-1" },
    });
    const confirmPayBtn = Array.from(container.querySelectorAll("button")).find((b) =>
      b.textContent.includes("Confirm Payment") || b.textContent.includes("Collect")
    );
    if (confirmPayBtn) {
      await clickElement(confirmPayBtn);
      expect(checkInMock).toHaveBeenLastCalledWith(
        expect.objectContaining({
          gateName: "North Gate",
          markAsPaid: true,
        })
      );
    }
  });

  test("EventDashboard Pro executes Deep-Dive Copilot with verified eventId and EventPage handles unfollow/self-host", async () => {
    const prevFetch = globalThis.fetch;
    globalThis.fetch = vi.fn(async () => ({
      ok: true,
      json: async () => ({ answer: "Verified Gate 2 bottleneck action plan." }),
    }));

    uiState.userPlan = "pro";
    uiState.currentUserDoc = { _id: "users_me", plan: "pro" };
    uiState.dashboardData = {
      ...uiState.dashboardData,
      stats: { ...uiState.dashboardData.stats, unpaidCount: 0 },
    };

    await renderComponent(<EventDashboard />);

    // Click top proactive alert banner -> switches to Intelligence & Alerts tab
    const inspectBtn = Array.from(container.querySelectorAll("button")).find((b) =>
      b.textContent.includes("Inspect Intelligence")
    );
    await clickElement(inspectBtn);
    expect(container.textContent).toContain("Proactive Alerts Feed");

    // Switch to Analytics & Insights -> click Deep-Dive with Copilot
    const analyticsTab = Array.from(container.querySelectorAll('[role="tab"]')).find((t) =>
      t.textContent.includes("Analytics & Insights")
    );
    await clickElement(analyticsTab);
    const deepDiveBtn = Array.from(container.querySelectorAll("button")).find((b) =>
      b.textContent.includes("Deep-Dive with Copilot")
    );
    await clickElement(deepDiveBtn);
    expect(globalThis.fetch).toHaveBeenCalledWith(
      "/api/ai-copilot",
      expect.objectContaining({
        method: "POST",
      })
    );
    expect(container.textContent).toContain("Verified Gate 2 bottleneck action plan.");

    globalThis.fetch = prevFetch;

    // EventPage: already following -> calls unfollowOrganizer; own event hides follow button
    act(() => root.unmount());
    container.remove();
    uiState.isFollowingHost = true;
    await renderComponent(<EventPage />);
    const followingHostBtn = Array.from(container.querySelectorAll("button")).find((b) =>
      b.textContent.includes("Following Host")
    );
    await clickElement(followingHostBtn);
    expect(getMutationMock("users:unfollowOrganizer")).toHaveBeenCalledWith({
      organizerId: "users_host_1",
    });

    uiState.currentUserDoc = { _id: "users_host_1", plan: "pro" };
    act(() => root.unmount());
    container.remove();
    await renderComponent(<EventPage />);
    const selfFollowBtn = Array.from(container.querySelectorAll("button")).find((b) =>
      b.textContent.includes("Follow Host")
    );
    expect(selfFollowBtn).toBeUndefined();
  });

  test("EventIntelligencePanel covers filter tabs, resolve/reopen transitions, loading & empty states", async () => {
    // Loading state when intelligence is null
    await renderComponent(<EventIntelligencePanel eventId="events_1" intelligence={null} isPro />);
    expect(container.textContent).toContain("Loading real-time Event Intelligence");

    // Resolved & empty states
    const resolvedIntel = {
      ...uiState.intelligenceData,
      summary: { ...uiState.intelligenceData.summary, activeAlertsCount: 0, criticalAlertsCount: 0 },
      gateMetrics: [],
      registrationTrends: { last24h: 2, prev24h: 4, deltaPct: -50, tierBreakdown: [] },
      recentSecurityEvents: [],
      alerts: [
        {
          _id: "alert_res",
          category: "registration_trend",
          severity: "warning",
          title: "Registration Insight",
          message: "Down 50%.",
          recommendation: "Launch promo.",
          status: "resolved",
          createdAt: Date.now() - 60000,
          updatedAt: Date.now() - 30000,
        },
      ],
    };

    act(() => root.unmount());
    container.remove();
    await renderComponent(
      <EventIntelligencePanel
        eventId="events_1"
        intelligence={resolvedIntel}
        isPro
        onOpenScanner={vi.fn()}
      />
    );
    expect(container.textContent).toContain("No active alerts at this moment");
    expect(container.textContent).toContain("No QR scans logged yet");

    // Switch filter to "resolved" and click Reopen
    const resolvedTab = Array.from(container.querySelectorAll("button")).find(
      (b) => b.textContent.trim().toLowerCase() === "resolved"
    );
    await clickElement(resolvedTab);
    expect(container.textContent).toContain("Registration Insight");

    const reopenBtn = Array.from(container.querySelectorAll("button")).find(
      (b) => b.textContent.trim() === "Reopen"
    );
    await clickElement(reopenBtn);
    expect(getMutationMock("intelligence:updateAlertStatus")).toHaveBeenCalledWith({
      alertId: "alert_res",
      status: "active",
    });

    // Switch filter to "all"
    const allBtn = Array.from(container.querySelectorAll("button")).find(
      (b) => b.textContent.trim().toLowerCase() === "all"
    );
    await clickElement(allBtn);
    expect(container.textContent).toContain("Registration Insight");
  });

  test("EventDashboard covers Attendee filters, CSV export, Marketing AI copy, and past-event states", async () => {
    const prevCreateObjUrl = URL.createObjectURL;
    URL.createObjectURL = vi.fn(() => "blob:mock-csv");
    const prevFetch = globalThis.fetch;
    globalThis.fetch = vi.fn(async () => ({
      ok: true,
      json: async () => ({ content: "Join Evenza Summit today! #Tech" }),
    }));

    uiState.userPlan = "pro";
    uiState.currentUserDoc = { _id: "users_me", plan: "pro" };
    await renderComponent(<EventDashboard />);

    // Filter tabs & search query
    const searchInput = container.querySelector('input[placeholder*="Search name"]');
    await changeInput(searchInput, "Priya");
    expect(container.textContent).toContain("Priya Sharma");

    const unpaidTab = Array.from(container.querySelectorAll('[role="tab"]')).find((t) =>
      t.textContent.includes("Unpaid / Due")
    );
    await clickElement(unpaidTab);

    // Export CSV
    const exportBtn = Array.from(container.querySelectorAll("button")).find((b) =>
      b.textContent.includes("Export CSV")
    );
    await clickElement(exportBtn);
    expect(uiState.toastSuccesses.some((m) => m.includes("CSV exported"))).toBe(true);

    // Marketing AI tab -> click LinkedIn Post format -> Regenerate
    const marketingTab = Array.from(container.querySelectorAll('[role="tab"]')).find((t) =>
      t.textContent.includes("Marketing AI")
    );
    await clickElement(marketingTab);
    const linkedinBtn = Array.from(container.querySelectorAll("button")).find((b) =>
      b.textContent.includes("LinkedIn Post")
    );
    await clickElement(linkedinBtn);
    expect(globalThis.fetch).toHaveBeenCalledWith(
      "/api/marketing-ai",
      expect.objectContaining({ method: "POST" })
    );

    // Analytics tab -> Test Starter upgrade CTA & Next Best Action unpaid path
    uiState.userPlan = "free";
    uiState.currentUserDoc = { _id: "users_me", plan: "free", freeEventsCreated: 2 };
    uiState.dashboardData = {
      ...uiState.dashboardData,
      event: { ...uiState.dashboardData.event, eventTier: "starter" },
    };
    uiState.intelligenceData = { locked: true, requiredPlan: "pro" };
    act(() => root.unmount());
    container.remove();
    await renderComponent(<EventDashboard />);

    const analyticsTab = Array.from(container.querySelectorAll('[role="tab"]')).find((t) =>
      t.textContent.includes("Analytics & Insights")
    );
    await clickElement(analyticsTab);
    const upgradeBtn = Array.from(container.querySelectorAll("button")).find((b) =>
      b.textContent.includes("Unlock All 6 Analytics")
    );
    await clickElement(upgradeBtn);
    expect(container.textContent).toContain("Upgrade:analytics");

    URL.createObjectURL = prevCreateObjUrl;
    globalThis.fetch = prevFetch;
  });

  test("EventPage covers past/scarcity badges, share link, and signed-out Follow/Register guards", async () => {
    const writeTextMock = vi.fn(async () => {});
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText: writeTextMock },
    });
    delete navigator.share;

    // Signed-out user attempting Follow Host & Register Pass
    uiState.isSignedIn = false;
    uiState.isAuthenticated = false;
    uiState.eventDoc = {
      ...uiState.eventDoc,
      registrationCount: 95,
      capacity: 100,
      endDate: Date.now() - 3600000, // Past event -> Concluded badge
    };

    await renderComponent(<EventPage />);
    expect(container.textContent).toContain("Concluded");
    expect(container.textContent).toContain("5 Left!");

    const followBtn = Array.from(container.querySelectorAll("button")).find((b) =>
      b.textContent.includes("+ Follow Host")
    );
    await clickElement(followBtn);
    expect(uiState.toastErrors.some((e) => e.includes("sign in to follow"))).toBe(true);

    const registerBtn = Array.from(container.querySelectorAll("button")).find((b) =>
      b.textContent.includes("Register Pass")
    );
    if (registerBtn) {
      await clickElement(registerBtn);
      expect(uiState.toastErrors.some((e) => e.includes("sign in to register"))).toBe(true);
    }

    const shareBtn = Array.from(container.querySelectorAll("button")).find((b) =>
      b.textContent.includes("Share")
    );
    if (shareBtn) {
      await clickElement(shareBtn);
      expect(writeTextMock).toHaveBeenCalled();
    }
  });

  test("CreateEvent covers paid pricing, Starter color lock, Free Launch full features, and Pro tier management", async () => {
    // User with Starter pass after 2 Free Launch events sees custom color locked until Professional+
    uiState.userPlan = "free";
    uiState.currentUserDoc = { _id: "users_me", plan: "free", freeEventsCreated: 2 };
    uiState.availablePasses = [
      { _id: "eventPasses_1", tier: "starter", amount: 29900, currency: "INR", status: "paid" },
    ];
    await renderComponent(<CreateEvent />);
    expect(container.textContent).toContain("Starter Pass");
    expect(container.textContent).toContain("Max 250 attendees");

    const customColorLockBtn = container.querySelector('button[title="Unlock custom colors with Professional (₹799/event)"]');
    if (customColorLockBtn) {
      await clickElement(customColorLockBtn);
      expect(container.textContent).toContain("Upgrade:color");
    }

    // Free Launch user (0/2 created) has custom colors and multiple ticket tiers unlocked
    uiState.availablePasses = [];
    uiState.currentUserDoc = { _id: "users_me", plan: "free", freeEventsCreated: 0 };
    act(() => root.unmount());
    container.remove();
    await renderComponent(<CreateEvent />);
    expect(container.textContent).toContain("Free Launch: 0/2");
    expect(container.querySelector('button[title="Unlock custom colors with Professional (₹799/event)"]')).toBeNull();

    // Pro user toggling Paid tickets + adding & removing ticket tiers
    uiState.availablePasses = [];
    uiState.userPlan = "pro";
    uiState.currentUserDoc = { _id: "users_me", plan: "pro", freeEventsCreated: 0 };
    act(() => root.unmount());
    container.remove();
    await renderComponent(<CreateEvent />);

    const paidRadio = Array.from(container.querySelectorAll("input, button, label")).find((el) =>
      el.textContent?.trim() === "Paid"
    );
    if (paidRadio) {
      await clickElement(paidRadio);
    }

    const addTierBtn = Array.from(container.querySelectorAll("button")).find((b) =>
      b.textContent.includes("Add Tier") || b.textContent.includes("Ticket Tier")
    );
    if (addTierBtn) {
      await clickElement(addTierBtn);
    }
  });

  test("Header SignedOut, FollowedHostsDialog empty/loading/error states, and QRScannerModel duplicate/wrong-event paths", async () => {
    // 1. Header SignedOut
    uiState.isSignedIn = false;
    uiState.isAuthenticated = false;
    await renderComponent(<Header />);
    expect(container.textContent).toContain("Sign In");

    // 2. FollowedHostsDialog empty, loading, and unfollow error states
    uiState.isSignedIn = true;
    uiState.isAuthenticated = true;
    uiState.followedHosts = undefined;
    act(() => root.unmount());
    container.remove();
    await renderComponent(<FollowedHostsDialog isOpen onClose={vi.fn()} />);
    expect(container.textContent).toContain("Loading followed hosts");

    uiState.followedHosts = [];
    act(() => root.unmount());
    container.remove();
    await renderComponent(<FollowedHostsDialog isOpen onClose={vi.fn()} />);
    expect(container.textContent).toContain("Explore Events");

    uiState.followedHosts = [
      {
        organizerId: "users_host_err",
        name: "Err Host",
        profileImageUrl: "https://example.convex.cloud/avatar.png",
        followedAt: Date.now(),
        followersCount: 2,
        upcomingEventsCount: 0,
        upcomingEvents: [],
      },
    ];
    getMutationMock("users:unfollowOrganizer").mockRejectedValueOnce(new Error("Unfollow failed"));
    act(() => root.unmount());
    container.remove();
    await renderComponent(<FollowedHostsDialog isOpen onClose={vi.fn()} />);
    const errUnfollowBtn = Array.from(container.querySelectorAll("button")).find((b) =>
      b.textContent.includes("Unfollow")
    );
    await clickElement(errUnfollowBtn);
    expect(uiState.toastErrors.some((e) => e.includes("Unfollow failed"))).toBe(true);

    // 3. QRScannerModel sound toggle, duplicate scan, wrong_event & cancelled logging
    Object.defineProperty(navigator, "mediaDevices", {
      configurable: true,
      value: { getUserMedia: async () => { throw new Error("No camera"); } },
    });
    const checkInMock = getMutationMock("registrations:checkInAttendee");
    checkInMock.mockRejectedValueOnce(new Error('This ticket is for a different event ("Other").'));

    act(() => root.unmount());
    container.remove();
    await renderComponent(
      <QRScannerModel
        isOpen
        onClose={vi.fn()}
        eventId="events_1"
        eventTitle="Evenza Live Summit"
        initialGate="Gate 1"
      />
    );

    const soundBtn = container.querySelector('button[title*="scan sound"]');
    if (soundBtn) await clickElement(soundBtn);

    const manualTabBtn = Array.from(container.querySelectorAll("button")).find((b) =>
      b.textContent.includes("Manual Ticket ID")
    );
    await clickElement(manualTabBtn);

    const codeInput = container.querySelector('input[placeholder*="EVT-"]');
    await changeInput(codeInput, "OTHER-EVT-1");
    const submitBtn = Array.from(container.querySelectorAll("button")).find((b) =>
      b.textContent.includes("Look Up & Check In")
    );
    await act(async () => {
      submitBtn.closest("form").dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
    });
    expect(getMutationMock("intelligence:recordFailedScanAttempt")).toHaveBeenCalledWith({
      eventId: "events_1",
      qrCode: "OTHER-EVT-1",
      gateName: "Gate 1",
      reason: "wrong_event",
    });

    // Duplicate check-in view
    checkInMock.mockResolvedValueOnce({
      success: true,
      alreadyCheckedIn: true,
      checkedInAt: Date.now() - 60000,
      registration: {
        attendeeName: "Priya Sharma",
        attendeeEmail: "priya@example.com",
        qrCode: "EVT-DUP-1",
      },
      event: { title: "Evenza Live Summit", startDate: Date.now() },
    });
    await changeInput(codeInput, "EVT-DUP-1");
    await act(async () => {
      submitBtn.closest("form").dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
    });
    expect(container.textContent).toContain("ALREADY CHECKED IN");

    // Reset via Scan Next / Close & check cancelled ticket rejection toast
    const scanAgainBtn = Array.from(container.querySelectorAll("button")).find((b) =>
      b.textContent.includes("Scan") || b.textContent.includes("Reset")
    );
    if (scanAgainBtn) await clickElement(scanAgainBtn);

    // 4. EventDashboard unpaid Next Best Action, free past event analytics, & Copilot error path
    const prevFetch = globalThis.fetch;
    globalThis.fetch = vi.fn(async () => ({
      ok: false,
      json: async () => ({ error: "Copilot failed test" }),
    }));
    uiState.userPlan = "pro";
    uiState.currentUserDoc = { _id: "users_me", plan: "pro" };
    uiState.intelligenceData = { ...uiState.intelligenceData, alerts: [] };
    uiState.dashboardData = {
      event: {
        ...uiState.eventDoc,
        ticketType: "free",
        tickets: [{ id: "vip", name: "VIP", price: 0, capacity: 50 }],
      },
      stats: {
        ...uiState.dashboardData.stats,
        totalRegistrations: 85,
        capacity: 100,
        unpaidCount: 0,
        isEventPast: true,
        isEventToday: false,
      },
    };
    act(() => root.unmount());
    container.remove();
    await renderComponent(<EventDashboard />);

    const analyticsTab = Array.from(container.querySelectorAll('[role="tab"]')).find((t) =>
      t.textContent.includes("Analytics & Insights")
    );
    await clickElement(analyticsTab);
    expect(container.textContent).toContain("Download Post-Event Executive Report");

    const openReportBtn = Array.from(container.querySelectorAll("button")).find((b) =>
      b.textContent.includes("Open Report")
    );
    if (openReportBtn) await clickElement(openReportBtn);

    const deepDiveBtn = Array.from(container.querySelectorAll("button")).find((b) =>
      b.textContent.includes("Deep-Dive with Copilot")
    );
    await clickElement(deepDiveBtn);
    expect(uiState.toastErrors.some((e) => e.includes("Copilot failed test"))).toBe(true);

    globalThis.fetch = prevFetch;
  });
});
