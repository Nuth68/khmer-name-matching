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
  loginAccount,
  logoutSession,
  refreshSession,
  type AuthUser,
  type LoginPayload,
} from "../utils/authApi";

type AuthContextValue = {
  user: AuthUser | null;
  accessToken: string | null;
  isInitializing: boolean;
  isAuthenticated: boolean;
  login: (payload: LoginPayload) => Promise<AuthUser>;
  logout: () => Promise<void>;
  refresh: () => Promise<boolean>;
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

  useEffect(() => {
    const handleSidebarLogout = () => {
      void logout();
    };
    window.addEventListener("k-id:logout", handleSidebarLogout);
    return () => window.removeEventListener("k-id:logout", handleSidebarLogout);
  }, [logout]);

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      accessToken,
      isInitializing,
      isAuthenticated: Boolean(user && (accessToken || DEV_AUTH_BYPASS)),
      login,
      logout,
      refresh,
    }),
    [user, accessToken, isInitializing, login, logout, refresh],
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
