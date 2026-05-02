import { createActor, type StaffPermissions, type StaffUser } from "@/backend";
import envConfig from "../../env.json";
import { useActor } from "@caffeineai/core-infrastructure";
import { logAuditAction } from "@/lib/auditLog";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";

export type StaffPermission =
  | "followups"
  | "reactivations"
  | "activated"
  | "accessControl";

export type { StaffPermissions, StaffUser };
type StoredStaffUser = StaffUser & { passwordHash?: string };

interface StaffSession {
  userId: string;
  loggedInAt: string;
}

interface CreateStaffUserInput {
  username: string;
  password: string;
  permissions: Pick<
    StaffPermissions,
    "followups" | "reactivations" | "activated"
  >;
}

interface UpdateStaffUserAccessInput {
  userId: string;
  username: string;
  permissions: Pick<
    StaffPermissions,
    "followups" | "reactivations" | "activated"
  >;
}

interface ResetUserPasswordInput {
  userId: string;
  newPassword: string;
}

interface UpdateMasterCredentialsInput {
  currentUsername: string;
  currentPassword: string;
  newUsername: string;
  newPassword: string;
}

interface StaffAuthContextValue {
  isAuthenticated: boolean;
  isLoading: boolean;
  currentUser: StaffUser | null;
  users: StaffUser[];
  isMasterAdmin: boolean;
  login: (username: string, password: string) => Promise<string>;
  logout: () => void;
  createUser: (input: CreateStaffUserInput) => Promise<void>;
  updateUserAccess: (input: UpdateStaffUserAccessInput) => Promise<void>;
  resetUserPassword: (input: ResetUserPasswordInput) => Promise<void>;
  deleteUser: (userId: string) => void;
  changeOwnPassword: (
    currentPassword: string,
    nextPassword: string,
  ) => Promise<void>;
  updateMasterCredentials: (
    input: UpdateMasterCredentialsInput,
  ) => Promise<void>;
  restoreMasterAdminDefaults: () => Promise<void>;
  hasPermission: (permission: StaffPermission) => boolean;
  hasAnyPermission: (permissions: StaffPermission[]) => boolean;
  getDefaultStaffRoute: () => string;
}

interface StoredAuthState {
  users: StoredStaffUser[];
  session: StaffSession | null;
}

const HAS_BACKEND_CONFIG =
  envConfig.backend_host !== "undefined" &&
  envConfig.backend_canister_id !== "undefined";

const STAFF_AUTH_STORAGE_KEY = "bcb-staff-auth-v1";
const STAFF_SESSION_TOKEN_STORAGE_KEY = "bcb-staff-session-token-v2";
export const DEFAULT_MASTER_ADMIN_USERNAME = "D@rmant";
export const DEFAULT_MASTER_ADMIN_PASSWORD = "D@rmant@$%&";

const StaffAuthContext = createContext<StaffAuthContextValue | null>(null);

export const STAFF_PERMISSION_LABELS: Record<StaffPermission, string> = {
  followups: "Follow-Ups",
  reactivations: "Online Reactivations",
  activated: "Activated Accounts",
  accessControl: "Access Control",
};

function normalizeUsername(value: string) {
  return value.trim().toLowerCase();
}

