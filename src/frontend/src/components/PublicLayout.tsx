import { BrandLogo } from "@/components/BrandLogo";
import { Button } from "@/components/ui/button";
import { BANK_NAME, BANK_SHORT_NAME } from "@/lib/branding";
import { Link, useLocation } from "@tanstack/react-router";
import {
  ArrowRightLeft,
  ChevronDown,
  FileText,
  LogIn,
  X,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { ThemeToggle } from "./ThemeToggle";

interface PublicLayoutProps {
  children: React.ReactNode;
}

const navLinks = [
  { label: "Publication List", to: "/" },
  { label: "Reactivation Portal", to: "/reactivation" },
];

export function PublicLayout({ children }: PublicLayoutProps) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const location = useLocation();
  const mobileMenuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    function handlePointer(event: MouseEvent) {
      if (!mobileMenuRef.current) return;
      if (!mobileMenuRef.current.contains(event.target as Node)) {
        setMobileOpen(false);
      }
    }

    if (mobileOpen) {
      document.addEventListener("mousedown", handlePointer);
    }

    return () => document.removeEventListener("mousedown", handlePointer);
  }, [mobileOpen]);

  useEffect(() => {
    setMobileOpen(false);
  }, [location.pathname]);

  return (
    <div className="min-h-screen flex flex-col bg-background">
      <header className="sticky top-0 z-40 border-b border-border bg-card shadow-xs">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex min-h-[4.5rem] items-center justify-between gap-2 py-2 sm:min-h-[5rem]">
            <Link
              to="/"
              className="group flex min-w-0 items-center gap-2.5 sm:gap-3"
              data-ocid="nav.logo_link"
            >
              <BrandLogo size="sm" className="flex-shrink-0" />
              <div className="min-w-0 leading-tight">
                <span className="block truncate font-display text-sm font-bold tracking-tight text-foreground sm:text-base">
                  {BANK_SHORT_NAME}
                </span>
                <span className="block truncate text-[9px] font-body uppercase leading-tight tracking-[0.16em] text-muted-foreground sm:text-[11px] sm:tracking-[0.18em]">
                  {BANK_NAME}
                </span>
              </div>
            </Link>

            <nav
              className="hidden md:flex items-center gap-1"
              aria-label="Main navigation"
            >
              {navLinks.map((link) => {
                const isActive = location.pathname === link.to;
                return (
                  <Link
                    key={link.to}
                    to={link.to}
                    data-ocid={`nav.${link.label.toLowerCase().replace(/\s+/g, "_")}_link`}
                    className={`px-4 py-2 rounded-md text-sm font-medium transition-smooth focus:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
                      isActive
                        ? "bg-primary text-primary-foreground"
                        : "text-foreground hover:bg-muted"
                    }`}
                  >
                    {link.label}
                  </Link>
                );
              })}
            </nav>

            <div className="flex flex-shrink-0 items-center gap-1.5 sm:gap-2">
              <ThemeToggle />
              <Link
                to="/staff/login"
                className="hidden md:block"
                data-ocid="nav.login_button"
              >
                <Button variant="outline" size="sm" className="font-medium">
                  Login
                </Button>
              </Link>

              <div className="relative md:hidden" ref={mobileMenuRef}>
                {mobileOpen && (
                  <div className="absolute right-0 top-[calc(100%+0.6rem)] z-50 w-[188px] overflow-hidden rounded-[1.05rem] border border-border/70 bg-card/95 shadow-[0_18px_36px_rgba(0,0,0,0.16)] backdrop-blur-xl sm:w-[198px] sm:rounded-[1.2rem]">
                    <div className="border-b border-border/70 bg-gradient-to-br from-primary/8 via-background to-background px-3 py-2">
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-center gap-2.5">
                          <BrandLogo size="sm" className="h-8 w-8 p-0.5 sm:h-9 sm:w-9" />
                          <div className="min-w-0">
                            <p className="font-display text-[12px] font-bold text-foreground sm:text-[13px]">
                              {BANK_SHORT_NAME}
                            </p>
                            <p className="text-[9px] uppercase tracking-[0.18em] text-muted-foreground">
                              Quick Links
                            </p>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => setMobileOpen(false)}
                          className="rounded-full p-1 text-muted-foreground transition-smooth hover:bg-muted hover:text-foreground"
                          aria-label="Close mobile menu"
                          data-ocid="nav.mobile.close_button"
                        >
                          <X className="h-4 w-4" />
                        </button>
                      </div>
                    </div>

                    <div className="px-2 py-1.5 sm:py-2">
                      <div className="space-y-0.5">
                        {navLinks.map((link) => {
                          const isActive = location.pathname === link.to;
                          const Icon =
                            link.to === "/"
                              ? FileText
                              : ArrowRightLeft;

                          return (
                            <Link
                              key={link.to}
                              to={link.to}
                              onClick={() => setMobileOpen(false)}
                              data-ocid={`nav.mobile.${link.label.toLowerCase().replace(/\s+/g, "_")}_link`}
                              className={`flex items-center gap-2.5 rounded-xl px-3 py-2 text-[12px] font-medium transition-smooth sm:text-[13px] ${
                                isActive
                                  ? "bg-primary text-primary-foreground shadow-sm"
                                  : "text-foreground hover:bg-muted"
                              }`}
                            >
                              <span
                                className={`flex h-7 w-7 items-center justify-center rounded-lg ${
                                  isActive
                                    ? "bg-white/15"
                                    : "bg-primary/10 text-primary"
                                }`}
                              >
                                <Icon className="h-3.5 w-3.5" />
                              </span>
                              <span className="leading-tight">{link.label}</span>
                            </Link>
                          );
                        })}
                      </div>

                      <div className="mt-2 border-t border-border/70 pt-2">
                        <Link
                          to="/staff/login"
                          onClick={() => setMobileOpen(false)}
                          data-ocid="nav.mobile.login_button"
                          className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-[12px] font-medium text-foreground transition-smooth hover:bg-muted sm:text-[13px]"
                        >
                          <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-primary/10 text-primary">
                            <LogIn className="h-3.5 w-3.5" />
                          </span>
                          <span>Login</span>
                        </Link>
                      </div>
                    </div>
                  </div>
                )}

                <Button
                  variant="outline"
                  size="sm"
                  className="group min-w-[92px] justify-between rounded-full border-border/70 bg-card/80 px-3 text-xs font-medium shadow-sm backdrop-blur sm:min-w-[102px] sm:text-sm"
                  aria-label="Open navigation menu"
                  data-ocid="nav.mobile_menu_button"
                  onClick={() => setMobileOpen((open) => !open)}
                >
                  Menu
                  <ChevronDown
                    className={`ml-2 h-4 w-4 transition-transform ${
                      mobileOpen ? "rotate-180" : ""
                    }`}
                  />
                </Button>
              </div>
            </div>
          </div>
        </div>
      </header>

      <main className="flex-1 bg-background">{children}</main>

      <footer className="bg-card border-t border-border mt-auto">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
          <div className="flex flex-col sm:flex-row items-center justify-between gap-3 text-sm text-muted-foreground">
            <div className="flex items-center gap-2">
              <BrandLogo size="sm" className="h-10 w-10 p-1.5" />
              <span className="font-medium">{BANK_NAME}</span>
            </div>
            <p>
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
          </div>
        </div>
      </footer>
    </div>
  );
}
