import { BrandLogo } from "@/components/BrandLogo";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import { Sheet, SheetContent, SheetTrigger } from "@/components/ui/sheet";
import { type StaffPermission, useStaffAuth } from "@/hooks/useStaffAuth";
import { BANK_NAME, BANK_SHORT_NAME } from "@/lib/branding";
import { Link, useLocation, useNavigate } from "@tanstack/react-router";
import {
  ArchiveRestore,
  CheckCircle2,
  ClipboardList,
  DatabaseZap,
  LogOut,
  Menu,
  RefreshCw,
  Settings,
  ShieldCheck,
  Users,
} from "lucide-react";
import { useState } from "react";
import { ThemeToggle } from "./ThemeToggle";

interface StaffLayoutProps {
  children: React.ReactNode;
  title?: string;
}

interface NavItem {
  label: string;
  to: string;
  icon: React.ComponentType<{ className?: string }>;
  permission?: StaffPermission;
}

const navItems: NavItem[] = [
  {
    label: "Follow-Ups",
    to: "/staff/followups",
    icon: Users,
    permission: "followups",
  },
  {
    label: "Online Reactivations",
    to: "/staff/reactivations",
    icon: RefreshCw,
    permission: "reactivations",
  },
  {
    label: "Activated Accounts",
    to: "/staff/activated",
    icon: CheckCircle2,
    permission: "activated",
  },
  { label: "My Account", to: "/staff/account", icon: Settings },
  {
    label: "Access Control",
    to: "/staff/access",
    icon: ShieldCheck,
    permission: "accessControl",
  },
  {
    label: "Audit Log",
    to: "/staff/audit",
    icon: ClipboardList,
    permission: "accessControl",
  },
  {
    label: "Archives",
    to: "/staff/archive",
    icon: ArchiveRestore,
    permission: "accessControl",
  },
  {
    label: "Data Sync",
    to: "/staff/sync",
    icon: DatabaseZap,
    permission: "accessControl",
  },
];

