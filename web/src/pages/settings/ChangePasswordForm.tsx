import { useState, type FormEvent } from "react";
import { CheckCircle2, Circle, Eye, EyeOff, ShieldCheck } from "lucide-react";

type Props = { onClose: () => void };

export default function ChangePasswordForm({ onClose }: Props) {
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [visible, setVisible] = useState({ current: false, next: false, confirm: false });
  const [message, setMessage] = useState("");

  const checks = [
    { label: "At least 12 characters", passes: newPassword.length >= 12 },
    { label: "At least 1 uppercase letter", passes: /[A-Z]/.test(newPassword) },
    { label: "At least 1 number", passes: /\d/.test(newPassword) },
    { label: "At least 1 symbol", passes: /[^A-Za-z\d]/.test(newPassword) },
  ];
  const strength = checks.filter((check) => check.passes).length;
  const canApply = currentPassword.length > 0 && strength === checks.length &&
    confirmPassword === newPassword && newPassword !== currentPassword;

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!canApply) return;
    setMessage("Password updates are not connected to an account service yet.");
  };

  return (
      <section className="settings-password-panel" aria-label="Change password form">
        <form className="settings-password-form" onSubmit={submit}>
          <div className="settings-password-fields">
          {([
            { id: "current", label: "Current Password", value: currentPassword, setValue: setCurrentPassword, autoComplete: "current-password" },
            { id: "next", label: "New Password", value: newPassword, setValue: setNewPassword, autoComplete: "new-password" },
            { id: "confirm", label: "Confirm New Password", value: confirmPassword, setValue: setConfirmPassword, autoComplete: "new-password" },
          ] as const).map((field) => (
            <div className="settings-password-field" key={field.id}>
              <div className="settings-password-label-row">
                <label htmlFor={`settings-password-${field.id}`}>{field.label} <span aria-hidden="true">*</span></label>
                {field.id === "confirm" && confirmPassword && (
                  <button type="button" className="settings-password-clear" onClick={() => setConfirmPassword("")}>Clear</button>
                )}
              </div>
              <div className="settings-password-input-wrap">
                <input
                  id={`settings-password-${field.id}`}
                  type={visible[field.id] ? "text" : "password"}
                  value={field.value}
                  onChange={(event) => { field.setValue(event.target.value); setMessage(""); }}
                  autoComplete={field.autoComplete}
                  required
                  autoFocus={field.id === "current"}
                  aria-invalid={field.id === "confirm" && confirmPassword.length > 0 && confirmPassword !== newPassword}
                />
                <button
                  type="button"
                  className="settings-password-visibility"
                  aria-label={`${visible[field.id] ? "Hide" : "Show"} ${field.label.toLowerCase()}`}
                  onClick={() => setVisible((previous) => ({ ...previous, [field.id]: !previous[field.id] }))}
                >
                  {visible[field.id] ? <EyeOff size={17} /> : <Eye size={17} />}
                </button>
              </div>
            </div>
          ))}
          </div>

          <aside className="settings-password-guidance">
            <span className="settings-password-guidance-icon"><ShieldCheck size={22} /></span>
            <h3>Create a strong password</h3>
            <p className="settings-password-guidance-intro">Use a password you have not used before.</p>
            <div className="settings-password-strength" aria-label={`Password requirements met: ${strength} of ${checks.length}`}>
              {checks.map((check) => <span key={check.label} className={check.passes ? "is-met" : ""} />)}
            </div>
            <div className="settings-password-requirements">
            <p>{strength === 4 ? "All requirements met" : "Your password must include"}</p>
            <ul>
              {checks.map((check) => (
                <li key={check.label} className={check.passes ? "is-met" : ""}>
                  {check.passes ? <CheckCircle2 size={14} /> : <Circle size={14} />}
                  {check.label}
                </li>
              ))}
            </ul>
            {confirmPassword && confirmPassword !== newPassword && <p className="settings-password-error">Passwords do not match.</p>}
            {newPassword && currentPassword === newPassword && <p className="settings-password-error">Choose a password different from your current one.</p>}
            </div>
          </aside>

          <div className="settings-password-footer">
            {message && <p className="settings-password-message" role="alert">{message}</p>}
            <div className="settings-password-actions">
              <button type="button" className="settings-password-discard" onClick={onClose}>Cancel</button>
              <button type="submit" className="settings-password-apply" disabled={!canApply}>Update password</button>
            </div>
          </div>
        </form>
      </section>
  );
}