function createId() {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return crypto.randomUUID();
  }

  return `staff_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

async function hashSecret(secret: string) {
  const data = new TextEncoder().encode(secret.trim());
  const digest = await crypto.subtle.digest("SHA-256", data);
  return Array.from(new Uint8Array(digest))
    .map((value) => value.toString(16).padStart(2, "0"))
    .join("");
}

function fullPermissions(): StaffPermissions {
  return {
    followups: true,
    reactivations: true,
    activated: true,
    accessControl: true,
  };
}

function sanitizePermissions(
  permissions: Partial<StaffPermissions> | undefined,
  isMasterAdmin: boolean,
): StaffPermissions {
  if (isMasterAdmin) {
    return fullPermissions();
  }

  return {
    followups: Boolean(permissions?.followups),
    reactivations: Boolean(permissions?.reactivations),
    activated: Boolean(permissions?.activated),
    accessControl: false,
  };
}

function hasPortalAccess(
  permissions: Pick<StaffPermissions, "followups" | "reactivations" | "activated">,
) {
  return permissions.followups || permissions.reactivations || permissions.activated;
}

function getDefaultStaffRouteForUser(user: StaffUser | null) {
  if (!user) {
    return "/staff/login";
  }

  if (user.isMasterAdmin) {
    return "/staff/access";
  }

  if (user.permissions.followups) {
    return "/staff/followups";
  }

  if (user.permissions.reactivations) {
    return "/staff/reactivations";
  }

  if (user.permissions.activated) {
    return "/staff/activated";
  }

  return "/staff/account";
}

function validateUsername(username: string) {
  const trimmed = username.trim();

  if (trimmed.length < 3) {
    throw new Error("Username must be at least 3 characters long.");
  }

  return trimmed;
}

function validatePassword(password: string) {
  const trimmed = password.trim();

  if (trimmed.length < 6) {
    throw new Error("Password must be at least 6 characters long.");
  }

  return trimmed;
}

function ensureUniqueUsername(
  users: StoredStaffUser[],
  username: string,
  excludeUserId?: string,
) {
  const normalized = normalizeUsername(username);
  const exists = users.some(
    (user) =>
      user.id !== excludeUserId &&
      normalizeUsername(user.username) === normalized,
  );

  if (exists) {
    throw new Error("That username is already in use.");
  }
}

function persistLocalState(users: StoredStaffUser[], session: StaffSession | null) {
  const payload: StoredAuthState = { users, session };
  localStorage.setItem(STAFF_AUTH_STORAGE_KEY, JSON.stringify(payload));
}

async function buildDefaultMasterAdmin(): Promise<StoredStaffUser> {
  const timestamp = new Date().toISOString();
  return {
    id: "master-admin",
    username: DEFAULT_MASTER_ADMIN_USERNAME,
    passwordHash: await hashSecret(DEFAULT_MASTER_ADMIN_PASSWORD),
    isMasterAdmin: true,
    permissions: fullPermissions(),
    mustChangePassword: false,
    createdAt: timestamp,
    updatedAt: timestamp,
    active: true,
  } as StaffUser;
}

async function loadLocalStoredState(): Promise<StoredAuthState> {
  const fallbackMaster = await buildDefaultMasterAdmin();
  const raw = localStorage.getItem(STAFF_AUTH_STORAGE_KEY);

  if (!raw) {
    return { users: [fallbackMaster], session: null };
  }

  try {
    const parsed = JSON.parse(raw) as Partial<StoredAuthState>;
    const parsedUsers = Array.isArray(parsed.users)
      ? parsed.users.reduce<StoredStaffUser[]>((accumulator, user) => {
          if (!user || typeof user !== "object") {
            return accumulator;
          }

          if (
            typeof user.id !== "string" ||
            typeof user.username !== "string" ||
            typeof user.passwordHash !== "string"
          ) {
            return accumulator;
          }

          const isMasterAdmin = Boolean(user.isMasterAdmin);
          const createdAt =
            typeof user.createdAt === "string"
              ? user.createdAt
              : new Date().toISOString();
          const updatedAt =
            typeof user.updatedAt === "string" ? user.updatedAt : createdAt;

          accumulator.push({
            id: user.id,
            username: user.username,
            passwordHash: user.passwordHash,
            isMasterAdmin,
            permissions: sanitizePermissions(user.permissions, isMasterAdmin),
            mustChangePassword: Boolean(user.mustChangePassword),
            createdAt,
            updatedAt,
            active: user.active !== false,
          });

          return accumulator;
        }, [])
      : [];

    const hasMaster = parsedUsers.some((user) => user.isMasterAdmin);
    const users = hasMaster
      ? parsedUsers.map((user) =>
          user.isMasterAdmin
            ? { ...user, permissions: fullPermissions(), active: true }
            : user,
        )
      : [fallbackMaster, ...parsedUsers];

    const session =
      parsed.session &&
      typeof parsed.session.userId === "string" &&
      users.some((user) => user.id === parsed.session?.userId)
        ? {
            userId: parsed.session.userId,
            loggedInAt:
              typeof parsed.session.loggedInAt === "string"
                ? parsed.session.loggedInAt
                : new Date().toISOString(),
          }
        : null;

    return { users, session };
  } catch {
    return { users: [fallbackMaster], session: null };
  }
}

function readBackendSessionToken() {
  if (typeof window === "undefined") return null;
  return window.localStorage.getItem(STAFF_SESSION_TOKEN_STORAGE_KEY);
}

function writeBackendSessionToken(token: string | null) {
  if (typeof window === "undefined") return;
  if (token) {
    window.localStorage.setItem(STAFF_SESSION_TOKEN_STORAGE_KEY, token);
  } else {
    window.localStorage.removeItem(STAFF_SESSION_TOKEN_STORAGE_KEY);
  }
}

function requireLocalPasswordHash(user: StoredStaffUser) {
  if (typeof user.passwordHash !== "string") {
    throw new Error("This staff account is missing local sign-in details.");
  }

  return user.passwordHash;
}

export function StaffAuthProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const { actor, isFetching } = useActor(createActor);
  const [users, setUsers] = useState<StoredStaffUser[]>([]);
  const [session, setSession] = useState<StaffSession | null>(null);
  const [currentUser, setCurrentUser] = useState<StoredStaffUser | null>(null);
  const [sessionToken, setSessionToken] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const shouldUseBackend = HAS_BACKEND_CONFIG && Boolean(actor);

  const commitLocalState = useCallback(
    (nextUsers: StoredStaffUser[], nextSession: StaffSession | null) => {
      setUsers(nextUsers);
      setSession(nextSession);
      setCurrentUser(
        nextUsers.find((user) => user.id === nextSession?.userId) ?? null,
      );
      persistLocalState(nextUsers, nextSession);
    },
    [],
  );

  const refreshState = useCallback(async () => {
    setIsLoading(true);

    if (!HAS_BACKEND_CONFIG) {
      const stored = await loadLocalStoredState();
      setUsers(stored.users);
      setSession(stored.session);
      setCurrentUser(
        stored.users.find((user) => user.id === stored.session?.userId) ?? null,
      );
      setSessionToken(null);
      persistLocalState(stored.users, stored.session);
      setIsLoading(false);
      return;
    }

    if (!actor) {
      const stored = await loadLocalStoredState();
      setUsers(stored.users);
      setSession(stored.session);
      setCurrentUser(
        stored.users.find((user) => user.id === stored.session?.userId) ?? null,
      );
      setSessionToken(null);
      persistLocalState(stored.users, stored.session);
      setIsLoading(false);
      return;
    }

    const token = readBackendSessionToken();
    if (!token) {
      setUsers([]);
      setSession(null);
      setCurrentUser(null);
      setSessionToken(null);
      setIsLoading(false);
      return;
    }

    const backendSession = await actor.getStaffSession(token);
    if (!backendSession) {
      writeBackendSessionToken(null);
      setUsers([]);
      setSession(null);
      setCurrentUser(null);
      setSessionToken(null);
      setIsLoading(false);
      return;
    }

    const user = {
      ...backendSession.user,
      permissions: sanitizePermissions(
        backendSession.user.permissions,
        backendSession.user.isMasterAdmin,
      ),
    };

    setCurrentUser(user);
    setSessionToken(backendSession.token);
    setSession(null);

    if (user.isMasterAdmin) {
      setUsers(await actor.getStaffUsers(backendSession.token));
    } else {
      setUsers([user]);
    }

    setIsLoading(false);
  }, [actor]);

  useEffect(() => {
    if (isFetching) {
      return;
    }
    void refreshState();
  }, [isFetching, refreshState]);

  useEffect(() => {
    function handleStorage(event: StorageEvent) {
      if (
        event.key === STAFF_AUTH_STORAGE_KEY ||
        event.key === STAFF_SESSION_TOKEN_STORAGE_KEY
      ) {
        void refreshState();
      }
    }

    window.addEventListener("storage", handleStorage);
    return () => window.removeEventListener("storage", handleStorage);
  }, [refreshState]);

  const logout = useCallback(() => {
    if (!shouldUseBackend) {
      commitLocalState(users, null);
      if (currentUser) {
        logAuditAction({
          actorType: currentUser.isMasterAdmin ? "masterAdmin" : "staff",
          actorName: currentUser.username,
          area: "staffAuth",
          action: "staff.logout",
          summary: `${currentUser.username} logged out of the staff portal.`,
        });
      }
      return;
    }

    const token = readBackendSessionToken();
    writeBackendSessionToken(null);
    setUsers([]);
    setSession(null);
    setCurrentUser(null);
    setSessionToken(null);
    if (currentUser) {
      logAuditAction({
        actorType: currentUser.isMasterAdmin ? "masterAdmin" : "staff",
        actorName: currentUser.username,
        area: "staffAuth",
        action: "staff.logout",
        summary: `${currentUser.username} logged out of the staff portal.`,
      });
    }
    if (actor && token) {
      void actor.logoutStaff(token);
    }
  }, [actor, commitLocalState, currentUser, shouldUseBackend, users]);

  const hasPermission = useCallback(
    (permission: StaffPermission) => {
      if (!currentUser) {
        return false;
      }

      if (currentUser.isMasterAdmin) {
        return true;
      }

      return currentUser.permissions[permission];
    },
    [currentUser],
  );

  const hasAnyPermission = useCallback(
    (permissions: StaffPermission[]) =>
      permissions.some((permission) => hasPermission(permission)),
    [hasPermission],
  );

  const getDefaultStaffRoute = useCallback(() => {
    return getDefaultStaffRouteForUser(currentUser);
  }, [currentUser]);

  const ensureActor = useCallback(() => {
    if (!actor) {
      throw new Error("Staff backend is unavailable right now.");
    }
    return actor;
  }, [actor]);

  const ensureToken = useCallback(() => {
    const token = sessionToken ?? readBackendSessionToken();
    if (!token) {
      throw new Error("Your staff session has expired. Please sign in again.");
    }
    return token;
  }, [sessionToken]);

  const login = useCallback(
    async (username: string, password: string) => {
      const cleanedUsername = username.trim();
      const cleanedPassword = password.trim();

      if (!cleanedUsername || !cleanedPassword) {
        throw new Error("Enter both username and password.");
      }

      if (!shouldUseBackend) {
        const user = users.find(
          (entry) =>
            normalizeUsername(entry.username) === normalizeUsername(cleanedUsername),
        );

        if (!user) {
          throw new Error("Invalid username or password.");
        }

        const passwordHash = await hashSecret(cleanedPassword);

        if (passwordHash !== requireLocalPasswordHash(user)) {
          throw new Error("Invalid username or password.");
        }

        commitLocalState(users, {
          userId: user.id,
          loggedInAt: new Date().toISOString(),
        });
        logAuditAction({
          actorType: user.isMasterAdmin ? "masterAdmin" : "staff",
          actorName: user.username,
          area: "staffAuth",
          action: "staff.login",
          summary: `${user.username} logged in to the staff portal.`,
        });

        return getDefaultStaffRouteForUser(user);
      }

      const backend = ensureActor();
      const passwordHash = await hashSecret(cleanedPassword);
      const result = await backend.loginStaff(cleanedUsername, passwordHash);

      if (result.__kind__ === "err") {
        throw new Error(result.err);
      }

      writeBackendSessionToken(result.ok.token);
      setSessionToken(result.ok.token);
      setCurrentUser(result.ok.user);
      setSession(null);

      if (result.ok.user.isMasterAdmin) {
        setUsers(await backend.getStaffUsers(result.ok.token));
      } else {
        setUsers([result.ok.user]);
      }
      logAuditAction({
        actorType: result.ok.user.isMasterAdmin ? "masterAdmin" : "staff",
        actorName: result.ok.user.username,
        area: "staffAuth",
        action: "staff.login",
        summary: `${result.ok.user.username} logged in to the staff portal.`,
      });

      return getDefaultStaffRouteForUser(result.ok.user);
    },
    [commitLocalState, ensureActor, shouldUseBackend, users],
  );

  const createUser = useCallback(
    async (input: CreateStaffUserInput) => {
      if (!currentUser?.isMasterAdmin) {
        throw new Error("Only the master admin can add staff users.");
      }

      const username = validateUsername(input.username);
      const password = validatePassword(input.password);
      const permissions = sanitizePermissions(input.permissions, false);

      if (!hasPortalAccess(permissions)) {
        throw new Error("Select at least one portal area for the staff user.");
      }

      if (!shouldUseBackend) {
        ensureUniqueUsername(users, username);

        const timestamp = new Date().toISOString();
        const nextUser: StoredStaffUser = {
          id: createId(),
          username,
          passwordHash: await hashSecret(password),
          isMasterAdmin: false,
          permissions,
          mustChangePassword: true,
          createdAt: timestamp,
          updatedAt: timestamp,
          active: true,
        } as StaffUser;

        commitLocalState([...users, nextUser], session);
        logAuditAction({
          actorType: "masterAdmin",
          actorName: currentUser.username,
          area: "accessControl",
          action: "staff_user.created",
          summary: `Master admin created staff user ${username}.`,
          details: {
            username,
            followups: permissions.followups,
            reactivations: permissions.reactivations,
            activated: permissions.activated,
          },
        });
        return;
      }

      const backend = ensureActor();
      const token = ensureToken();
      const result = await backend.createStaffUser(
        token,
        username,
        await hashSecret(password),
        permissions,
      );

      if (result.__kind__ === "err") {
        throw new Error(result.err);
      }

      setUsers(await backend.getStaffUsers(token));
      logAuditAction({
        actorType: "masterAdmin",
        actorName: currentUser.username,
        area: "accessControl",
        action: "staff_user.created",
        summary: `Master admin created staff user ${username}.`,
        details: {
          username,
          followups: permissions.followups,
          reactivations: permissions.reactivations,
          activated: permissions.activated,
        },
      });
    },
    [commitLocalState, currentUser?.isMasterAdmin, ensureActor, ensureToken, session, shouldUseBackend, users],
  );

  const updateUserAccess = useCallback(
    async (input: UpdateStaffUserAccessInput) => {
      if (!currentUser?.isMasterAdmin) {
        throw new Error("Only the master admin can update user access.");
      }

      const username = validateUsername(input.username);
      const permissions = sanitizePermissions(input.permissions, false);

      if (!hasPortalAccess(permissions)) {
        throw new Error("Keep at least one staff portal area enabled.");
      }

      if (!shouldUseBackend) {
        const target = users.find((user) => user.id === input.userId);

        if (!target || target.isMasterAdmin) {
          throw new Error("That staff user could not be found.");
        }

        ensureUniqueUsername(users, username, target.id);

        const nextUsers = users.map((user) =>
          user.id === target.id
            ? {
                ...user,
                username,
                permissions,
                updatedAt: new Date().toISOString(),
              }
            : user,
        );

        commitLocalState(nextUsers, session);
        logAuditAction({
          actorType: "masterAdmin",
          actorName: currentUser.username,
          area: "accessControl",
          action: "staff_user.access_updated",
          summary: `Master admin updated access for ${username}.`,
          details: {
            username,
            followups: permissions.followups,
            reactivations: permissions.reactivations,
            activated: permissions.activated,
          },
        });
        return;
      }

      const backend = ensureActor();
      const token = ensureToken();
      const result = await backend.updateStaffUserAccess(
        token,
        input.userId,
        username,
        permissions,
      );

      if (result.__kind__ === "err") {
        throw new Error(result.err);
      }

      setUsers(await backend.getStaffUsers(token));
      logAuditAction({
        actorType: "masterAdmin",
        actorName: currentUser.username,
        area: "accessControl",
        action: "staff_user.access_updated",
        summary: `Master admin updated access for ${username}.`,
        details: {
          username,
          followups: permissions.followups,
          reactivations: permissions.reactivations,
          activated: permissions.activated,
        },
      });
    },
    [commitLocalState, currentUser?.isMasterAdmin, ensureActor, ensureToken, session, shouldUseBackend, users],
  );

  const resetUserPassword = useCallback(
    async (input: ResetUserPasswordInput) => {
      if (!currentUser?.isMasterAdmin) {
        throw new Error("Only the master admin can reset staff passwords.");
      }

      if (!shouldUseBackend) {
        const target = users.find((user) => user.id === input.userId);

        if (!target || target.isMasterAdmin) {
          throw new Error("That staff user could not be found.");
        }

        const passwordHash = await hashSecret(validatePassword(input.newPassword));

        const nextUsers = users.map((user) =>
          user.id === target.id
            ? {
                ...user,
                passwordHash,
                mustChangePassword: true,
                updatedAt: new Date().toISOString(),
              }
            : user,
        );

        commitLocalState(nextUsers, session);
        logAuditAction({
          actorType: "masterAdmin",
          actorName: currentUser.username,
          area: "accessControl",
          action: "staff_user.password_reset",
          summary: `Master admin reset password for ${target.username}.`,
          details: { username: target.username },
        });
        return;
      }

      const backend = ensureActor();
      const token = ensureToken();
      const result = await backend.resetStaffUserPassword(
        token,
        input.userId,
        await hashSecret(validatePassword(input.newPassword)),
      );

      if (result.__kind__ === "err") {
        throw new Error(result.err);
      }

      setUsers(await backend.getStaffUsers(token));
      const target = users.find((user) => user.id === input.userId);
      logAuditAction({
        actorType: "masterAdmin",
        actorName: currentUser.username,
        area: "accessControl",
        action: "staff_user.password_reset",
        summary: `Master admin reset password for ${target?.username ?? input.userId}.`,
        details: { username: target?.username ?? input.userId },
      });
    },
    [commitLocalState, currentUser?.isMasterAdmin, ensureActor, ensureToken, session, shouldUseBackend, users],
  );

  const deleteUser = useCallback(
    (userId: string) => {
      if (!currentUser?.isMasterAdmin) {
        throw new Error("Only the master admin can remove staff users.");
      }

      if (!shouldUseBackend) {
        const target = users.find((user) => user.id === userId);

        if (!target || target.isMasterAdmin) {
          throw new Error("That staff user could not be found.");
        }

        const nextUsers = users.filter((user) => user.id !== userId);
        const nextSession = session?.userId === userId ? null : session;

        commitLocalState(nextUsers, nextSession);
        logAuditAction({
          actorType: "masterAdmin",
          actorName: currentUser.username,
          area: "accessControl",
          action: "staff_user.deleted",
          summary: `Master admin removed staff user ${target.username}.`,
          details: { username: target.username },
        });
        return;
      }

      void (async () => {
        const backend = ensureActor();
        const token = ensureToken();
        const result = await backend.deleteStaffUser(token, userId);

        if (result.__kind__ === "err") {
          throw new Error(result.err);
        }

        setUsers(await backend.getStaffUsers(token));
        const target = users.find((user) => user.id === userId);
        logAuditAction({
          actorType: "masterAdmin",
          actorName: currentUser.username,
          area: "accessControl",
          action: "staff_user.deleted",
          summary: `Master admin removed staff user ${target?.username ?? userId}.`,
          details: { username: target?.username ?? userId },
        });
      })();
    },
    [commitLocalState, currentUser?.isMasterAdmin, ensureActor, ensureToken, session, shouldUseBackend, users],
  );

  const changeOwnPassword = useCallback(
    async (currentPassword: string, nextPassword: string) => {
      if (!currentUser) {
        throw new Error("You must be signed in to change your password.");
      }

      if (!shouldUseBackend) {
        if (!currentUser.mustChangePassword) {
          const currentHash = await hashSecret(currentPassword.trim());

          if (currentHash !== requireLocalPasswordHash(currentUser)) {
            throw new Error("Current password is incorrect.");
          }
        }

        const nextHash = await hashSecret(validatePassword(nextPassword));

        if (
          nextHash === requireLocalPasswordHash(currentUser)
        ) {
          throw new Error("Choose a different password from the current one.");
        }

        const nextUsers = users.map((user) =>
          user.id === currentUser.id
            ? {
                ...user,
                passwordHash: nextHash,
                mustChangePassword: false,
                updatedAt: new Date().toISOString(),
              }
            : user,
        );

        commitLocalState(nextUsers, session);
        logAuditAction({
          actorType: currentUser.isMasterAdmin ? "masterAdmin" : "staff",
          actorName: currentUser.username,
          area: "account",
          action: "staff.password_changed",
          summary: `${currentUser.username} changed their staff password.`,
        });
        return;
      }

      const backend = ensureActor();
      const token = ensureToken();
      const currentPasswordHash = await hashSecret(currentPassword.trim());
      const nextPasswordHash = await hashSecret(validatePassword(nextPassword));

      const result = await backend.changeOwnPassword(
        token,
        currentPasswordHash,
        nextPasswordHash,
      );

      if (result.__kind__ === "err") {
        throw new Error(result.err);
      }

      writeBackendSessionToken(result.ok.token);
      setSessionToken(result.ok.token);
      setCurrentUser(result.ok.user);
      setUsers(
        result.ok.user.isMasterAdmin
          ? await backend.getStaffUsers(result.ok.token)
          : [result.ok.user],
      );
      logAuditAction({
        actorType: result.ok.user.isMasterAdmin ? "masterAdmin" : "staff",
        actorName: result.ok.user.username,
        area: "account",
        action: "staff.password_changed",
        summary: `${result.ok.user.username} changed their staff password.`,
      });
    },
    [commitLocalState, currentUser, ensureActor, ensureToken, session, shouldUseBackend, users],
  );

  const updateMasterCredentials = useCallback(
    async (input: UpdateMasterCredentialsInput) => {
      if (!currentUser?.isMasterAdmin) {
        throw new Error("Only the master admin can change these credentials.");
      }

      if (!shouldUseBackend) {
        const currentUsername = input.currentUsername.trim();
        const currentPasswordHash = await hashSecret(input.currentPassword.trim());

        if (
          normalizeUsername(currentUsername) !==
            normalizeUsername(currentUser.username) ||
          currentPasswordHash !== requireLocalPasswordHash(currentUser)
        ) {
          throw new Error("Current master admin credentials are incorrect.");
        }

        const nextUsername = validateUsername(input.newUsername);
        const nextPasswordHash = await hashSecret(
          validatePassword(input.newPassword),
        );
        ensureUniqueUsername(users, nextUsername, currentUser.id);

        const nextUsers = users.map((user) =>
          user.id === currentUser.id
            ? {
                ...user,
                username: nextUsername,
                passwordHash: nextPasswordHash,
                mustChangePassword: false,
                permissions: fullPermissions(),
                updatedAt: new Date().toISOString(),
              }
            : user,
        );

        commitLocalState(nextUsers, session);
        logAuditAction({
          actorType: "masterAdmin",
          actorName: currentUser.username,
          area: "account",
          action: "master.credentials_updated",
          summary: "Master admin updated master login credentials.",
          details: {
            previousUsername: currentUser.username,
            newUsername: nextUsername,
          },
        });
        return;
      }

      const backend = ensureActor();
      const token = ensureToken();
      const result = await backend.updateMasterCredentials(
        token,
        input.currentUsername.trim(),
        await hashSecret(input.currentPassword.trim()),
        validateUsername(input.newUsername),
        await hashSecret(validatePassword(input.newPassword)),
      );

      if (result.__kind__ === "err") {
        throw new Error(result.err);
      }

      writeBackendSessionToken(result.ok.token);
      setSessionToken(result.ok.token);
      setCurrentUser(result.ok.user);
      setUsers(await backend.getStaffUsers(result.ok.token));
      logAuditAction({
        actorType: "masterAdmin",
        actorName: currentUser.username,
        area: "account",
        action: "master.credentials_updated",
        summary: "Master admin updated master login credentials.",
        details: {
          previousUsername: currentUser.username,
          newUsername: result.ok.user.username,
        },
      });
    },
    [commitLocalState, currentUser, ensureActor, ensureToken, session, shouldUseBackend, users],
  );

  const restoreMasterAdminDefaults = useCallback(async () => {
    if (!shouldUseBackend) {
      const defaultMaster = await buildDefaultMasterAdmin();
      const existingMaster = users.find((user) => user.isMasterAdmin);

      const nextUsers = existingMaster
        ? users.map((user) =>
            user.isMasterAdmin
              ? {
                  ...user,
                  username: defaultMaster.username,
                  passwordHash: defaultMaster.passwordHash,
                  permissions: fullPermissions(),
                  mustChangePassword: false,
                  updatedAt: new Date().toISOString(),
                }
              : user,
          )
        : [defaultMaster, ...users];

      commitLocalState(nextUsers, null);
      logAuditAction({
        actorType: "masterAdmin",
        actorName: currentUser?.username ?? "Master Admin",
        area: "account",
        action: "master.credentials_restored",
        summary: "Master admin credentials were restored to the default.",
      });
      return;
    }

    const backend = ensureActor();
    const result = await backend.restoreMasterAdminDefaults();
    if (result.__kind__ === "err") {
      throw new Error(result.err);
    }
    logout();
  }, [commitLocalState, ensureActor, logout, shouldUseBackend, users]);

  const value = useMemo<StaffAuthContextValue>(
    () => ({
      isAuthenticated: Boolean(currentUser),
      isLoading,
      currentUser,
      users,
      isMasterAdmin: Boolean(currentUser?.isMasterAdmin),
      login,
      logout,
      createUser,
      updateUserAccess,
      resetUserPassword,
      deleteUser,
      changeOwnPassword,
      updateMasterCredentials,
      restoreMasterAdminDefaults,
      hasPermission,
      hasAnyPermission,
      getDefaultStaffRoute,
    }),
    [
      changeOwnPassword,
      createUser,
      currentUser,
      deleteUser,
      getDefaultStaffRoute,
      hasAnyPermission,
      hasPermission,
      isLoading,
      login,
      logout,
      resetUserPassword,
      restoreMasterAdminDefaults,
      updateMasterCredentials,
      updateUserAccess,
      users,
    ],
  );

  return (
    <StaffAuthContext.Provider value={value}>
      {children}
    </StaffAuthContext.Provider>
  );
}

export function useStaffAuth() {
  const context = useContext(StaffAuthContext);

  if (!context) {
    throw new Error("useStaffAuth must be used within StaffAuthProvider.");
  }

  return context;
}
