import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from "react";
import {
  CheckCircle2,
  Check,
  Camera,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  Copy,
  Eye,
  EyeOff,
  Filter,
  LockKeyhole,
  Mail,
  Pencil,
  Search,
  ShieldCheck,
  Trash2,
  UserPlus,
  UserRound,
  Users,
  X,
} from "lucide-react";
import type { AccountStatus, AuthUser, BackendUserRole } from "../../utils/authApi";
import "./UserRegistrationPage.css";

type NewUserRole = Extract<BackendUserRole, "ADMIN" | "REVIEWER" | "VIEWER">;
type ListMeta = { page: number; limit: number; total: number; totalPages: number };
type ApiResponse<T> = {
  success?: boolean;
  data?: T;
  meta?: ListMeta;
  message?: string;
  error?: string | { message?: string };
};
const emptyMeta: ListMeta = { page: 1, limit: 10, total: 0, totalPages: 1 };
const createRoleOptions = [
  { value: "VIEWER", label: "Viewer", Icon: Eye },
  { value: "REVIEWER", label: "Reviewer", Icon: ClipboardCheck },
  { value: "ADMIN", label: "Admin", Icon: ShieldCheck },
] as const;

function readImageDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error("Could not read the profile photo."));
    reader.readAsDataURL(file);
  });
}

function apiError(payload: ApiResponse<unknown>, status: number) {
  return typeof payload.error === "string"
    ? payload.error
    : (payload.error?.message ?? payload.message ?? `Request failed (HTTP ${status}).`);
}

function formatRole(role: BackendUserRole) {
  return role === "SUPERADMIN" ? "Super Admin" : role.charAt(0) + role.slice(1).toLowerCase();
}

function formatStatus(status: AccountStatus) {
  return status.charAt(0) + status.slice(1).toLowerCase();
}

function pageNumbers(current: number, total: number): Array<number | "…"> {
  const visible = new Set([1, 2, current - 1, current, current + 1, total - 1, total]);
  const numbers = [...visible]
    .filter((value) => value >= 1 && value <= total)
    .sort((a, b) => a - b);
  const result: Array<number | "…"> = [];
  numbers.forEach((value, index) => {
    if (index > 0 && value - numbers[index - 1] > 1) result.push("…");
    result.push(value);
  });
  return result;
}

