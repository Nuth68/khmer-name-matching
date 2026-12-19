import { useEffect, useState } from "react";
import {
  Activity,
  AlertCircle,
  ArrowLeftRight,
  ArrowRight,
  BookOpen,
  Braces,
  Building2,
  CalendarDays,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  CircleGauge,
  ClipboardCheck,
  Code2,
  Copy,
  Database,
  Download,
  Eye,
  FileClock,
  FileSearch,
  FileSpreadsheet,
  FileText,
  Filter,
  Fingerprint,
  History,
  Info,
  KeyRound,
  Keyboard,
  LayoutDashboard,
  Menu,
  Merge,
  Moon,
  MoreHorizontal,
  PanelLeftClose,
  PanelLeftOpen,
  Pencil,
  Plus,
  RefreshCw,
  ScanLine,
  Search,
  Settings,
  ShieldCheck,
  Sparkles,
  Sun,
  Trash2,
  UserPlus,
  Users,
  X,
  Zap,
} from "lucide-react";
import Button from "../../components/common/Button";
import type { UserRole } from "../../components/navigation/sidebarConfig";
import ChangePasswordForm from "./ChangePasswordForm";
import { settingsNavigation, type SettingsSection } from "./settingsNavigation";

type Props = {
  section: SettingsSection;
  role: UserRole;
  language: "en" | "km";
  onLanguageChange: (language: "en" | "km") => void;
  themeMode: "light" | "dark" | "system";
  onThemeModeChange: (themeMode: "light" | "dark" | "system") => void;
};

const ROLE_META: Record<UserRole, { label: string; icon: typeof ShieldCheck; className: string }> = {
  admin: { label: "Organization Admin", icon: ShieldCheck, className: "role-admin" },
  reviewer: { label: "Reviewer", icon: ClipboardCheck, className: "role-reviewer" },
  analyst: { label: "Viewer", icon: Eye, className: "role-viewer" },
  developer: { label: "Viewer", icon: Eye, className: "role-viewer" },
};

const defaultProfile = {
  name: "Chenda Sok",
  email: "chenda@registry.gov.kh",
  job: "Identity Administrator",
  phone: "+855 23 888 999",
};

