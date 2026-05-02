import { PageHeader } from "@/components/PageHeader";
import { ProtectedRoute } from "@/components/ProtectedRoute";
import { StaffLayout } from "@/components/StaffLayout";
import { SuccessBanner } from "@/components/SuccessBanner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  STAFF_PERMISSION_LABELS,
  useStaffAuth,
} from "@/hooks/useStaffAuth";
import { useNavigate } from "@tanstack/react-router";
import { ShieldCheck, UserCircle2 } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";

export default function StaffAccountPage() {
  return (
    <ProtectedRoute>
      <StaffLayout title="My Account">
        <StaffAccountContent />
      </StaffLayout>
    </ProtectedRoute>
  );
}

function StaffAccountContent() {
  const {
    changeOwnPassword,
    currentUser,
    getDefaultStaffRoute,
    isMasterAdmin,
    updateMasterCredentials,
  } = useStaffAuth();
  const navigate = useNavigate();

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [masterCurrentUsername, setMasterCurrentUsername] = useState(
    currentUser?.username ?? "",
  );
  const [masterCurrentPassword, setMasterCurrentPassword] = useState("");
  const [masterNewUsername, setMasterNewUsername] = useState(
    currentUser?.username ?? "",
  );
  const [masterNewPassword, setMasterNewPassword] = useState("");
  const [masterConfirmPassword, setMasterConfirmPassword] = useState("");
  const [isSavingPassword, setIsSavingPassword] = useState(false);
  const [isSavingMaster, setIsSavingMaster] = useState(false);
  const [passwordSaved, setPasswordSaved] = useState(false);
  const [masterSaved, setMasterSaved] = useState(false);

  const visiblePermissions = useMemo(() => {
    if (isMasterAdmin) {
      return ["Full master admin access"];
    }

    return (["followups", "reactivations", "activated"] as const)
      .filter((key) => currentUser?.permissions[key])
      .map((key) => STAFF_PERMISSION_LABELS[key]);
  }, [currentUser?.permissions, isMasterAdmin]);

  const passwordStrengthHint = useMemo(() => {
    if (!newPassword) {
      return "Use at least 6 characters. A stronger password includes letters, numbers, and symbols.";
    }

    const hasLetter = /[A-Za-z]/.test(newPassword);
    const hasNumber = /\d/.test(newPassword);
    const hasSymbol = /[^A-Za-z0-9]/.test(newPassword);

    if (newPassword.length >= 10 && hasLetter && hasNumber && hasSymbol) {
      return "Strong password.";
    }
    if (newPassword.length >= 8 && hasLetter && hasNumber) {
      return "Good password. Add a symbol to make it stronger.";
    }
    return "Password is weak. Add more characters and mix letters, numbers, and symbols.";
  }, [newPassword]);

  useEffect(() => {
    if (!isMasterAdmin || !currentUser) {
      return;
    }

    setMasterCurrentUsername(currentUser.username);
    setMasterNewUsername(currentUser.username);
  }, [currentUser, isMasterAdmin]);

  async function handlePasswordChange() {
    if (!currentUser?.mustChangePassword && !currentPassword.trim()) {
      toast.error("Enter your current password.");
      return;
    }

    if (!newPassword.trim()) {
      toast.error("Enter a new password.");
      return;
    }

    if (newPassword !== confirmPassword) {
      toast.error("New password and confirmation do not match.");
      return;
    }

    if (newPassword.trim().length < 6) {
      toast.error("New password must be at least 6 characters long.");
      return;
    }

    if (currentPassword.trim() === newPassword.trim()) {
      toast.error("Choose a different password from the current one.");
      return;
    }

    const shouldReturnToPortal = Boolean(currentUser?.mustChangePassword);
    setIsSavingPassword(true);

    try {
      await changeOwnPassword(currentPassword, newPassword);
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setPasswordSaved(true);
      setMasterSaved(false);
      toast.success("Your password has been updated.");

      if (shouldReturnToPortal) {
        navigate({ to: getDefaultStaffRoute() });
      }
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Password update failed.",
      );
    } finally {
      setIsSavingPassword(false);
    }
  }

  async function handleMasterUpdate() {
    if (!masterCurrentUsername.trim()) {
      toast.error("Enter the current master admin username.");
      return;
    }

    if (!masterCurrentPassword.trim()) {
      toast.error("Enter the current master admin password.");
      return;
    }

    if (!masterNewUsername.trim()) {
      toast.error("Enter the new master admin username.");
      return;
    }

    if (!masterNewPassword.trim()) {
      toast.error("Enter the new master admin password.");
      return;
    }

    if (masterNewPassword !== masterConfirmPassword) {
      toast.error("New master password and confirmation do not match.");
      return;
    }

    setIsSavingMaster(true);

    try {
      await updateMasterCredentials({
        currentUsername: masterCurrentUsername,
        currentPassword: masterCurrentPassword,
        newUsername: masterNewUsername,
        newPassword: masterNewPassword,
      });
      setMasterCurrentUsername(masterNewUsername);
      setMasterCurrentPassword("");
      setMasterNewPassword("");
      setMasterConfirmPassword("");
      setMasterSaved(true);
      toast.success("Master admin credentials updated.");
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Credential update failed.",
      );
    } finally {
      setIsSavingMaster(false);
    }
  }

  return (
    <div className="space-y-6" data-ocid="staff_account.page">
      <PageHeader
        title="My Account"
        description="Review your staff access, update your password, and manage master admin credentials where permitted."
      />

      {currentUser?.mustChangePassword && (
        <div className="rounded-xl border border-amber-300/40 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          Your password was recently created or reset. Change it now before you
          continue using the portal.
        </div>
      )}

      <div className="grid gap-4 sm:gap-6 lg:grid-cols-[1.1fr_1fr]">
        <section className="card-elevated rounded-2xl p-4 sm:p-6">
          <div className="flex items-start gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-full bg-primary/10 text-primary">
              <UserCircle2 className="h-5 w-5" />
            </div>
            <div>
              <h2 className="font-display text-xl font-bold text-foreground">
                Account Summary
              </h2>
              <p className="mt-1 text-sm text-muted-foreground">
                View your staff role and the areas this login can access.
              </p>
            </div>
          </div>

          <div className="mt-5 grid gap-3 sm:grid-cols-2 sm:gap-4">
            <div className="rounded-xl border border-border bg-muted/20 p-4">
              <p className="text-xs uppercase tracking-widest text-muted-foreground">
                Username
              </p>
              <p className="mt-2 text-lg font-semibold text-foreground">
                {currentUser?.username}
              </p>
            </div>
            <div className="rounded-xl border border-border bg-muted/20 p-4">
              <p className="text-xs uppercase tracking-widest text-muted-foreground">
                Role
              </p>
              <p className="mt-2 text-lg font-semibold text-foreground">
                {isMasterAdmin ? "Master Admin" : "Staff User"}
              </p>
            </div>
          </div>

          <div className="mt-5 rounded-xl border border-border bg-card p-4">
            <p className="text-xs uppercase tracking-widest text-muted-foreground">
              Enabled Areas
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              {visiblePermissions.map((permission) => (
                <span
                  key={permission}
                  className="rounded-full bg-primary/10 px-3 py-1 text-xs font-semibold text-primary"
                >
                  {permission}
                </span>
              ))}
            </div>
          </div>
        </section>

        <section className="card-elevated rounded-2xl p-4 sm:p-6">
          <div className="flex items-start gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-full bg-primary/10 text-primary">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <div>
              <h2 className="font-display text-xl font-bold text-foreground">
                Change My Password
              </h2>
              <p className="mt-1 text-sm text-muted-foreground">
                Update your sign-in password without affecting your access
                restrictions.
              </p>
            </div>
          </div>

          <div className="mt-5 space-y-3.5 sm:mt-6 sm:space-y-4">
            <div className="space-y-1.5">
              <label className="text-sm font-medium text-foreground">
                {currentUser?.mustChangePassword
                  ? "Temporary Password"
                  : "Current Password"}
              </label>
              <Input
                type="password"
                value={currentPassword}
                onChange={(event) => {
                  setCurrentPassword(event.target.value);
                  setPasswordSaved(false);
                  setMasterSaved(false);
                }}
                data-ocid="staff_account.current_password_input"
                placeholder={
                  currentUser?.mustChangePassword
                    ? "Enter your temporary password if requested"
                    : undefined
                }
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-sm font-medium text-foreground">
                New Password
              </label>
              <Input
                type="password"
                value={newPassword}
                onChange={(event) => {
                  setNewPassword(event.target.value);
                  setPasswordSaved(false);
                  setMasterSaved(false);
                }}
                data-ocid="staff_account.new_password_input"
              />
              <p className="text-xs text-muted-foreground">
                {passwordStrengthHint}
              </p>
            </div>
            <div className="space-y-1.5">
              <label className="text-sm font-medium text-foreground">
                Confirm New Password
              </label>
              <Input
                type="password"
                value={confirmPassword}
                onChange={(event) => {
                  setConfirmPassword(event.target.value);
                  setPasswordSaved(false);
                  setMasterSaved(false);
                }}
                data-ocid="staff_account.confirm_password_input"
              />
            </div>
            {passwordSaved ? (
              <SuccessBanner
                title="Password updated successfully"
                description={
                  currentUser?.mustChangePassword
                    ? "Your password has been changed and you can continue using the staff portal."
                    : "Your new password is now active for future sign-ins."
                }
              />
            ) : null}
            <Button
              onClick={() => void handlePasswordChange()}
              disabled={isSavingPassword}
              className="w-full"
              data-ocid="staff_account.save_password_button"
            >
              {isSavingPassword
                ? "Saving Password..."
                : currentUser?.mustChangePassword
                  ? "Save Changes"
                  : "Save New Password"}
            </Button>
          </div>
        </section>
      </div>

      {isMasterAdmin && (
        <section className="card-elevated rounded-2xl p-4 sm:p-6">
          <h2 className="font-display text-xl font-bold text-foreground">
            Master Admin Credentials
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Change the master admin username and password used to manage all
            staff access.
          </p>

          <div className="mt-5 grid gap-3 md:grid-cols-2 md:gap-4">
            <div className="space-y-1.5">
              <label className="text-sm font-medium text-foreground">
                Current Username
              </label>
              <Input
                value={masterCurrentUsername}
                onChange={(event) => {
                  setMasterCurrentUsername(event.target.value);
                  setMasterSaved(false);
                }}
                data-ocid="staff_account.master_current_username_input"
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-sm font-medium text-foreground">
                Current Password
              </label>
              <Input
                type="password"
                value={masterCurrentPassword}
                onChange={(event) => {
                  setMasterCurrentPassword(event.target.value);
                  setMasterSaved(false);
                }}
                data-ocid="staff_account.master_current_password_input"
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-sm font-medium text-foreground">
                New Username
              </label>
              <Input
                value={masterNewUsername}
                onChange={(event) => {
                  setMasterNewUsername(event.target.value);
                  setMasterSaved(false);
                }}
                data-ocid="staff_account.master_new_username_input"
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-sm font-medium text-foreground">
                New Password
              </label>
              <Input
                type="password"
                value={masterNewPassword}
                onChange={(event) => {
                  setMasterNewPassword(event.target.value);
                  setMasterSaved(false);
                }}
                data-ocid="staff_account.master_new_password_input"
              />
            </div>
            <div className="space-y-1.5 md:col-span-2">
              <label className="text-sm font-medium text-foreground">
                Confirm New Master Password
              </label>
              <Input
                type="password"
                value={masterConfirmPassword}
                onChange={(event) => {
                  setMasterConfirmPassword(event.target.value);
                  setMasterSaved(false);
                }}
                data-ocid="staff_account.master_confirm_password_input"
              />
            </div>
          </div>

          <div className="mt-5 flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
            {masterSaved ? (
              <SuccessBanner
                title="Master admin credentials updated"
                description="The master admin username and password have been saved successfully."
              />
            ) : (
              <p className="text-xs text-muted-foreground">
                If the master admin login is forgotten completely, use the
                restore button on the login page to return to the default
                credentials.
              </p>
            )}
            <Button
              onClick={() => void handleMasterUpdate()}
              disabled={isSavingMaster}
              className="w-full sm:w-auto"
              data-ocid="staff_account.master_save_button"
            >
              {isSavingMaster
                ? "Updating Master Admin..."
                : "Update Master Admin"}
            </Button>
          </div>
        </section>
      )}
    </div>
  );
}
