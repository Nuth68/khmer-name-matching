import { ArrowLeft, ShieldAlert } from "lucide-react";
import type { BackendUserRole } from "../../utils/authApi";

export default function AccessDeniedView({
  requiredRoles,
  currentRole,
  onBackToDashboard,
}: {
  requiredRoles: BackendUserRole[];
  currentRole: BackendUserRole;
  onBackToDashboard: () => void;
}) {
  return (
    <div className="card" style={{ maxWidth: "560px", margin: "2rem auto", padding: "2rem", textAlign: "center" }}>
      <div
        style={{
          width: "52px",
          height: "52px",
          borderRadius: "12px",
          display: "grid",
          placeItems: "center",
          margin: "0 auto 1rem",
          background: "rgba(239, 68, 68, 0.12)",
          color: "#dc2626",
        }}
      >
        <ShieldAlert size={26} />
      </div>
      <h2 style={{ marginTop: 0 }}>Access Denied</h2>
      <p style={{ opacity: 0.85 }}>
        Your current role (<strong>{currentRole}</strong>) does not have permission to open this page.
        Required role: <strong>{requiredRoles.join(" or ")}</strong>.
      </p>
      <button className="btn btn-primary" onClick={onBackToDashboard} type="button">
        <ArrowLeft size={16} />
        <span>Return to Dashboard</span>
      </button>
    </div>
  );
}