export default function UserRegistrationPage({
  accessToken,
  currentUserId,
}: {
  accessToken: string;
  currentUserId: string;
}) {
  const [users, setUsers] = useState<AuthUser[]>([]);
  const [meta, setMeta] = useState<ListMeta>(emptyMeta);
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);
  const [search, setSearch] = useState("");
  const [query, setQuery] = useState("");
  const [roleFilter, setRoleFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [filterOpen, setFilterOpen] = useState(false);
  const filterRef = useRef<HTMLDivElement>(null);
  const [reload, setReload] = useState(0);
  const [loading, setLoading] = useState(true);
  const [listError, setListError] = useState<string | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const firstInput = useRef<HTMLInputElement>(null);

  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [role, setRole] = useState<NewUserRole>("VIEWER");
  const [avatarPreview, setAvatarPreview] = useState<string | null>(null);
  const [avatarFile, setAvatarFile] = useState<File | null>(null);
  const avatarInputRef = useRef<HTMLInputElement>(null);
  const [roleMenuOpen, setRoleMenuOpen] = useState(false);
  const roleMenuRef = useRef<HTMLDivElement>(null);
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [createdUser, setCreatedUser] = useState<AuthUser | null>(null);
  const [actionMessage, setActionMessage] = useState<string | null>(null);
  const [rowMenu, setRowMenu] = useState<{ user: AuthUser; top: number; left: number } | null>(
    null,
  );
  const rowMenuRef = useRef<HTMLDivElement>(null);
  const [detailUser, setDetailUser] = useState<AuthUser | null>(null);
  const [editUser, setEditUser] = useState<AuthUser | null>(null);
  const [editName, setEditName] = useState("");
  const [editEmail, setEditEmail] = useState("");
  const [editRole, setEditRole] = useState<NewUserRole>("VIEWER");
  const [editPassword, setEditPassword] = useState("");
  const [editConfirmPassword, setEditConfirmPassword] = useState("");
  const [showEditPassword, setShowEditPassword] = useState(false);
  const [editRoleMenuOpen, setEditRoleMenuOpen] = useState(false);
  const editRoleMenuRef = useRef<HTMLDivElement>(null);
  const [editAvatarPreview, setEditAvatarPreview] = useState<string | null>(null);
  const [editAvatarFile, setEditAvatarFile] = useState<File | null>(null);
  const [editAvatarChanged, setEditAvatarChanged] = useState(false);
  const editAvatarInputRef = useRef<HTMLInputElement>(null);
  const [editError, setEditError] = useState<string | null>(null);
  const [savingEdit, setSavingEdit] = useState(false);
  const [deleteUser, setDeleteUser] = useState<AuthUser | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    const timer = window.setTimeout(() => setQuery(search.trim()), 300);
    return () => window.clearTimeout(timer);
  }, [search]);

  useEffect(() => {
    const controller = new AbortController();
    async function loadUsers() {
      setLoading(true);
      setListError(null);
      setRowMenu(null);
      try {
        const params = new URLSearchParams({ page: String(page), limit: String(limit) });
        if (query) params.set("search", query);
        if (roleFilter) params.set("role", roleFilter);
        if (statusFilter) params.set("status", statusFilter);
        const response = await fetch(`/api/v1/users?${params}`, {
          headers: { Authorization: `Bearer ${accessToken}` },
          credentials: "include",
          signal: controller.signal,
        });
        const payload = (await response.json()) as ApiResponse<AuthUser[]>;
        if (!response.ok || !payload.success || !Array.isArray(payload.data) || !payload.meta) {
          throw new Error(apiError(payload, response.status));
        }
        setUsers(payload.data);
        setMeta(payload.meta);
      } catch (cause) {
        if (controller.signal.aborted) return;
        setUsers([]);
        setMeta(emptyMeta);
        setListError(cause instanceof Error ? cause.message : "Could not load users.");
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }
    if (accessToken) void loadUsers();
    else {
      setLoading(false);
      setListError("Sign in to view users.");
    }
    return () => controller.abort();
  }, [accessToken, page, limit, query, roleFilter, statusFilter, reload]);

  useEffect(() => {
    if (!createOpen) return;
    firstInput.current?.focus();
  }, [createOpen]);

  useEffect(() => {
    if (!createOpen) return;
    const onEscape = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      if (roleMenuOpen) setRoleMenuOpen(false);
      else if (!submitting) {
        setRoleMenuOpen(false);
        setCreateOpen(false);
      }
    };
    window.addEventListener("keydown", onEscape);
    return () => window.removeEventListener("keydown", onEscape);
  }, [createOpen, submitting, roleMenuOpen]);

  useEffect(() => {
    if (!roleMenuOpen) return;
    const closeOnOutsideClick = (event: MouseEvent) => {
      if (!roleMenuRef.current?.contains(event.target as Node)) setRoleMenuOpen(false);
    };
    document.addEventListener("mousedown", closeOnOutsideClick);
    return () => document.removeEventListener("mousedown", closeOnOutsideClick);
  }, [roleMenuOpen]);

  useEffect(() => {
    return () => {
      if (avatarPreview?.startsWith("blob:")) URL.revokeObjectURL(avatarPreview);
    };
  }, [avatarPreview]);

  useEffect(() => {
    return () => {
      if (editAvatarPreview?.startsWith("blob:")) URL.revokeObjectURL(editAvatarPreview);
    };
  }, [editAvatarPreview]);

  useEffect(() => {
    if (!filterOpen) return;
    const closeOnOutsideClick = (event: MouseEvent) => {
      if (!filterRef.current?.contains(event.target as Node)) setFilterOpen(false);
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setFilterOpen(false);
    };
    document.addEventListener("mousedown", closeOnOutsideClick);
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("mousedown", closeOnOutsideClick);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [filterOpen]);

  useEffect(() => {
    if (!rowMenu) return;
    const closeOnOutsideClick = (event: MouseEvent) => {
      const target = event.target as HTMLElement;
      if (
        !rowMenuRef.current?.contains(target) &&
        !target.closest(".user-directory-action-trigger")
      ) {
        setRowMenu(null);
      }
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setRowMenu(null);
    };
    const closeOnScroll = () => setRowMenu(null);
    document.addEventListener("mousedown", closeOnOutsideClick);
    document.addEventListener("keydown", closeOnEscape);
    window.addEventListener("scroll", closeOnScroll, true);
    window.addEventListener("resize", closeOnScroll);
    return () => {
      document.removeEventListener("mousedown", closeOnOutsideClick);
      document.removeEventListener("keydown", closeOnEscape);
      window.removeEventListener("scroll", closeOnScroll, true);
      window.removeEventListener("resize", closeOnScroll);
    };
  }, [rowMenu]);

  useEffect(() => {
    if (!detailUser && !editUser && !deleteUser) return;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !savingEdit && !deleting) {
        if (editRoleMenuOpen) {
          setEditRoleMenuOpen(false);
          return;
        }
        setDetailUser(null);
        setEditUser(null);
        setDeleteUser(null);
      }
    };
    document.addEventListener("keydown", closeOnEscape);
    return () => document.removeEventListener("keydown", closeOnEscape);
  }, [detailUser, editUser, deleteUser, savingEdit, deleting, editRoleMenuOpen]);

  useEffect(() => {
    if (!editRoleMenuOpen) return;
    const closeOnOutsideClick = (event: MouseEvent) => {
      if (!editRoleMenuRef.current?.contains(event.target as Node)) setEditRoleMenuOpen(false);
    };
    document.addEventListener("mousedown", closeOnOutsideClick);
    return () => document.removeEventListener("mousedown", closeOnOutsideClick);
  }, [editRoleMenuOpen]);

  function toggleRowMenu(user: AuthUser, button: HTMLButtonElement) {
    if (rowMenu?.user.id === user.id) {
      setRowMenu(null);
      return;
    }
    const bounds = button.getBoundingClientRect();
    const height = user.email ? 194 : 160;
    const top =
      bounds.bottom + height > window.innerHeight
        ? Math.max(8, bounds.top - height)
        : bounds.bottom + 5;
    setRowMenu({
      user,
      top,
      left: Math.max(8, Math.min(bounds.right - 180, window.innerWidth - 188)),
    });
  }

  function openEdit(user: AuthUser) {
    setRowMenu(null);
    setEditError(null);
    setEditRoleMenuOpen(false);
    setEditAvatarPreview(user.profileImageDataUrl ?? null);
    setEditAvatarFile(null);
    setEditAvatarChanged(false);
    if (editAvatarInputRef.current) editAvatarInputRef.current.value = "";
    setEditUser(user);
    setEditName(user.fullName);
    setEditEmail(user.email);
    setEditRole(user.role as NewUserRole);
    setEditPassword("");
    setEditConfirmPassword("");
    setShowEditPassword(false);
  }

  async function copyUserDetail(value: string, label: string) {
    setRowMenu(null);
    try {
      await navigator.clipboard.writeText(value);
      setActionMessage(`${label} copied.`);
    } catch {
      setActionMessage(`Could not copy ${label.toLowerCase()}.`);
    }
  }

  async function handleEdit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editUser) return;
    setEditError(null);
    if (editPassword !== editConfirmPassword) {
      setEditError("Passwords do not match.");
      return;
    }
    setSavingEdit(true);
    try {
      const profileImageDataUrl = editAvatarChanged
        ? (editAvatarFile ? await readImageDataUrl(editAvatarFile) : null)
        : undefined;
      const response = await fetch(`/api/v1/users/${editUser.id}`, {
        method: "PATCH",
        credentials: "include",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${accessToken}` },
        body: JSON.stringify({
          fullName: editName.trim(),
          email: editEmail.trim(),
          role: editRole,
          ...(editPassword ? { password: editPassword } : {}),
          ...(editAvatarChanged ? { profileImageDataUrl } : {}),
        }),
      });
      const payload = (await response.json()) as ApiResponse<AuthUser>;
      if (!response.ok || !payload.success || !payload.data)
        throw new Error(apiError(payload, response.status));
      setEditAvatarPreview(null);
      setEditAvatarFile(null);
      setEditAvatarChanged(false);
      setEditPassword("");
      setEditConfirmPassword("");
      setEditUser(null);
      setActionMessage(`${payload.data.fullName} updated.`);
      setPage(1);
      setReload((value) => value + 1);
    } catch (cause) {
      setEditError(cause instanceof Error ? cause.message : "Could not update user.");
    } finally {
      setSavingEdit(false);
    }
  }

  async function handleDelete() {
    if (!deleteUser) return;
    setDeleteError(null);
    setDeleting(true);
    try {
      const response = await fetch(`/api/v1/users/${deleteUser.id}`, {
        method: "DELETE",
        credentials: "include",
        headers: { Authorization: `Bearer ${accessToken}` },
      });
      const payload = (await response.json()) as ApiResponse<{ id: string }>;
      if (!response.ok || !payload.success) throw new Error(apiError(payload, response.status));
      setActionMessage(`${deleteUser.fullName} deleted.`);
      setDeleteUser(null);
      setPage(1);
      setReload((value) => value + 1);
    } catch (cause) {
      setDeleteError(cause instanceof Error ? cause.message : "Could not delete user.");
    } finally {
      setDeleting(false);
    }
  }

  function closeCreate() {
    if (!submitting) {
      setFormError(null);
      setRoleMenuOpen(false);
      setCreateOpen(false);
    }
  }

  function handleAvatarChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    if (!["image/png", "image/jpeg", "image/webp"].includes(file.type) || file.size > 2 * 1024 * 1024) {
      setFormError("Choose a PNG, JPEG, or WebP image under 2 MB.");
      event.target.value = "";
      return;
    }
    setFormError(null);
    setAvatarPreview(URL.createObjectURL(file));
    setAvatarFile(file);
  }

  function handleEditAvatarChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    if (!["image/png", "image/jpeg", "image/webp"].includes(file.type) || file.size > 2 * 1024 * 1024) {
      setEditError("Choose a PNG, JPEG, or WebP image under 2 MB.");
      event.target.value = "";
      return;
    }
    setEditError(null);
    setEditAvatarPreview(URL.createObjectURL(file));
    setEditAvatarFile(file);
    setEditAvatarChanged(true);
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError(null);
    if (password !== confirmPassword) {
      setFormError("Passwords do not match.");
      return;
    }
    setSubmitting(true);
    try {
      const profileImageDataUrl = avatarFile ? await readImageDataUrl(avatarFile) : undefined;
      const response = await fetch("/api/v1/users", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${accessToken}` },
        body: JSON.stringify({ fullName: fullName.trim(), email: email.trim(), password, role, profileImageDataUrl }),
      });
      const payload = (await response.json()) as ApiResponse<AuthUser>;
      if (!response.ok || !payload.success || !payload.data)
        throw new Error(apiError(payload, response.status));
      setCreatedUser(payload.data);
      setFullName("");
      setEmail("");
      setPassword("");
      setConfirmPassword("");
      setRole("VIEWER");
      setAvatarPreview(null);
      setAvatarFile(null);
      if (avatarInputRef.current) avatarInputRef.current.value = "";
      setShowPassword(false);
      setCreateOpen(false);
      setSearch("");
      setQuery("");
      setRoleFilter("");
      setStatusFilter("");
      setPage(1);
      setReload((value) => value + 1);
    } catch (cause) {
      setFormError(cause instanceof Error ? cause.message : "Could not create account.");
    } finally {
      setSubmitting(false);
    }
  }

  const first = meta.total ? (meta.page - 1) * meta.limit + 1 : 0;
  const last = Math.min(meta.page * meta.limit, meta.total);

  return (
    <div className="records-page-container user-directory-page">
      <div className="page-header user-directory-heading">
        <div>
          <h1>Users</h1>
        </div>
        <button
          className="btn btn-primary user-directory-create"
          type="button"
          onClick={() => {
            setFormError(null);
            setCreateOpen(true);
          }}
        >
          <UserPlus size={18} /> Create user
        </button>
      </div>

      {createdUser && (
        <div className="user-directory-success" role="status">
          <CheckCircle2 size={19} /> Created {createdUser.fullName} ({createdUser.email}).
        </div>
      )}
      {actionMessage && (
        <div className="user-directory-success" role="status">
          {actionMessage}
        </div>
      )}
      <section className="card records-card user-directory-card" aria-label="User list">
        <div className="records-toolbar user-directory-toolbar">
          <label className="user-directory-search">
            <Search size={19} aria-hidden="true" />
            <span className="sr-only">Search users</span>
            <input
              value={search}
              maxLength={120}
              onChange={(event) => {
                setSearch(event.target.value);
                setPage(1);
              }}
              placeholder="Search by name, email or user ID..."
            />
          </label>
          <div className="user-directory-filters" ref={filterRef}>
            <button
              className={`btn btn-secondary user-directory-filter-trigger${roleFilter || statusFilter ? " is-active" : ""}`}
              type="button"
              aria-expanded={filterOpen}
              aria-haspopup="true"
              onClick={() => setFilterOpen((open) => !open)}
            >
              <Filter size={16} /> Filter
              {(roleFilter || statusFilter) && (
                <span className="user-directory-filter-count">
                  {Number(Boolean(roleFilter)) + Number(Boolean(statusFilter))}
                </span>
              )}
            </button>
            {filterOpen && (
              <div className="user-directory-filter-menu">
                <strong>Filter users</strong>
                <label>
                  Role
                  <select
                    value={roleFilter}
                    onChange={(event) => {
                      setRoleFilter(event.target.value);
                      setPage(1);
                    }}
                  >
                    <option value="">All roles</option>
                    <option value="SUPERADMIN">Super Admin</option>
                    <option value="ADMIN">Admin</option>
                    <option value="REVIEWER">Reviewer</option>
                    <option value="VIEWER">Viewer</option>
                  </select>
                </label>
                <label>
                  Status
                  <select
                    value={statusFilter}
                    onChange={(event) => {
                      setStatusFilter(event.target.value);
                      setPage(1);
                    }}
                  >
                    <option value="">All statuses</option>
                    <option value="ACTIVE">Active</option>
                    <option value="PENDING">Pending</option>
                    <option value="SUSPENDED">Suspended</option>
                    <option value="REJECTED">Rejected</option>
                  </select>
                </label>
                <div className="user-directory-filter-actions">
                  <button
                    type="button"
                    onClick={() => {
                      setRoleFilter("");
                      setStatusFilter("");
                      setPage(1);
                    }}
                  >
                    Clear
                  </button>
                  <button type="button" onClick={() => setFilterOpen(false)}>
                    Done
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
        <div className="table-scroll user-directory-table-wrap">
          <table className="user-directory-table">
            <colgroup>
              <col style={{ width: "25%" }} />
              <col style={{ width: "25%" }} />
              <col style={{ width: "14%" }} />
              <col style={{ width: "14%" }} />
              <col style={{ width: "14%" }} />
              <col style={{ width: 60 }} />
            </colgroup>
            <thead>
              <tr>
                <th scope="col">User</th>
                <th scope="col">Email</th>
                <th scope="col">Role</th>
                <th scope="col">Status</th>
                <th scope="col">Created</th>
                <th scope="col" aria-label="Actions" />
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={6} className="user-directory-empty">
                    Loading users…
                  </td>
                </tr>
              ) : listError ? (
                <tr>
                  <td colSpan={6} className="user-directory-empty">
                    <span role="alert">{listError}</span>{" "}
                    <button
                      type="button"
                      className="user-directory-retry"
                      onClick={() => setReload((value) => value + 1)}
                    >
                      Retry
                    </button>
                  </td>
                </tr>
              ) : users.length === 0 ? (
                <tr>
                  <td colSpan={6} className="user-directory-empty">
                    <Users size={28} />
                    <strong>No users found</strong>
                    <span>Try a different search or filter.</span>
                  </td>
                </tr>
              ) : (
                users.map((user) => (
                  <tr key={user.id}>
                    <td>
                      <div className="user-directory-person">
                        <span className="user-directory-avatar" aria-hidden="true">
                          <img src={user.profileImageDataUrl || "/assets/default-avatar.svg"} alt="" />
                        </span>
                        <span>
                          <strong>{user.fullName}</strong>
                          <small title={user.id}>ID {user.id.slice(0, 8)}</small>
                        </span>
                      </div>
                    </td>
                    <td className="user-directory-email">{user.email || "—"}</td>
                    <td>{formatRole(user.role)}</td>
                    <td>
                      <span className={`user-directory-status status-${user.status.toLowerCase()}`}>
                        <span className="user-directory-status-dot" />
                        {formatStatus(user.status)}
                      </span>
                    </td>
                    <td className="user-directory-date">
                      {Number.isNaN(Date.parse(user.createdAt))
                        ? "—"
                        : new Intl.DateTimeFormat("en-GB", {
                            day: "2-digit",
                            month: "short",
                            year: "numeric",
                          }).format(new Date(user.createdAt))}
                    </td>
                    <td className="user-directory-action-cell">
                      <button
                        className="user-directory-action-trigger"
                        type="button"
                        aria-label={`Actions for ${user.fullName}`}
                        aria-expanded={rowMenu?.user.id === user.id}
                        onClick={(event) => toggleRowMenu(user, event.currentTarget)}
                      >
                        <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true">
                          <circle cx="12" cy="5" r="2" fill="currentColor" />
                          <circle cx="12" cy="12" r="2" fill="currentColor" />
                          <circle cx="12" cy="19" r="2" fill="currentColor" />
                        </svg>
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        <div className="records-pagination user-directory-footer">
          <div className="pagination-left user-directory-footer-left">
            <div className="pagination-info user-directory-count">
              Showing{" "}
              <strong>
                {first}–{last}
              </strong>{" "}
              of <strong>{meta.total.toLocaleString()}</strong> users
            </div>
            <label className="pagination-rows-select user-directory-page-size">
              Rows per page:
              <select
                value={limit}
                onChange={(event) => {
                  setLimit(Number(event.target.value));
                  setPage(1);
                }}
              >
                <option value={10}>10</option>
                <option value={20}>20</option>
                <option value={50}>50</option>
              </select>
            </label>
          </div>
          <nav className="user-directory-pagination" aria-label="User list pages">
            <button
              className="pagination-btn"
              type="button"
              aria-label="Previous page"
              disabled={page <= 1 || loading}
              onClick={() => setPage((value) => value - 1)}
            >
              <ChevronLeft size={18} />
            </button>
            {pageNumbers(meta.page, meta.totalPages).map((value, index) =>
              value === "…" ? (
                <span className="pagination-ellipsis" key={`gap-${index}`}>
                  …
                </span>
              ) : (
                <button
                  className={`pagination-num${value === meta.page ? " active" : ""}`}
                  type="button"
                  key={value}
                  aria-label={`Page ${value}`}
                  aria-current={value === meta.page ? "page" : undefined}
                  disabled={loading}
                  onClick={() => setPage(value)}
                >
                  {value}
                </button>
              ),
            )}
            <button
              className="pagination-btn"
              type="button"
              aria-label="Next page"
              disabled={page >= meta.totalPages || loading}
              onClick={() => setPage((value) => value + 1)}
            >
              <ChevronRight size={18} />
            </button>
          </nav>
        </div>
      </section>

      {rowMenu && (
        <div
          ref={rowMenuRef}
          className="user-directory-action-menu"
          role="group"
          aria-label="User actions"
          style={{ top: rowMenu.top, left: rowMenu.left }}
        >
          <button
            type="button"
            onClick={() => {
              setDetailUser(rowMenu.user);
              setRowMenu(null);
            }}
          >
            <Eye size={16} aria-hidden="true" /> View details
          </button>
          <button type="button" onClick={() => void copyUserDetail(rowMenu.user.id, "User ID")}>
            <Copy size={16} aria-hidden="true" /> Copy user ID
          </button>
          {rowMenu.user.email && (
            <button type="button" onClick={() => void copyUserDetail(rowMenu.user.email, "Email")}>
              <Copy size={16} aria-hidden="true" /> Copy email
            </button>
          )}
          <button
            type="button"
            disabled={rowMenu.user.role === "SUPERADMIN"}
            onClick={() => openEdit(rowMenu.user)}
          >
            <Pencil size={16} aria-hidden="true" /> Edit user
          </button>
          <button
            type="button"
            className="user-directory-delete-action"
            disabled={rowMenu.user.role === "SUPERADMIN" || rowMenu.user.id === currentUserId}
            onClick={() => {
              setDeleteError(null);
              setDeleteUser(rowMenu.user);
              setRowMenu(null);
            }}
          >
            <Trash2 size={16} aria-hidden="true" /> Delete user
          </button>
        </div>
      )}

      {detailUser && (
        <div
          className="modal-backdrop user-create-overlay user-create-drawer-overlay"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setDetailUser(null);
          }}
        >
          <button className="user-create-close" type="button" aria-label="Close user details" onClick={() => setDetailUser(null)}>
            <X size={18} aria-hidden="true" />
          </button>
          <section
            className="form-modal user-detail-dialog user-create-drawer"
            role="dialog"
            aria-modal="true"
            aria-label="User details"
          >
            <button
              className="user-detail-edit"
              type="button"
              disabled={detailUser.role === "SUPERADMIN"}
              onClick={() => {
                const user = detailUser;
                setDetailUser(null);
                openEdit(user);
              }}
            >
              <Pencil size={17} aria-hidden="true" /> Edit
            </button>
            <div className="user-drawer-avatar" aria-hidden="true">
              <img src={detailUser.profileImageDataUrl || "/assets/default-avatar.svg"} alt="" />
            </div>
            <dl>
              <div>
                <dt>Full name</dt>
                <dd>{detailUser.fullName}</dd>
              </div>
              <div>
                <dt>Email</dt>
                <dd>{detailUser.email || "—"}</dd>
              </div>
              <div>
                <dt>Role</dt>
                <dd>{formatRole(detailUser.role)}</dd>
              </div>
              <div>
                <dt>Status</dt>
                <dd>{formatStatus(detailUser.status)}</dd>
              </div>
              <div>
                <dt>Created</dt>
                <dd>
                  {Number.isNaN(Date.parse(detailUser.createdAt))
                    ? "—"
                    : new Intl.DateTimeFormat("en-GB", {
                        day: "2-digit",
                        month: "short",
                        year: "numeric",
                      }).format(new Date(detailUser.createdAt))}
                </dd>
              </div>
              <div>
                <dt>User ID</dt>
                <dd>{detailUser.id}</dd>
              </div>
            </dl>
          </section>
        </div>
      )}

      {editUser && (
        <div
          className="modal-backdrop user-create-overlay user-create-drawer-overlay"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget && !savingEdit) setEditUser(null);
          }}
        >
          <button
            className="user-create-close"
            type="button"
            aria-label="Close Edit User"
            disabled={savingEdit}
            onClick={() => setEditUser(null)}
          >
            <X size={18} aria-hidden="true" />
          </button>
          <section
            className="form-modal user-create-dialog user-create-drawer"
            role="dialog"
            aria-modal="true"
            aria-label="Edit User"
          >
            <form
              className="modal-form user-create-form user-edit-form"
              onSubmit={(event) => void handleEdit(event)}
            >
              <div className="user-edit-fields">
              <div className="user-create-avatar-control">
                <input
                  ref={editAvatarInputRef}
                  hidden
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  aria-label="Choose user profile photo"
                  onChange={handleEditAvatarChange}
                />
                <button
                  className="user-create-avatar"
                  type="button"
                  disabled={savingEdit}
                  aria-label={editAvatarPreview ? "Change user profile photo" : "Choose user profile photo"}
                  onClick={() => editAvatarInputRef.current?.click()}
                >
                  {editAvatarPreview ? (
                    <img src={editAvatarPreview} alt="Selected profile preview" />
                  ) : (
                    <img src="/assets/default-avatar.svg" alt="" />
                  )}
                  <span className="user-create-avatar-camera" aria-hidden="true">
                    <Camera size={16} />
                  </span>
                </button>
                {editAvatarPreview && (
                  <button
                    className="user-create-avatar-reset"
                    type="button"
                    disabled={savingEdit}
                    onClick={() => {
                      setEditAvatarPreview(null);
                      setEditAvatarFile(null);
                      setEditAvatarChanged(true);
                      if (editAvatarInputRef.current) editAvatarInputRef.current.value = "";
                    }}
                  >
                    Use default profile
                  </button>
                )}
              </div>
              <label>
                <span>Full name</span>
                <span className="user-create-field">
                  <UserRound className="user-create-field-icon" size={19} aria-hidden="true" />
                  <input
                    autoComplete="name"
                    required
                    maxLength={120}
                    value={editName}
                    onChange={(event) => setEditName(event.target.value)}
                  />
                </span>
              </label>
              <label>
                <span>Email</span>
                <span className="user-create-field">
                  <Mail className="user-create-field-icon" size={19} aria-hidden="true" />
                  <input
                    type="email"
                    autoComplete="email"
                    required
                    maxLength={254}
                    value={editEmail}
                    onChange={(event) => setEditEmail(event.target.value)}
                  />
                </span>
              </label>
              <div className="user-create-role-field">
                <span id="edit-user-role-label">Role</span>
                <div className="user-create-field user-create-role" ref={editRoleMenuRef}>
                  <ShieldCheck className="user-create-field-icon" size={19} aria-hidden="true" />
                  <button
                    className="user-create-role-trigger"
                    type="button"
                    aria-labelledby="edit-user-role-label edit-user-role-value"
                    aria-haspopup="menu"
                    aria-expanded={editRoleMenuOpen}
                    onClick={() => setEditRoleMenuOpen((open) => !open)}
                  >
                    <span id="edit-user-role-value">
                      {createRoleOptions.find((option) => option.value === editRole)?.label}
                    </span>
                    <ChevronDown size={18} aria-hidden="true" />
                  </button>
                  {editRoleMenuOpen && (
                    <div className="user-create-role-menu" role="menu" aria-label="Role">
                      {createRoleOptions.map((option) => {
                        const Icon = option.Icon;
                        return (
                          <button
                            key={option.value}
                            type="button"
                            role="menuitemradio"
                            aria-checked={editRole === option.value}
                            onClick={() => {
                              setEditRole(option.value);
                              setEditRoleMenuOpen(false);
                            }}
                          >
                            <Icon size={18} aria-hidden="true" />
                            <span>{option.label}</span>
                            {editRole === option.value && <Check size={17} aria-hidden="true" />}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
              <label>
                <span>New password</span>
                <span className="user-create-field user-create-password">
                  <LockKeyhole className="user-create-field-icon" size={19} aria-hidden="true" />
                  <input
                    type={showEditPassword ? "text" : "password"}
                    autoComplete="new-password"
                    minLength={12}
                    maxLength={128}
                    value={editPassword}
                    onChange={(event) => setEditPassword(event.target.value)}
                    placeholder="Leave blank to keep current password"
                  />
                  <button
                    type="button"
                    aria-label={showEditPassword ? "Hide password" : "Show password"}
                    onClick={() => setShowEditPassword((value) => !value)}
                  >
                    {showEditPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                  </button>
                </span>
              </label>
              <label>
                <span>Confirm new password</span>
                <span className="user-create-field">
                  <LockKeyhole className="user-create-field-icon" size={19} aria-hidden="true" />
                  <input
                    type={showEditPassword ? "text" : "password"}
                    autoComplete="new-password"
                    required={Boolean(editPassword)}
                    minLength={12}
                    maxLength={128}
                    value={editConfirmPassword}
                    onChange={(event) => setEditConfirmPassword(event.target.value)}
                    placeholder="Enter new password again"
                  />
                </span>
              </label>
              <div className="user-edit-readonly">
                <span>Status</span>
                <div>{formatStatus(editUser.status)}</div>
              </div>
              <div className="user-edit-readonly">
                <span>Created</span>
                <div>
                  {Number.isNaN(Date.parse(editUser.createdAt))
                    ? "—"
                    : new Intl.DateTimeFormat("en-GB", {
                        day: "2-digit",
                        month: "short",
                        year: "numeric",
                      }).format(new Date(editUser.createdAt))}
                </div>
              </div>
              <div className="user-edit-readonly">
                <span>User ID</span>
                <div>{editUser.id}</div>
              </div>
              </div>
              <div className="modal-actions user-create-actions">
                {editError && (
                  <span className="user-create-error" role="alert">
                    {editError}
                  </span>
                )}
                <button className="btn btn-primary" type="submit" disabled={savingEdit}>
                  <Pencil size={17} aria-hidden="true" /> {savingEdit ? "Saving…" : "Save changes"}
                </button>
              </div>
            </form>
          </section>
        </div>
      )}

      {deleteUser && (
        <div
          className="modal-backdrop user-create-overlay"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget && !deleting) setDeleteUser(null);
          }}
        >
          <section
            className="form-modal user-delete-dialog"
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="delete-user-title"
            aria-describedby="delete-user-description"
          >
            <div className="modal-head">
              <h2 id="delete-user-title">Delete user</h2>
              <button
                type="button"
                aria-label="Close"
                disabled={deleting}
                onClick={() => setDeleteUser(null)}
              >
                <X size={18} />
              </button>
            </div>
            <p id="delete-user-description">
              Delete <strong>{deleteUser.fullName}</strong>? This removes their access and hides the
              account from the user list. Review history is retained.
            </p>
            {deleteError && (
              <p className="user-create-error" role="alert">
                {deleteError}
              </p>
            )}
            <div className="modal-actions">
              <button
                className="btn btn-secondary"
                type="button"
                disabled={deleting}
                onClick={() => setDeleteUser(null)}
              >
                Cancel
              </button>
              <button
                className="btn btn-danger"
                type="button"
                disabled={deleting}
                onClick={() => void handleDelete()}
              >
                {deleting ? "Deleting…" : "Delete user"}
              </button>
            </div>
          </section>
        </div>
      )}

      {createOpen && (
        <div
          className="modal-backdrop user-create-overlay user-create-drawer-overlay"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) closeCreate();
          }}
        >
          <button
            className="user-create-close"
            type="button"
            aria-label="Close Create User"
            onClick={closeCreate}
            disabled={submitting}
          >
            <X size={18} aria-hidden="true" />
          </button>
          <section
            className="form-modal user-create-dialog user-create-drawer"
            role="dialog"
            aria-modal="true"
            aria-label="Create User"
          >
            <form
              className="modal-form user-create-form"
              onSubmit={(event) => void handleSubmit(event)}
            >
              <div className="user-create-avatar-control">
                <input
                  ref={avatarInputRef}
                  hidden
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  aria-label="Choose profile photo"
                  onChange={handleAvatarChange}
                />
                <button
                  className="user-create-avatar"
                  type="button"
                  aria-label={avatarPreview ? "Change profile photo" : "Choose profile photo"}
                  onClick={() => avatarInputRef.current?.click()}
                >
                  {avatarPreview ? (
                    <img src={avatarPreview} alt="Selected profile preview" />
                  ) : (
                    <img src="/assets/default-avatar.svg" alt="" />
                  )}
                  <span className="user-create-avatar-camera" aria-hidden="true">
                    <Camera size={16} />
                  </span>
                </button>
                {avatarPreview && (
                  <button
                    className="user-create-avatar-reset"
                    type="button"
                    onClick={() => {
                      setAvatarPreview(null);
                      setAvatarFile(null);
                      if (avatarInputRef.current) avatarInputRef.current.value = "";
                    }}
                  >
                    Use default profile
                  </button>
                )}
              </div>
              <label>
                <span>Full name</span>
                <span className="user-create-field">
                  <UserRound className="user-create-field-icon" size={19} aria-hidden="true" />
                  <input
                    ref={firstInput}
                    autoComplete="name"
                    required
                    maxLength={120}
                    value={fullName}
                    onChange={(event) => setFullName(event.target.value)}
                    placeholder="Staff member's full name"
                  />
                </span>
              </label>
              <label>
                <span>Email address</span>
                <span className="user-create-field">
                  <Mail className="user-create-field-icon" size={19} aria-hidden="true" />
                  <input
                    type="email"
                    autoComplete="email"
                    required
                    maxLength={254}
                    value={email}
                    onChange={(event) => setEmail(event.target.value)}
                    placeholder="name@example.org"
                  />
                </span>
              </label>
              <div className="user-create-role-field">
                <span id="create-user-role-label">Role</span>
                <div className="user-create-field user-create-role" ref={roleMenuRef}>
                  <ShieldCheck className="user-create-field-icon" size={19} aria-hidden="true" />
                  <button
                    className="user-create-role-trigger"
                    type="button"
                    aria-labelledby="create-user-role-label create-user-role-value"
                    aria-haspopup="menu"
                    aria-expanded={roleMenuOpen}
                    onClick={() => setRoleMenuOpen((open) => !open)}
                  >
                    <span id="create-user-role-value">
                      {createRoleOptions.find((option) => option.value === role)?.label}
                    </span>
                    <ChevronDown size={18} aria-hidden="true" />
                  </button>
                  {roleMenuOpen && (
                    <div className="user-create-role-menu" role="menu" aria-label="Role">
                      {createRoleOptions.map((option) => {
                        const Icon = option.Icon;
                        return (
                          <button
                            key={option.value}
                            type="button"
                            role="menuitemradio"
                            aria-checked={role === option.value}
                            onClick={() => {
                              setRole(option.value);
                              setRoleMenuOpen(false);
                            }}
                          >
                            <Icon size={18} aria-hidden="true" />
                            <span>{option.label}</span>
                            {role === option.value && <Check size={17} aria-hidden="true" />}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
              <label>
                <span>Password</span>
                <span className="user-create-field user-create-password">
                  <LockKeyhole className="user-create-field-icon" size={19} aria-hidden="true" />
                  <input
                    type={showPassword ? "text" : "password"}
                    autoComplete="new-password"
                    required
                    minLength={12}
                    maxLength={128}
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    placeholder="At least 12 characters"
                  />
                  <button
                    type="button"
                    aria-label={showPassword ? "Hide password" : "Show password"}
                    onClick={() => setShowPassword((value) => !value)}
                  >
                    {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                  </button>
                </span>
              </label>
              <label>
                <span>Confirm password</span>
                <span className="user-create-field">
                  <LockKeyhole className="user-create-field-icon" size={19} aria-hidden="true" />
                  <input
                    type={showPassword ? "text" : "password"}
                    autoComplete="new-password"
                    required
                    minLength={12}
                    maxLength={128}
                    value={confirmPassword}
                    onChange={(event) => setConfirmPassword(event.target.value)}
                    placeholder="Enter password again"
                  />
                </span>
              </label>
              <div className="modal-actions user-create-actions">
                {formError && (
                  <span className="user-create-error" role="alert">
                    {formError}
                  </span>
                )}
                <button
                  className="btn btn-primary"
                  type="submit"
                  disabled={submitting || !accessToken}
                >
                  <UserPlus size={17} /> {submitting ? "Creating…" : "Create user"}
                </button>
              </div>
            </form>
          </section>
        </div>
      )}
    </div>
  );
}
