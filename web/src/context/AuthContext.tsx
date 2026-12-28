import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import {
  fetchCurrentUser,
  loginAccount,
  logoutSession,
  refreshSession,
  updateCurrentUser,
  type AuthUser,
  type LoginPayload,
  type ProfileUpdate,
} from "../utils/authApi";

type AuthContextValue = {
  user: AuthUser | null;
  accessToken: string | null;
  isInitializing: boolean;
  isAuthenticated: boolean;
  login: (payload: LoginPayload) => Promise<AuthUser>;
  logout: () => Promise<void>;
  refresh: () => Promise<boolean>;
  refreshUser: () => Promise<void>;
  updateProfile: (profile: ProfileUpdate) => Promise<AuthUser>;
};

const AuthContext = createContext<AuthContextValue | null>(null);

const DEV_AUTH_BYPASS = import.meta.env.VITE_DEV_AUTH_BYPASS === "true";

const DEV_FALLBACK_USER: AuthUser = {
  id: "00000000-0000-0000-0000-000000000001",
  fullName: "Local Dev Admin",
  email: "admin@local.test",
  role: "ADMIN",
  status: "ACTIVE",
  createdAt: new Date(0).toISOString(),
  organization: "K-ID Local",
};

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(DEV_AUTH_BYPASS ? DEV_FALLBACK_USER : null);
  const [accessToken, setAccessToken] = useState<string | null>(null);
  const [isInitializing, setIsInitializing] = useState(!DEV_AUTH_BYPASS);

  const refresh = useCallback(async (): Promise<boolean> => {
    try {
      const data = await refreshSession();
      setAccessToken(data.accessToken);
      setUser(data.user);
      return true;
    } catch {
      setAccessToken(null);
      setUser(null);
      return false;
    }
  }, []);

  useEffect(() => {
    if (DEV_AUTH_BYPASS) return;
    let active = true;
    void (async () => {
      try {
        const data = await refreshSession();
        if (active) {
          setAccessToken(data.accessToken);
          setUser(data.user);
        }
      } catch {
        if (active) {
          setAccessToken(null);
          setUser(null);
        }
      } finally {
        if (active) setIsInitializing(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  const login = useCallback(async (payload: LoginPayload): Promise<AuthUser> => {
    const data = await loginAccount(payload);
    setAccessToken(data.accessToken);
    setUser(data.user);
    return data.user;
  }, []);

  const refreshUser = useCallback(async (): Promise<void> => {
    if (!accessToken) return;
    setUser(await fetchCurrentUser(accessToken));
  }, [accessToken]);

  const updateProfile = useCallback(async (profile: ProfileUpdate): Promise<AuthUser> => {
    if (!accessToken) throw new Error("Sign in to update your profile.");
    const updated = await updateCurrentUser(accessToken, profile);
    setUser(updated);
    return updated;
  }, [accessToken]);

  const logout = useCallback(async (): Promise<void> => {
    try {
      await logoutSession();
    } catch {
      // Clear local session even if backend session is already expired
    } finally {
      setAccessToken(null);
      setUser(null);
    }
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      accessToken,
      isInitializing,
      isAuthenticated: Boolean(user && (accessToken || DEV_AUTH_BYPASS)),
      login,
      logout,
      refresh,
      refreshUser,
      updateProfile,
    }),
    [user, accessToken, isInitializing, login, logout, refresh, refreshUser, updateProfile],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used inside AuthProvider");
  }
  return ctx;
}