export default function SettingsPage({
  section,
  role,
  language,
  onLanguageChange,
  themeMode,
  onThemeModeChange,
}: Props) {
  const roleMeta = ROLE_META[role];
  const RoleIcon = roleMeta.icon;
  const [saved, setSaved] = useState(false);
  const [threshold, setThreshold] = useState("85");
  const [profilePhoto, setProfilePhoto] = useState<string | null>(null);
  const [profileEditing, setProfileEditing] = useState(false);
  const [profileDraft, setProfileDraft] = useState(defaultProfile);
  const [profileSaved, setProfileSaved] = useState(defaultProfile);
  const [passwordPanel, setPasswordPanel] = useState<"security" | null>(null);

  useEffect(
    () => () => {
      if (profilePhoto) URL.revokeObjectURL(profilePhoto);
    },
    [profilePhoto],
  );

  const handleSave = () => {
    setSaved(true);
    setTimeout(() => setSaved(false), 2400);
  };

  const updateProfile = (field: keyof typeof defaultProfile, value: string) => {
    setProfileDraft((current) => ({ ...current, [field]: value }));
  };

  const saveProfile = () => {
    setProfileSaved({ ...profileDraft });
    setProfileEditing(false);
    handleSave();
  };

  const discardProfile = () => {
    setProfileDraft({ ...profileSaved });
    setProfileEditing(false);
  };

  return (
    <>
      <div className="settings-layout">
        <div className="settings-heading">
          <h2>{settingsNavigation.find((item) => item.id === section)?.label}</h2>
        </div>
        <section className="settings-panel">
          {section === "Profile" && (
            <div>
              <div className="settings-profile-card">
                <label className="settings-avatar-upload" title="Upload profile picture">
                  <span className="settings-avatar-circle">
                    <img
                      src={profilePhoto || "/assets/default-avatar.svg"}
                      alt={profilePhoto ? "Profile preview" : "Default profile avatar"}
                    />
                  </span>
                  <span
                    className={`settings-avatar-role-icon ${roleMeta.className}`}
                    title={roleMeta.label}
                    aria-label={roleMeta.label}
                  >
                    <RoleIcon size={14} />
                  </span>
                  <input
                    type="file"
                    accept="image/*"
                    aria-label="Upload profile picture"
                    onChange={(event) => {
                      const file = event.currentTarget.files?.[0];
                      if (file) setProfilePhoto(URL.createObjectURL(file));
                    }}
                  />
                </label>
                <div className="settings-profile-meta">
                  <div className="settings-profile-name-row">
                    <span className="settings-profile-name">{profileSaved.name}</span>
                  </div>
                  <div className="settings-profile-email">
                    {profileSaved.email} • National Registry of Cambodia
                  </div>
                </div>
                {!profileEditing && (
                  <button className="settings-btn-outline settings-edit-profile" type="button" onClick={() => setProfileEditing(true)}>
                    <Pencil size={16} /> Edit profile
                  </button>
                )}
              </div>

              <div className="settings-form">
                <div className="settings-field">
                  <label htmlFor="pf-fullname">Full name</label>
                  <input id="pf-fullname" value={profileDraft.name} disabled={!profileEditing} onChange={(event) => updateProfile("name", event.target.value)} />
                </div>
                <div className="settings-field">
                  <label htmlFor="pf-email">Email address</label>
                  <input id="pf-email" type="email" value={profileDraft.email} disabled={!profileEditing} onChange={(event) => updateProfile("email", event.target.value)} />
                </div>
                <div className="settings-field">
                  <label htmlFor="pf-job">Job title</label>
                  <input id="pf-job" value={profileDraft.job} disabled={!profileEditing} onChange={(event) => updateProfile("job", event.target.value)} />
                </div>
                <div className="settings-field">
                  <label htmlFor="pf-phone">Phone number</label>
                  <input id="pf-phone" type="tel" value={profileDraft.phone} disabled={!profileEditing} onChange={(event) => updateProfile("phone", event.target.value)} />
                </div>
              </div>
            </div>
          )}

          {section === "Organization" && (
            <div>
              <div className="settings-profile-card">
                <div className="settings-avatar-circle" aria-hidden="true">
                  <Building2 size={26} />
                </div>
                <div className="settings-profile-meta">
                  <div className="settings-profile-name-row">
                    <span className="settings-profile-name">National Registry of Cambodia</span>
                  </div>
                  <div className="settings-profile-email">Organization profile and public-facing identity</div>
                </div>
              </div>
              <div className="settings-form">
                <div className="settings-field">
                  <label htmlFor="org-name">Organization name</label>
                  <input id="org-name" defaultValue="National Registry of Cambodia" />
                </div>
                <div className="settings-field">
                  <label htmlFor="org-type">Organization type</label>
                  <select id="org-type" className="settings-org-type-select" defaultValue="government">
                    <option value="government">Government agency</option>
                    <option value="civil">Civil registration authority</option>
                    <option value="research">Research institution</option>
                    <option value="other">Other</option>
                  </select>
                </div>
                <div className="settings-field full-width">
                  <label htmlFor="org-description">Description</label>
                  <textarea id="org-description" rows={4} defaultValue="National identity and civil registration services for Cambodia." />
                </div>
              </div>
            </div>
          )}

          {section === "Matching" && (
            <div className="settings-list">
              <div className="settings-list-item">
                <div className="settings-list-item-info">
                  <strong>Default similarity threshold</strong>
                  <span>
                    Minimum confidence score required to flag potential duplicate identities (
                    {threshold}%).
                  </span>
                </div>
                <select
                  value={threshold}
                  onChange={(e) => setThreshold(e.target.value)}
                  style={{
                    width: "220px",
                    height: "42px",
                    borderRadius: "8px",
                    padding: "0 10px",
                    fontSize: "13.5px",
                  }}
                >
                  <option value="80">80% — Loose matching</option>
                  <option value="85">85% — Balanced (Recommended)</option>
                  <option value="90">90% — Strict matching</option>
                  <option value="95">95% — High confidence only</option>
                </select>
              </div>
              <div className="settings-list-item settings-weight-item">
                <div className="settings-list-item-info">
                  <strong>Field weights</strong>
                  <span>Adjust how much each name field contributes to the comparison score.</span>
                </div>
                <div className="settings-weight-controls">
                  {[
                    ["Khmer name", "matching-khmer-weight", "40"],
                    ["Latin name", "matching-latin-weight", "35"],
                    ["Date of birth", "matching-dob-weight", "25"],
                  ].map(([label, id, value]) => (
                    <label className="settings-weight-field" key={id} htmlFor={id}>
                      <span>{label}</span>
                      <input id={id} type="number" min="0" max="100" defaultValue={value} />
                      <span>%</span>
                    </label>
                  ))}
                </div>
              </div>

              <div className="settings-list-item">
                <div className="settings-list-item-info">
                  <strong>Khmer romanisation expansion</strong>
                  <span>
                    Automatically generate and match phonetic Latin variants for Khmer names during
                    search and indexing.
                  </span>
                </div>
                <label className="settings-switch">
                  <input type="checkbox" defaultChecked />
                  <span className="settings-slider" />
                </label>
              </div>

              <div className="settings-list-item">
                <div className="settings-list-item-info">
                  <strong>Phonetic pronunciation scoring</strong>
                  <span>
                    Evaluate syllable sound similarity in addition to character-level Levenshtein
                    distance.
                  </span>
                </div>
                <label className="settings-switch">
                  <input type="checkbox" defaultChecked />
                  <span className="settings-slider" />
                </label>
              </div>

              <div className="settings-list-item">
                <div className="settings-list-item-info">
                  <strong>Subscript consonant normalization (ជើងអក្សរ)</strong>
                  <span>
                    Treat Coeng (U+17D2) combinations and equivalent visual spellings consistently.
                  </span>
                </div>
                <label className="settings-switch">
                  <input type="checkbox" defaultChecked />
                  <span className="settings-slider" />
                </label>
              </div>

              <div className="settings-list-item">
                <div className="settings-list-item-info">
                  <strong>Automated duplicate candidate flagging</strong>
                  <span>
                    Notify reviewers automatically when high-confidence duplicate records are
                    imported.
                  </span>
                </div>
                <label className="settings-switch">
                  <input type="checkbox" defaultChecked />
                  <span className="settings-slider" />
                </label>
              </div>
              <div className="settings-list-item">
                <div className="settings-list-item-info">
                  <strong>Compare date of birth</strong>
                  <span>Include date-of-birth agreement as supporting evidence when comparing records.</span>
                </div>
                <label className="settings-switch">
                  <input type="checkbox" defaultChecked />
                  <span className="settings-slider" />
                </label>
              </div>
            </div>
          )}

          {section === "Security" && (
            <div className="settings-list">
              <div className="settings-list-item">
                <div className="settings-list-item-info">
                  <strong>Two-Factor Authentication (2FA)</strong>
                  <span>
                    Require a TOTP verification code from an authenticator app when signing in.
                  </span>
                </div>
                <span className="settings-profile-badge">
                  <CheckCircle2 size={13} /> Enabled
                </span>
              </div>

              <div className="settings-list-item">
                <div className="settings-list-item-info">
                  <strong>Change password</strong>
                  <span>
                    Last updated 42 days ago. Minimum 12 characters with symbols and numerals.
                  </span>
                </div>
                <button
                  className="settings-btn-outline"
                  type="button"
                  onClick={() => setPasswordPanel((current) => current === "security" ? null : "security")}
                  aria-expanded={passwordPanel === "security"}
                  aria-controls="security-password-form"
                >
                  <KeyRound size={14} /> Update password
                </button>
              </div>
              {passwordPanel === "security" && (
                <div id="security-password-form" className="settings-password-inline settings-password-inline-security">
                  <ChangePasswordForm onClose={() => setPasswordPanel(null)} />
                </div>
              )}

              <div className="settings-list-item">
                <div className="settings-list-item-info">
                  <strong>Current active session</strong>
                  <span>macOS Chrome • Phnom Penh, Cambodia • IP: 10.20.4.18 (Current)</span>
                </div>
                <span style={{ fontSize: "13px", color: "var(--primary)", fontWeight: 600 }}>
                  Active now
                </span>
              </div>

              <div className="settings-list-item">
                <div className="settings-list-item-info">
                  <strong>Session idle timeout</strong>
                  <span>
                    Automatically log out when inactive to protect sensitive registry records.
                  </span>
                </div>
                <select
                  defaultValue="30"
                  style={{
                    width: "160px",
                    height: "42px",
                    borderRadius: "8px",
                    padding: "0 10px",
                    fontSize: "13.5px",
                  }}
                >
                  <option value="15">15 minutes</option>
                  <option value="30">30 minutes</option>
                  <option value="60">1 hour</option>
                  <option value="240">4 hours</option>
                </select>
              </div>
              <div className="settings-list-item">
                <div className="settings-list-item-info">
                  <strong>Authentication policies</strong>
                  <span>Require strong passwords and multi-factor authentication for administrator accounts.</span>
                </div>
                <label className="settings-switch">
                  <input type="checkbox" defaultChecked />
                  <span className="settings-slider" />
                </label>
              </div>
              <div className="settings-list-item">
                <div className="settings-list-item-info">
                  <strong>Login alerts</strong>
                  <span>Notify account owners about sign-ins from a new device or location.</span>
                </div>
                <label className="settings-switch">
                  <input type="checkbox" defaultChecked />
                  <span className="settings-slider" />
                </label>
              </div>
            </div>
          )}

          {section === "Language" && (
            <div className="settings-list">
              <div className="settings-list-item">
                <div className="settings-list-item-info">
                  <strong>System interface language</strong>
                  <span>
                    Select the primary display language for navigation menus, alerts and tables.
                  </span>
                </div>
                <select
                  value={language}
                  onChange={(event) => onLanguageChange(event.target.value as "en" | "km")}
                  style={{
                    width: "180px",
                    height: "42px",
                    borderRadius: "8px",
                    padding: "0 10px",
                    fontSize: "13.5px",
                  }}
                >
                  <option value="en">English (US)</option>
                  <option value="km">ភាសាខ្មែរ (Khmer)</option>
                </select>
              </div>

              <div className="settings-list-item">
                <div className="settings-list-item-info">
                  <strong>Khmer font family</strong>
                  <span>
                    Preferred font used for rendering Khmer consonants, vowels and diacritics.
                  </span>
                </div>
                <select
                  defaultValue="kantumruy"
                  style={{
                    width: "220px",
                    height: "42px",
                    borderRadius: "8px",
                    padding: "0 10px",
                    fontSize: "13.5px",
                  }}
                >
                  <option value="kantumruy">Kantumruy Pro (Modern Sans)</option>
                  <option value="battambang">Battambang (Traditional)</option>
                  <option value="siemreap">Siemreap (Condensed)</option>
                </select>
              </div>

              <div className="settings-list-item">
                <div className="settings-list-item-info">
                  <strong>Numeral display format</strong>
                  <span>
                    Format numbers and record IDs using Western Arabic or Khmer script numerals.
                  </span>
                </div>
                <select
                  defaultValue="latin"
                  style={{
                    width: "200px",
                    height: "42px",
                    borderRadius: "8px",
                    padding: "0 10px",
                    fontSize: "13.5px",
                  }}
                >
                  <option value="latin">Western Arabic (1, 2, 3)</option>
                  <option value="khmer">Khmer Numerals (១, ២, ៣)</option>
                </select>
              </div>
              <div className="settings-list-item">
                <div className="settings-list-item-info">
                  <strong>Romanisation rules</strong>
                  <span>Generate and compare common Latin spelling variants for Khmer names.</span>
                </div>
                <label className="settings-switch">
                  <input type="checkbox" defaultChecked />
                  <span className="settings-slider" />
                </label>
              </div>
              <div className="settings-list-item">
                <div className="settings-list-item-info">
                  <strong>Automatic script detection</strong>
                  <span>Detect Khmer and Latin text as names are entered or imported.</span>
                </div>
                <label className="settings-switch">
                  <input type="checkbox" defaultChecked />
                  <span className="settings-slider" />
                </label>
              </div>
            </div>
          )}

          {section === "Appearance" && (
            <div className="settings-list">
              <div className="settings-list-item">
                <div className="settings-list-item-info">
                  <strong>Color theme mode</strong>
                  <span>
                    Choose between clean light mode or comfortable dark mode for low-light
                    environments.
                  </span>
                </div>
                <div className="settings-theme-options" role="group" aria-label="Color theme">
                  <button className={`settings-btn-outline${themeMode === "light" ? " is-selected" : ""}`} type="button" onClick={() => onThemeModeChange("light")} aria-pressed={themeMode === "light"}>
                    <Sun size={15} /> Light
                  </button>
                  <button className={`settings-btn-outline${themeMode === "dark" ? " is-selected" : ""}`} type="button" onClick={() => onThemeModeChange("dark")} aria-pressed={themeMode === "dark"}>
                    <Moon size={15} /> Dark
                  </button>
                  <button className={`settings-btn-outline${themeMode === "system" ? " is-selected" : ""}`} type="button" onClick={() => onThemeModeChange("system")} aria-pressed={themeMode === "system"}>
                    System
                  </button>
                </div>
              </div>

              <div className="settings-list-item">
                <div className="settings-list-item-info">
                  <strong>High contrast table borders</strong>
                  <span>
                    Increase border definitions and contrast for record tables and comparison diffs.
                  </span>
                </div>
                <label className="settings-switch">
                  <input type="checkbox" defaultChecked />
                  <span className="settings-slider" />
                </label>
              </div>

              <div className="settings-list-item">
                <div className="settings-list-item-info">
                  <strong>Compact table density</strong>
                  <span>
                    Reduce row padding to display more records simultaneously on large monitors.
                  </span>
                </div>
                <label className="settings-switch">
                  <input type="checkbox" />
                  <span className="settings-slider" />
                </label>
              </div>
              <div className="settings-list-item">
                <div className="settings-list-item-info">
                  <strong>Display density</strong>
                  <span>Choose the spacing used in tables and data lists.</span>
                </div>
                <select className="settings-select" defaultValue="comfortable" aria-label="Display density">
                  <option value="comfortable">Comfortable</option>
                  <option value="compact">Compact</option>
                </select>
              </div>
            </div>
          )}

          {section === "Notifications" && (
            <div className="settings-list">
              <div className="settings-list-item">
                <div className="settings-list-item-info">
                  <strong>Duplicate match alerts</strong>
                  <span>
                    Receive immediate email notifications when duplicate identity confidence exceeds
                    95%.
                  </span>
                </div>
                <label className="settings-switch">
                  <input type="checkbox" defaultChecked />
                  <span className="settings-slider" />
                </label>
              </div>

              <div className="settings-list-item">
                <div className="settings-list-item-info">
                  <strong>Daily matching summary digest</strong>
                  <span>
                    Receive an automated daily email report summarizing comparison volumes and
                    accuracy.
                  </span>
                </div>
                <label className="settings-switch">
                  <input type="checkbox" defaultChecked />
                  <span className="settings-slider" />
                </label>
              </div>

              <div className="settings-list-item">
                <div className="settings-list-item-info">
                  <strong>Security & audit events</strong>
                  <span>
                    Alert on sensitive administrative actions such as role modifications and bulk
                    exports.
                  </span>
                </div>
                <label className="settings-switch">
                  <input type="checkbox" defaultChecked />
                  <span className="settings-slider" />
                </label>
              </div>
              <div className="settings-list-item">
                <div className="settings-list-item-info">
                  <strong>Import results</strong>
                  <span>Notify you when CSV imports finish or need attention.</span>
                </div>
                <label className="settings-switch">
                  <input type="checkbox" defaultChecked />
                  <span className="settings-slider" />
                </label>
              </div>
              <div className="settings-list-item">
                <div className="settings-list-item-info">
                  <strong>Review updates</strong>
                  <span>Notify you when duplicate cases are assigned, updated, or resolved.</span>
                </div>
                <label className="settings-switch">
                  <input type="checkbox" defaultChecked />
                  <span className="settings-slider" />
                </label>
              </div>
            </div>
          )}

          {section === "DataPrivacy" && (
            <div className="settings-list">
              <div className="settings-list-item">
                <div className="settings-list-item-info">
                  <strong>Data retention period</strong>
                  <span>Choose how long imported records and review data are retained.</span>
                </div>
                <select className="settings-select" defaultValue="7-years" aria-label="Data retention period">
                  <option value="1-year">1 year</option>
                  <option value="3-years">3 years</option>
                  <option value="7-years">7 years</option>
                  <option value="indefinite">Until manually deleted</option>
                </select>
              </div>
              <div className="settings-list-item">
                <div className="settings-list-item-info">
                  <strong>Deletion policy</strong>
                  <span>Set how deleted identity records are handled.</span>
                </div>
                <select className="settings-select" defaultValue="soft-delete" aria-label="Deletion policy">
                  <option value="soft-delete">Soft delete with recovery period</option>
                  <option value="permanent">Permanent deletion</option>
                  <option value="admin-review">Require administrator approval</option>
                </select>
              </div>
              <div className="settings-list-item">
                <div className="settings-list-item-info">
                  <strong>Sensitive data masking</strong>
                  <span>Mask national document IDs and phone numbers in tables and exports.</span>
                </div>
                <label className="settings-switch">
                  <input type="checkbox" defaultChecked />
                  <span className="settings-slider" />
                </label>
              </div>
              <div className="settings-list-item">
                <div className="settings-list-item-info">
                  <strong>Export permissions</strong>
                  <span>Allow authorized administrators and analysts to export identity records.</span>
                </div>
                <label className="settings-switch">
                  <input type="checkbox" defaultChecked />
                  <span className="settings-slider" />
                </label>
              </div>
            </div>
          )}

          <div className="settings-footer-actions">
            {section === "Profile" && profileEditing ? (
              <>
                <button className="settings-btn-outline" type="button" onClick={discardProfile}>
                  Discard
                </button>
                <Button onClick={saveProfile}>
                  <Check size={16} /> Save profile
                </Button>
              </>
            ) : null}
            {section !== "Profile" && (
              <>
                {saved && (
                  <span className="settings-save-toast">
                    <CheckCircle2 size={16} /> Preferences saved successfully
                  </span>
                )}
                <button className="settings-btn-outline" type="button">
                  Discard
                </button>
                <Button onClick={handleSave}>
                  <Check size={16} /> Save preferences
                </Button>
              </>
            )}
          </div>
        </section>
      </div>
    </>
  );
}
