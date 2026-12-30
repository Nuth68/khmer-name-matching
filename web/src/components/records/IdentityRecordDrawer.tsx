import type { FormEvent } from "react";
import { Calendar, CheckCircle2, Languages, UserRound, Users, X } from "lucide-react";

export type IdentityRecordFormValues = {
  khmer_name: string;
  latin_name: string;
  date_of_birth: string;
  gender: string;
};

type IdentityRecordDrawerProps = {
  open: boolean;
  onClose: () => void;
  onSubmit: (values: IdentityRecordFormValues) => void;
  isSubmitting?: boolean;
  error?: string | null;
};

export default function IdentityRecordDrawer({
  open,
  onClose,
  onSubmit,
  isSubmitting = false,
  error = null,
}: IdentityRecordDrawerProps) {
  if (!open) return null;

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    onSubmit({
      khmer_name: String(form.get("khmer_name") ?? ""),
      latin_name: String(form.get("latin_name") ?? ""),
      date_of_birth: String(form.get("date_of_birth") ?? ""),
      gender: String(form.get("gender") ?? ""),
    });
  };

  return (
    <div className="modal-backdrop identity-create-overlay" onClick={onClose}>
      <button
        className="identity-create-close"
        type="button"
        aria-label="Close Create Identity Record"
        onClick={onClose}
        disabled={isSubmitting}
      >
        <X size={18} aria-hidden="true" />
      </button>
      <div
        className="form-modal identity-create-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="identity-record-drawer-title"
        onClick={(event) => event.stopPropagation()}
      >
        <form className="modal-form identity-create-form" onSubmit={handleSubmit}>
          <h2 id="identity-record-drawer-title" className="sr-only">Create Identity Record</h2>
          <label>
            <span>Khmer full name (ឈ្មោះពេញ)</span>
            <span className="identity-create-field">
              <Languages size={19} aria-hidden="true" />
              <input name="khmer_name" className="khmer" placeholder="សុខ ចាន់ដា" required />
            </span>
          </label>
          <label>
            <span>Latin full name</span>
            <span className="identity-create-field">
              <UserRound size={19} aria-hidden="true" />
              <input name="latin_name" placeholder="Sok Chanda" />
            </span>
          </label>
          <label>
            <span>Date of birth</span>
            <span className="identity-create-field">
              <Calendar size={19} aria-hidden="true" />
              <input name="date_of_birth" type="date" />
            </span>
          </label>
          <label>
            <span>Gender</span>
            <span className="identity-create-field">
              <Users size={19} aria-hidden="true" />
              <select name="gender" defaultValue="">
                <option value="">Select gender</option>
                <option value="female">Female</option>
                <option value="male">Male</option>
                <option value="other">Other</option>
                <option value="unknown">Unknown</option>
              </select>
            </span>
          </label>
          <div className="modal-actions identity-create-actions">
            {error && <span role="alert">{error}</span>}
            <button className="btn btn-primary" type="submit" disabled={isSubmitting}>
              <CheckCircle2 size={16} /> {isSubmitting ? "Saving…" : "Save Record"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