export function StaffLayout({ children, title }: StaffLayoutProps) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();
  const { currentUser, hasPermission, isMasterAdmin, logout } = useStaffAuth();

  const visibleNavItems = navItems.filter(
    (item) => !item.permission || hasPermission(item.permission),
  );

  function handleLogout() {
    logout();
    navigate({ to: "/staff/login" });
  }

  return (
    <div className="min-h-screen flex bg-background">
      <aside className="hidden lg:flex flex-col w-64 bg-sidebar border-r border-sidebar-border sticky top-0 h-screen">
        <div className="p-5 border-b border-sidebar-border">
          <Link to="/" className="flex items-center gap-3">
            <BrandLogo size="sm" className="flex-shrink-0" />
            <div className="leading-tight min-w-0">
              <span className="block font-display font-bold text-base text-sidebar-foreground truncate">
                {BANK_SHORT_NAME}
              </span>
              <span className="block text-[11px] font-body text-muted-foreground uppercase tracking-[0.18em] leading-tight">
                {BANK_NAME}
              </span>
            </div>
          </Link>
        </div>

        <div className="px-5 py-3">
          <span className="text-[10px] uppercase tracking-widest text-muted-foreground font-semibold">
            {isMasterAdmin ? "Master Admin Portal" : "Staff Portal"}
          </span>
        </div>

        <nav
          className="flex-1 px-3 pb-4 space-y-1"
          aria-label="Staff navigation"
        >
          {visibleNavItems.map((item) => {
            const isActive = location.pathname === item.to;
            const Icon = item.icon;
            return (
              <Link
                key={item.to}
                to={item.to}
                data-ocid={`staff.nav.${item.label.toLowerCase().replace(/\s+/g, "_")}_link`}
                className={`flex items-center gap-3 px-3 py-2.5 rounded-md text-sm font-medium transition-smooth ${
                  isActive
                    ? "bg-sidebar-primary text-sidebar-primary-foreground"
                    : "text-sidebar-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
                }`}
              >
                <Icon className="w-4 h-4 flex-shrink-0" />
                {item.label}
              </Link>
            );
          })}
        </nav>

        <Separator className="bg-sidebar-border" />

        <div className="p-3 space-y-3">
          <div className="rounded-lg border border-sidebar-border bg-sidebar-accent/30 px-3 py-2">
            <p className="text-xs uppercase tracking-widest text-muted-foreground">
              Signed In As
            </p>
            <p className="mt-1 text-sm font-semibold text-sidebar-foreground truncate">
              {currentUser?.username ?? "Staff"}
            </p>
            <p className="text-[11px] text-muted-foreground">
              {isMasterAdmin ? "Master Admin" : "Staff User"}
            </p>
          </div>

          <ThemeToggle />
          <Button
            variant="ghost"
            className="w-full justify-start gap-2 text-sm text-sidebar-foreground hover:bg-sidebar-accent hover:text-destructive"
            onClick={handleLogout}
            data-ocid="staff.nav.logout_button"
          >
            <LogOut className="w-4 h-4" />
            Logout
          </Button>
        </div>
      </aside>

      <div className="flex-1 flex flex-col min-w-0">
        <header className="sticky top-0 z-30 flex min-h-[4.5rem] items-center gap-3 border-b border-border bg-card px-3 py-2 sm:min-h-[5rem] sm:px-4">
          <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
            <SheetTrigger asChild>
              <Button
                variant="ghost"
                size="icon"
                className="lg:hidden"
                aria-label="Open staff navigation"
                data-ocid="staff.nav.mobile_menu_button"
              >
                <Menu className="w-5 h-5" />
              </Button>
            </SheetTrigger>
            <SheetContent side="left" className="w-[244px] border-sidebar-border bg-sidebar px-0 pt-0">
              <div className="border-b border-sidebar-border bg-gradient-to-br from-sidebar-accent/60 via-sidebar to-sidebar px-4 py-4">
                <div className="flex items-center gap-3">
                  <BrandLogo size="sm" className="h-12 w-12 flex-shrink-0 p-1" />
                  <div className="min-w-0">
                    <span className="block truncate font-display text-base font-bold tracking-tight text-sidebar-foreground">
                      {BANK_SHORT_NAME}
                    </span>
                    <span className="mt-0.5 block text-[10px] uppercase tracking-[0.22em] text-muted-foreground">
                      {isMasterAdmin ? "Master Admin Portal" : "Staff Portal"}
                    </span>
                    <span className="mt-1 block truncate text-[11px] uppercase tracking-[0.16em] text-muted-foreground/80">
                      {BANK_NAME}
                    </span>
                  </div>
                </div>
                <div className="mt-3 rounded-xl border border-sidebar-border/80 bg-sidebar-accent/30 px-3 py-2.5">
                  <span className="block text-[10px] uppercase tracking-[0.18em] text-muted-foreground">
                    Signed In As
                  </span>
                  <span className="mt-1 block truncate text-sm font-semibold text-sidebar-foreground">
                    {currentUser?.username ?? "Staff"}
                  </span>
                  <span className="block text-[11px] text-muted-foreground">
                    {isMasterAdmin ? "Master Admin" : "Staff User"}
                  </span>
                </div>
              </div>
              <nav className="p-2.5 space-y-1.5">
                {visibleNavItems.map((item) => {
                  const isActive = location.pathname === item.to;
                  const Icon = item.icon;
                  return (
                    <Link
                      key={item.to}
                      to={item.to}
                      onClick={() => setMobileOpen(false)}
                      data-ocid={`staff.nav.mobile.${item.label.toLowerCase().replace(/\s+/g, "_")}_link`}
                      className={`flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-[13px] font-medium transition-smooth ${
                        isActive
                          ? "bg-sidebar-primary text-sidebar-primary-foreground"
                          : "text-sidebar-foreground hover:bg-sidebar-accent"
                      }`}
                    >
                      <span
                        className={`flex h-8 w-8 items-center justify-center rounded-lg ${
                          isActive
                            ? "bg-white/15"
                            : "bg-sidebar-primary/10 text-sidebar-primary"
                        }`}
                      >
                        <Icon className="h-4 w-4" />
                      </span>
                      <span className="leading-tight">{item.label}</span>
                    </Link>
                  );
                })}
                <Separator className="my-2 bg-sidebar-border" />
                <button
                  type="button"
                  onClick={() => {
                    handleLogout();
                    setMobileOpen(false);
                  }}
                  data-ocid="staff.nav.mobile.logout_button"
                  className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-[13px] font-medium text-sidebar-foreground transition-smooth hover:bg-sidebar-accent hover:text-destructive"
                >
                  <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-sidebar-primary/10 text-sidebar-primary">
                    <LogOut className="h-4 w-4" />
                  </span>
                  <span>Logout</span>
                </button>
              </nav>
            </SheetContent>
          </Sheet>

          <div className="flex items-center gap-2 lg:hidden">
            <BrandLogo size="sm" className="h-10 w-10 p-1.5" />
          </div>

          {title && (
            <h1 className="truncate pr-1 font-display text-sm font-semibold text-foreground sm:text-base">
              {title}
            </h1>
          )}

          <div className="ml-auto flex items-center gap-2">
            <span className="hidden sm:inline text-xs uppercase tracking-widest text-muted-foreground">
              {currentUser?.username}
            </span>
            <ThemeToggle />
          </div>
        </header>

        <main className="flex-1 bg-background p-3.5 sm:p-6">{children}</main>

        <footer className="border-t border-border bg-muted/40 px-6 py-4">
          <p className="text-xs text-muted-foreground text-center">
            &copy; {new Date().getFullYear()}. Built with love using{" "}
            <a
              href={`https://caffeine.ai?utm_source=caffeine-footer&utm_medium=referral&utm_content=${encodeURIComponent(window.location.hostname)}`}
              target="_blank"
              rel="noopener noreferrer"
              className="underline hover:text-foreground transition-smooth"
            >
              caffeine.ai
            </a>
          </p>
        </footer>
      </div>
    </div>
  );
}
