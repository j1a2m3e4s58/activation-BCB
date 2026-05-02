import { BrandLogo } from "@/components/BrandLogo";
import { LoadingSpinner } from "@/components/LoadingSpinner";
import { ThemeToggle } from "@/components/ThemeToggle";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useStaffAuth } from "@/hooks/useStaffAuth";
import {
  BANK_NAME,
  BANK_SHORT_NAME,
  BANK_TAGLINE,
  STAFF_PORTAL_NAME,
} from "@/lib/branding";
import { useNavigate } from "@tanstack/react-router";
import { ArrowLeft, KeyRound } from "lucide-react";
import { useEffect, useState } from "react";

export default function StaffLoginPage() {
  const navigate = useNavigate();
  const { getDefaultStaffRoute, isAuthenticated, isLoading, login } =
    useStaffAuth();

  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (isAuthenticated) {
      navigate({ to: getDefaultStaffRoute() });
    }
  }, [getDefaultStaffRoute, isAuthenticated, navigate]);

  async function handleLogin() {
    setError("");
    setIsSubmitting(true);

    try {
      const nextRoute = await login(username, password);
      navigate({ to: nextRoute });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Sign in failed.");
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <div
      className="min-h-[82vh] bg-background flex flex-col"
      data-ocid="staff_login.page"
    >
      <div className="flex justify-end px-4 pt-3">
        <ThemeToggle />
      </div>

      <div className="flex-1 flex items-center justify-center px-4 pb-6 pt-2 sm:pt-4">
        <div className="w-full max-w-md">
          <div className="card-elevated rounded-2xl p-5 shadow-lg sm:p-6">
            <div className="mb-5 flex flex-col items-center gap-3 sm:mb-6">
              <BrandLogo size="lg" />
              <div className="text-center">
                <h1 className="font-display font-bold text-foreground text-lg leading-tight">
                  {BANK_NAME}
                </h1>
                <p className="text-xs text-muted-foreground uppercase tracking-widest mt-1">
                  {BANK_SHORT_NAME} · {STAFF_PORTAL_NAME}
                </p>
              </div>
            </div>

            <div className="border-t border-border mb-6" />

            {isLoading ? (
              <LoadingSpinner size="md" label="Loading access..." className="py-4" />
            ) : (
              <div className="space-y-3.5">
                <p className="rounded-lg border border-border/70 bg-muted/20 px-3 py-2 text-center text-xs uppercase tracking-[0.18em] text-muted-foreground">
                  Authorized staff access only
                </p>

                <div className="space-y-1.5">
                  <label
                    htmlFor="staff-username"
                    className="text-sm font-medium text-foreground"
                  >
                    Username
                  </label>
                  <Input
                    id="staff-username"
                    value={username}
                    onChange={(event) => setUsername(event.target.value)}
                    autoComplete="username"
                    data-ocid="staff_login.username_input"
                    disabled={isSubmitting}
                  />
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="staff-password"
                    className="text-sm font-medium text-foreground"
                  >
                    Password
                  </label>
                  <Input
                    id="staff-password"
                    type="password"
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    autoComplete="current-password"
                    data-ocid="staff_login.password_input"
                    disabled={isSubmitting}
                    onKeyDown={(event) => {
                      if (event.key === "Enter") {
                        void handleLogin();
                      }
                    }}
                  />
                </div>

                {error && (
                  <div
                    className="rounded-lg border border-destructive/20 bg-destructive/5 px-3 py-2 text-sm text-destructive"
                    data-ocid="staff_login.error_state"
                  >
                    {error}
                  </div>
                )}

                <Button
                  onClick={() => void handleLogin()}
                  className="w-full h-11 text-base font-semibold gap-2 transition-smooth"
                  data-ocid="staff_login.submit_button"
                  disabled={isSubmitting}
                >
                  <KeyRound className="w-5 h-5" aria-hidden="true" />
                  {isSubmitting ? "Signing In..." : "Sign In to Staff Portal"}
                </Button>

                <Button
                  type="button"
                  variant="outline"
                  onClick={() => navigate({ to: "/" })}
                  className="w-full"
                  data-ocid="staff_login.back_to_customer_button"
                >
                  <ArrowLeft className="w-4 h-4" aria-hidden="true" />
                  Back to Customer Portal
                </Button>
              </div>
            )}

            <p className="text-xs text-muted-foreground text-center mt-5 leading-relaxed">
              {BANK_TAGLINE}. This page is reserved strictly for authorized
              staff access.
            </p>
          </div>

          <p className="text-xs text-muted-foreground text-center mt-4">
            &copy; {new Date().getFullYear()} {BANK_NAME}. All rights reserved.
          </p>
        </div>
      </div>
    </div>
  );
}
