import {
  Outlet,
  RouterProvider,
  createRootRoute,
  createRoute,
  createRouter,
} from "@tanstack/react-router";
import { ThemeProvider } from "next-themes";
import OnlineReactivationPage from "./pages/OnlineReactivationPage";
import PublicationListPage from "./pages/PublicationListPage";
import ReactivationPortalPage from "./pages/ReactivationPortalPage";
import StaffActivatedPage from "./pages/StaffActivatedPage";
import StaffAccountPage from "./pages/StaffAccountPage";
import StaffAccessPage from "./pages/StaffAccessPage";
import StaffArchivePage from "./pages/StaffArchivePage";
import StaffFollowupsPage from "./pages/StaffFollowupsPage";
import StaffAuditPage from "./pages/StaffAuditPage";
import StaffLoginPage from "./pages/StaffLoginPage";
import StaffPrintPage from "./pages/StaffPrintPage";
import StaffReactivationsPage from "./pages/StaffReactivationsPage";
import StaffSyncPage from "./pages/StaffSyncPage";

const rootRoute = createRootRoute({ component: () => <Outlet /> });

const indexRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/",
  component: PublicationListPage,
});

const reactivationRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/reactivation",
  component: ReactivationPortalPage,
});

const onlineReactivationRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/reactivate",
  component: OnlineReactivationPage,
});

const staffLoginRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/staff/login",
  component: StaffLoginPage,
});

const staffFollowupsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/staff/followups",
  component: StaffFollowupsPage,
});

const staffReactivationsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/staff/reactivations",
  component: StaffReactivationsPage,
});

const staffActivatedRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/staff/activated",
  component: StaffActivatedPage,
});

const staffAccountRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/staff/account",
  component: StaffAccountPage,
});

const staffAccessRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/staff/access",
  component: StaffAccessPage,
});

const staffAuditRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/staff/audit",
  component: StaffAuditPage,
});

const staffArchiveRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/staff/archive",
  component: StaffArchivePage,
});

const staffSyncRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/staff/sync",
  component: StaffSyncPage,
});

const staffPrintRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/staff/print/$id",
  component: StaffPrintPage,
});

const routeTree = rootRoute.addChildren([
  indexRoute,
  reactivationRoute,
  onlineReactivationRoute,
  staffLoginRoute,
  staffFollowupsRoute,
  staffReactivationsRoute,
  staffActivatedRoute,
  staffAccountRoute,
  staffAccessRoute,
  staffAuditRoute,
  staffArchiveRoute,
  staffSyncRoute,
  staffPrintRoute,
]);

const router = createRouter({ routeTree });

declare module "@tanstack/react-router" {
  interface Register {
    router: typeof router;
  }
}

export default function App() {
  return (
    <ThemeProvider
      attribute="class"
      defaultTheme="light"
      storageKey="bcb-theme"
    >
      <RouterProvider router={router} />
    </ThemeProvider>
  );
}
