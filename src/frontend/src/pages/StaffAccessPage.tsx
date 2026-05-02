import { EmptyState } from "@/components/EmptyState";
import { PageHeader } from "@/components/PageHeader";
import { ProtectedRoute } from "@/components/ProtectedRoute";
import { SuccessBanner } from "@/components/SuccessBanner";
import { StaffLayout } from "@/components/StaffLayout";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import {
  STAFF_PERMISSION_LABELS,
  type StaffUser,
  useStaffAuth,
} from "@/hooks/useStaffAuth";
import { ShieldCheck, UserPlus, Users } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";

type EditablePermissions = {
  followups: boolean;
  reactivations: boolean;
  activated: boolean;
};

const DEFAULT_PERMISSIONS: EditablePermissions = {
  followups: true,
  reactivations: true,
  activated: true,
};

const permissionKeys = [
  "followups",
  "reactivations",
  "activated",
] as const;

export default function StaffAccessPage() {
  return (
    <ProtectedRoute requiredPermission="accessControl">
      <StaffLayout title="Access Control">
        <StaffAccessContent />
      </StaffLayout>
    </ProtectedRoute>
  );
}

function StaffAccessContent() {
  const { createUser, users } = useStaffAuth();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [permissions, setPermissions] =
    useState<EditablePermissions>(DEFAULT_PERMISSIONS);
  const [isCreating, setIsCreating] = useState(false);
  const [createError, setCreateError] = useState("");

  const managedUsers = useMemo(
    () => users.filter((user) => !user.isMasterAdmin),
    [users],
  );

  async function handleCreateUser() {
    const normalizedUsername = username.trim();
    if (!normalizedUsername) {
      setCreateError("Enter a username for the new staff user.");
      return;
    }

    if (!password.trim()) {
      setCreateError("Enter a temporary password for the new staff user.");
      return;
    }

    if (password.trim().length < 6) {
      setCreateError("Temporary password must be at least 6 characters.");
      return;
    }

    if (
      users.some(
        (user) => user.username.toLowerCase() === normalizedUsername.toLowerCase(),
      )
    ) {
      setCreateError("That username already exists. Choose a different one.");
      return;
    }

    setCreateError("");
    setIsCreating(true);

    try {
      await createUser({ username: normalizedUsername, password, permissions });
      setUsername("");
      setPassword("");
      setPermissions(DEFAULT_PERMISSIONS);
      toast.success("Staff user created successfully.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not add user.");
    } finally {
      setIsCreating(false);
    }
  }

  function togglePermission(key: keyof EditablePermissions) {
    setCreateError("");
    setPermissions((current) => ({
      ...current,
      [key]: !current[key],
    }));
  }

  return (
    <div className="space-y-6" data-ocid="staff_access.page">
      <PageHeader
        title="Access Control"
        description="Create staff users, assign the areas they can access, and manage temporary passwords for internal portal use."
      />

      <div className="grid gap-3 md:grid-cols-3 md:gap-4">
        <div className="rounded-2xl border border-border bg-card p-5 shadow-sm">
          <p className="text-xs uppercase tracking-widest text-muted-foreground">
            Staff Users
          </p>
          <p className="mt-2 text-3xl font-display font-bold text-foreground">
            {managedUsers.length}
          </p>
        </div>
        <div className="rounded-2xl border border-border bg-card p-5 shadow-sm">
          <p className="text-xs uppercase tracking-widest text-muted-foreground">
            Must Change Password
          </p>
          <p className="mt-2 text-3xl font-display font-bold text-foreground">
            {managedUsers.filter((user) => user.mustChangePassword).length}
          </p>
        </div>
        <div className="rounded-2xl border border-border bg-card p-5 shadow-sm">
          <p className="text-xs uppercase tracking-widest text-muted-foreground">
            Access Model
          </p>
          <p className="mt-2 text-sm font-semibold text-foreground">
            One master admin with managed staff restrictions
          </p>
        </div>
      </div>

      <section className="card-elevated rounded-2xl p-4 sm:p-6">
        <div className="flex items-start gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-full bg-primary/10 text-primary">
            <UserPlus className="h-5 w-5" />
          </div>
          <div>
            <h2 className="font-display text-xl font-bold text-foreground">
              Add Staff User
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Create a username, set a temporary password, and choose the staff
              portal areas that user can access.
            </p>
          </div>
        </div>

        <div className="mt-5 grid gap-3 md:grid-cols-2 md:gap-4">
          <div className="space-y-1.5">
            <label className="text-sm font-medium text-foreground">
              Username
            </label>
            <Input
              value={username}
              onChange={(event) => {
                setUsername(event.target.value);
                setCreateError("");
              }}
              data-ocid="staff_access.create.username_input"
            />
          </div>
          <div className="space-y-1.5">
            <label className="text-sm font-medium text-foreground">
              Temporary Password
            </label>
            <Input
              type="password"
              value={password}
              onChange={(event) => {
                setPassword(event.target.value);
                setCreateError("");
              }}
              data-ocid="staff_access.create.password_input"
            />
            <p className="text-xs text-muted-foreground">
              Use at least 6 characters for the temporary password.
            </p>
          </div>
        </div>

        {createError ? (
          <div className="mt-4 rounded-lg border border-destructive/20 bg-destructive/5 px-3 py-2 text-sm text-destructive">
            {createError}
          </div>
        ) : null}

        <div className="mt-5">
          <p className="text-sm font-medium text-foreground">Allowed Areas</p>
          <div className="mt-3 grid gap-2 sm:grid-cols-3 sm:gap-3">
            {permissionKeys.map((key) => (
              <label
                key={key}
                className="flex items-center gap-3 rounded-xl border border-border bg-muted/20 px-4 py-3 text-sm text-foreground"
              >
                <Checkbox
                  checked={permissions[key]}
                  onCheckedChange={() => togglePermission(key)}
                  data-ocid={`staff_access.create.permission.${key}`}
                />
                {STAFF_PERMISSION_LABELS[key]}
              </label>
            ))}
          </div>
        </div>

        <div className="mt-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-xs text-muted-foreground">
            New staff users are prompted to change their password after their
            first sign-in or after any admin reset.
          </p>
          <Button
            onClick={() => void handleCreateUser()}
            disabled={isCreating}
            className="w-full sm:w-auto"
            data-ocid="staff_access.create.submit_button"
          >
            {isCreating ? "Creating User..." : "Create Staff User"}
          </Button>
        </div>
      </section>

      <section className="space-y-4">
        <div className="flex items-start gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-full bg-primary/10 text-primary">
            <Users className="h-5 w-5" />
          </div>
          <div>
            <h2 className="font-display text-xl font-bold text-foreground">
              Managed Staff Accounts
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Update usernames, change restrictions, reset passwords, or remove
              users from the portal.
            </p>
          </div>
        </div>

        {managedUsers.length === 0 ? (
          <EmptyState
            icon={Users}
            title="No staff users created yet"
            description="Use the form above to add the first staff account and assign access restrictions."
          />
        ) : (
          managedUsers.map((user) => <ManagedUserCard key={user.id} user={user} />)
        )}
      </section>
    </div>
  );
}

