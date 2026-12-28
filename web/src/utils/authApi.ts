export type BackendUserRole = "SUPERADMIN" | "ADMIN" | "REVIEWER" | "VIEWER";
export type AccountStatus = "PENDING" | "ACTIVE" | "REJECTED" | "SUSPENDED";
export type SidebarUserRole = "admin" | "analyst" | "reviewer";

export type AuthUser = {
  id: string;
  fullName: string;
  email: string;
  role: BackendUserRole;
  status: AccountStatus;
  createdAt: string;
  organization?: string | null;
  profileImageDataUrl?: string | null;
  jobTitle?: string | null;
  phone?: string | null;
};

export type ProfileUpdate = {
  fullName: string;
  email: string;
  jobTitle: string;
  phone: string;
  profileImageDataUrl?: string | null;
};

export type AuthTokenData = {
  accessToken: string;
  expiresIn: number;
  user: AuthUser;
};

export type LoginPayload = {
  email: string;
  password: string;
};

export class AuthApiError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(message: string, status: number, code = "AUTH_ERROR") {
    super(message);
    this.name = "AuthApiError";
    this.status = status;
    this.code = code;
  }
}

export function mapBackendRoleToSidebarRole(role: BackendUserRole): SidebarUserRole {
  if (role === "SUPERADMIN" || role === "ADMIN") return "admin";
  if (role === "REVIEWER") return "analyst";
  return "reviewer";
}

function getCsrfTokenFromCookie(): string | null {
  if (typeof document === "undefined") return null;
  const match = document.cookie.match(/(?:^|;\s*)(?:csrf_token|XSRF-TOKEN)=([^;]+)/);
  return match ? decodeURIComponent(match[1]) : null;
}

function parseErrorPayload(rawText: string, status: number): { code: string; message: string } {
  try {
    const parsed = JSON.parse(rawText) as {
      error?: string | { code?: string; message?: string };
      message?: string;
    };
    if (parsed.error && typeof parsed.error === "object") {
      return {
        code: parsed.error.code ?? "AUTH_ERROR",
        message: parsed.error.message ?? `Request failed (${status}).`,
      };
    }
    if (typeof parsed.error === "string" && parsed.error.trim()) {
      return { code: "AUTH_ERROR", message: parsed.error };
    }
    if (typeof parsed.message === "string" && parsed.message.trim()) {
      return { code: "AUTH_ERROR", message: parsed.message };
    }
  } catch {
    // Non-JSON response
  }

  if (status === 401) {
    return {
      code: "UNAUTHENTICATED",
      message: "Invalid email or password.",
    };
  }
  if (status === 403) {
    return {
      code: "FORBIDDEN",
      message: "Your account is not active or lacks permission.",
    };
  }
  if (status === 404) {
    return {
      code: "ENDPOINT_UNAVAILABLE",
      message: "Authentication API (/api/v1/auth/login) is not available.",
    };
  }
  return {
    code: "AUTH_ERROR",
    message: `Authentication failed (HTTP ${status}).`,
  };
}

async function parseJsonOrThrow<T>(response: Response): Promise<T> {
  const text = await response.text();
  if (!response.ok) {
    const { code, message } = parseErrorPayload(text, response.status);
    throw new AuthApiError(message, response.status, code);
  }
  const body = JSON.parse(text) as { success?: boolean; data?: T };
  if (!body.success || body.data === undefined) {
    throw new AuthApiError("Unexpected response from authentication API.", response.status, "BAD_RESPONSE");
  }
  return body.data;
}

export async function loginAccount(payload: LoginPayload): Promise<AuthTokenData> {
  const response = await fetch("/api/v1/auth/login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    credentials: "include",
    body: JSON.stringify(payload),
  });
  return parseJsonOrThrow<AuthTokenData>(response);
}

export async function refreshSession(csrfToken?: string): Promise<AuthTokenData> {
  const headers: Record<string, string> = {};
  const token = csrfToken ?? getCsrfTokenFromCookie();
  if (token) {
    headers["X-CSRF-Token"] = token;
  }
  const response = await fetch("/api/v1/auth/refresh", {
    method: "POST",
    credentials: "include",
    headers,
  });
  return parseJsonOrThrow<AuthTokenData>(response);
}

export async function logoutSession(csrfToken?: string): Promise<void> {
  const headers: Record<string, string> = {};
  const token = csrfToken ?? getCsrfTokenFromCookie();
  if (token) {
    headers["X-CSRF-Token"] = token;
  }
  const response = await fetch("/api/v1/auth/logout", {
    method: "POST",
    credentials: "include",
    headers,
  });
  if (!response.ok && response.status !== 401) {
    const text = await response.text();
    const { code, message } = parseErrorPayload(text, response.status);
    throw new AuthApiError(message, response.status, code);
  }
}

export async function fetchCurrentUser(accessToken: string): Promise<AuthUser> {
  const response = await fetch("/api/v1/auth/me", {
    method: "GET",
    credentials: "include",
    headers: {
      Authorization: `Bearer ${accessToken}`,
    },
  });
  return parseJsonOrThrow<AuthUser>(response);
}

export async function updateCurrentUser(accessToken: string, profile: ProfileUpdate): Promise<AuthUser> {
  const response = await fetch("/api/v1/users/me", {
    method: "PATCH",
    credentials: "include",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(profile),
  });
  return parseJsonOrThrow<AuthUser>(response);
}
