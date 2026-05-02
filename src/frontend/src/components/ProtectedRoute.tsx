import { type StaffPermission, useStaffAuth } from "@/hooks/useStaffAuth";
import { Navigate, useLocation } from "@tanstack/react-router";
import { LoadingSpinner } from "./LoadingSpinner";

interface ProtectedRouteProps {
  children: React.ReactNode;
  requiredPermission?: StaffPermission;
  anyOfPermissions?: StaffPermission[];
}

export function ProtectedRoute({
  children,
  requiredPermission,
  anyOfPermissions,
}: ProtectedRouteProps) {
  const {
    currentUser,
    getDefaultStaffRoute,
    hasAnyPermission,
    hasPermission,
    isAuthenticated,
    isLoading,
  } = useStaffAuth();
  const location = useLocation();

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <LoadingSpinner size="lg" label="Checking staff access..." />
      </div>
    );
  }

  if (!isAuthenticated) {
    return <Navigate to="/staff/login" replace />;
  }

  if (
    currentUser?.mustChangePassword &&
    location.pathname !== "/staff/account"
  ) {
    return <Navigate to="/staff/account" replace />;
  }

  const isAllowed = requiredPermission
    ? hasPermission(requiredPermission)
    : anyOfPermissions
      ? hasAnyPermission(anyOfPermissions)
      : true;

  if (!isAllowed) {
    return <Navigate to={getDefaultStaffRoute()} replace />;
  }

  return <>{children}</>;
}