function ManagedUserCard({ user }: { user: StaffUser }) {
  const { deleteUser, resetUserPassword, updateUserAccess } = useStaffAuth();
  const [username, setUsername] = useState(user.username);
  const [permissions, setPermissions] = useState<EditablePermissions>({
    followups: user.permissions.followups,
    reactivations: user.permissions.reactivations,
    activated: user.permissions.activated,
  });
  const [newPassword, setNewPassword] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [isResetting, setIsResetting] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState(false);
  const [resetSuccess, setResetSuccess] = useState(false);
  const [saveError, setSaveError] = useState("");
  const [resetError, setResetError] = useState("");

  useEffect(() => {
    setUsername(user.username);
    setPermissions({
      followups: user.permissions.followups,
      reactivations: user.permissions.reactivations,
      activated: user.permissions.activated,
    });
  }, [user.permissions.activated, user.permissions.followups, user.permissions.reactivations, user.username]);

  function togglePermission(key: keyof EditablePermissions) {
    setSaveSuccess(false);
    setSaveError("");
    setPermissions((current) => ({
      ...current,
      [key]: !current[key],
    }));
  }

  async function handleSave() {
    const normalizedUsername = username.trim();
    if (!normalizedUsername) {
      setSaveError("Username cannot be empty.");
      return;
    }

    setSaveError("");
    setIsSaving(true);

    try {
      await updateUserAccess({
        userId: user.id,
        username: normalizedUsername,
        permissions,
      });
      setSaveSuccess(true);
      toast.success("Staff access updated.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Update failed.");
    } finally {
      setIsSaving(false);
    }
  }

  async function handleResetPassword() {
    if (!newPassword.trim()) {
      setResetError("Enter a temporary password before resetting.");
      return;
    }

    if (newPassword.trim().length < 6) {
      setResetError("Temporary password must be at least 6 characters.");
      return;
    }

    setResetError("");
    setIsResetting(true);

    try {
      await resetUserPassword({
        userId: user.id,
        newPassword,
      });
      setNewPassword("");
      setSaveSuccess(false);
      setResetSuccess(true);
      toast.success("Password reset saved. The user must change it next login.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Reset failed.");
    } finally {
      setIsResetting(false);
    }
  }

  function handleDelete() {
    setIsDeleting(true);

    try {
      deleteUser(user.id);
      toast.success("Staff user removed.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Delete failed.");
    } finally {
      setIsDeleting(false);
    }
  }

  return (
    <div className="card-elevated rounded-2xl p-4 sm:p-6" data-ocid={`staff_access.user.${user.id}`}>
      <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-start sm:justify-between">
        <div>
          <h3 className="font-display text-lg font-bold text-foreground">
            {user.username}
          </h3>
          <p className="mt-1 text-xs uppercase tracking-widest text-muted-foreground">
            {user.mustChangePassword ? "Password change required" : "Active"}
          </p>
        </div>
        <Button
          variant="outline"
          onClick={handleDelete}
          disabled={isDeleting}
          className="w-full text-destructive hover:text-destructive sm:w-auto"
          data-ocid={`staff_access.user.${user.id}.delete_button`}
        >
          {isDeleting ? "Removing..." : "Remove User"}
        </Button>
      </div>

      <div className="mt-5 grid gap-4 xl:grid-cols-[1.1fr_0.9fr]">
        <div className="space-y-4 rounded-2xl border border-border bg-muted/20 p-4">
          <div className="space-y-1.5">
            <label className="text-sm font-medium text-foreground">
              Username
            </label>
            <Input
              value={username}
              onChange={(event) => {
                setUsername(event.target.value);
                setSaveSuccess(false);
                setSaveError("");
              }}
              data-ocid={`staff_access.user.${user.id}.username_input`}
            />
          </div>

          {saveError ? (
            <div className="rounded-lg border border-destructive/20 bg-destructive/5 px-3 py-2 text-sm text-destructive">
              {saveError}
            </div>
          ) : null}

          <div>
            <p className="text-sm font-medium text-foreground">
              Access Restrictions
            </p>
            <div className="mt-2 flex flex-wrap gap-2">
              {permissionKeys
                .filter((key) => permissions[key])
                .map((key) => (
                  <span
                    key={key}
                    className="rounded-full bg-primary/10 px-3 py-1 text-xs font-semibold text-primary"
                  >
                    {STAFF_PERMISSION_LABELS[key]}
                  </span>
                ))}
            </div>
            <div className="mt-3 grid gap-2 sm:grid-cols-3 sm:gap-3">
              {permissionKeys.map((key) => (
                <label
                  key={key}
                  className="flex items-center gap-3 rounded-xl border border-border bg-card px-3 py-3 text-sm text-foreground sm:px-4"
                >
                  <Checkbox
                    checked={permissions[key]}
                    onCheckedChange={() => togglePermission(key)}
                    data-ocid={`staff_access.user.${user.id}.permission.${key}`}
                  />
                  {STAFF_PERMISSION_LABELS[key]}
                </label>
              ))}
            </div>
          </div>

          <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
            {saveSuccess ? (
              <SuccessBanner
                title="Access changes saved"
                description="This staff user can now sign in with the updated restrictions."
                className="sm:max-w-[20rem]"
              />
            ) : (
              <div className="text-xs text-muted-foreground">
                Update the username or restrictions, then save the changes.
              </div>
            )}

            <Button
              onClick={() => void handleSave()}
              disabled={isSaving}
              className="w-full sm:w-auto"
              data-ocid={`staff_access.user.${user.id}.save_button`}
            >
              {isSaving ? "Saving..." : "Save Access Changes"}
            </Button>
          </div>
        </div>

        <div className="rounded-2xl border border-border bg-card p-4">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-full bg-primary/10 text-primary">
              <ShieldCheck className="h-4 w-4" />
            </div>
            <div>
              <h4 className="font-semibold text-foreground">Reset Password</h4>
              <p className="mt-1 text-sm text-muted-foreground">
                Set a new temporary password for this user.
              </p>
            </div>
          </div>

          <div className="mt-4 space-y-1.5">
            <label className="text-sm font-medium text-foreground">
              New Temporary Password
            </label>
            <Input
              type="password"
              value={newPassword}
              onChange={(event) => {
                setNewPassword(event.target.value);
                setResetError("");
                setResetSuccess(false);
              }}
              data-ocid={`staff_access.user.${user.id}.reset_password_input`}
            />
            <p className="text-xs text-muted-foreground">
              Use at least 6 characters. The user will be forced to change it at next login.
            </p>
          </div>

          {resetError ? (
            <div className="mt-3 rounded-lg border border-destructive/20 bg-destructive/5 px-3 py-2 text-sm text-destructive">
              {resetError}
            </div>
          ) : null}

          {resetSuccess ? (
            <SuccessBanner
              title="Temporary password reset completed"
              description="The user will be required to change this password at their next login."
              className="mt-3"
            />
          ) : null}

          <Button
            onClick={() => void handleResetPassword()}
            disabled={isResetting}
            className="mt-4 w-full"
            data-ocid={`staff_access.user.${user.id}.reset_password_button`}
          >
            {isResetting ? "Resetting..." : "Reset Password"}
          </Button>
        </div>
      </div>
    </div>
  );
}
