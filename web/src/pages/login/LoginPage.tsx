import { useEffect, useRef, useState, type FormEvent } from "react";
import { ArrowLeft, ArrowRight, Eye, EyeOff, LockKeyhole, UserRound } from "lucide-react";
import { useAuth } from "../../context/AuthContext";
import { AuthApiError } from "../../utils/authApi";
import LoginIllustrationCarousel from "./LoginIllustrationCarousel";
import "./LoginPage.css";

type LoginField = "email" | "password";

export default function LoginPage() {
  const { login } = useAuth();
  const [resetting, setResetting] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errors, setErrors] = useState<Partial<Record<LoginField, string>>>({});
  const resetControl = useRef<HTMLButtonElement>(null);
  const restoreResetFocus = useRef(false);

  useEffect(() => {
    document.title = resetting ? "Reset password | K-ID" : "Sign in | K-ID";
    if (restoreResetFocus.current) {
      resetControl.current?.focus();
      restoreResetFocus.current = false;
    }
  }, [resetting]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const email = form.elements.namedItem("login-email");
    const password = form.elements.namedItem("login-password");
    if (!(email instanceof HTMLInputElement)) return;

    const nextErrors: Partial<Record<LoginField, string>> = {};
    if (email.validity.valueMissing) nextErrors.email = "Enter your email address.";
    if (email.validity.typeMismatch) nextErrors.email = "Enter a valid email address.";
    if (!resetting && password instanceof HTMLInputElement && password.validity.valueMissing) {
      nextErrors.password = "Enter your password.";
    }
    setErrors(nextErrors);

    if (nextErrors.email || nextErrors.password) {
      setStatusMessage(null);
      const invalidField = nextErrors.email ? email : password;
      if (invalidField instanceof HTMLInputElement) invalidField.focus();
      return;
    }

    if (resetting) {
      setStatusMessage("Password reset is handled by your organization Admin.");
      return;
    }

    const passwordValue = password instanceof HTMLInputElement ? password.value : "";
    setIsSubmitting(true);
    setStatusMessage(null);
    try {
      await login({ email: email.value.trim(), password: passwordValue });
    } catch (error) {
      if (error instanceof AuthApiError) {
        setStatusMessage(error.message);
      } else {
        setStatusMessage("Unable to reach the authentication server.");
      }
    } finally {
      setIsSubmitting(false);
    }
  }

  function clearFieldError(field: LoginField) {
    setErrors((current) => (current[field] ? { ...current, [field]: undefined } : current));
    setStatusMessage(null);
  }

  function togglePasswordReset() {
    restoreResetFocus.current = true;
    setResetting((current) => !current);
    setShowPassword(false);
    setStatusMessage(null);
    setErrors({});
  }

  return (
    <main className="login-page">
      <div className="login-shell">
        <div className="login-brand" aria-label="Khmer Name Matching">
          <img
            className="login-logo"
            src="/assets/favicon.png"
            alt=""
            width={1264}
            height={1264}
          />
          <span className="login-brand-name">
            <strong>Khmer Name</strong>
            <span>Matching</span>
          </span>
        </div>
        <div className="login-panel">
          <div className="login-content">
            <section className="login-form-area" aria-labelledby="login-heading">
            {resetting && (
              <button
                ref={resetControl}
                className="login-back"
                type="button"
                aria-label="Back to login"
                onClick={togglePasswordReset}
              >
                <ArrowLeft size={21} aria-hidden="true" />
              </button>
            )}
            <h1 id="login-heading">{resetting ? "Reset password" : "Login"}</h1>
            <form className="login-form" autoComplete="off" noValidate onSubmit={(e) => void handleSubmit(e)}>
              <div className="login-field">
                <label className="login-field-label" htmlFor="login-email">
                  Email address
                </label>
                <div className="login-input-frame">
                  <UserRound className="login-input-icon" size={20} aria-hidden="true" />
                  <input
                    id="login-email"
                    type="email"
                    placeholder="Email address"
                    aria-invalid={errors.email ? true : undefined}
                    aria-describedby={errors.email ? "login-email-error" : undefined}
                    onChange={() => clearFieldError("email")}
                    required
                  />
                </div>
                {errors.email && (
                  <p className="login-field-error" id="login-email-error" role="alert">
                    {errors.email}
                  </p>
                )}
              </div>

              {!resetting && (
                <div className="login-field">
                  <label className="login-field-label" htmlFor="login-password">
                    Password
                  </label>
                  <div className="login-input-frame login-password-field">
                    <LockKeyhole className="login-input-icon" size={20} aria-hidden="true" />
                    <input
                      id="login-password"
                      type={showPassword ? "text" : "password"}
                      placeholder="Password"
                      aria-invalid={errors.password ? true : undefined}
                      aria-describedby={errors.password ? "login-password-error" : undefined}
                      onChange={() => clearFieldError("password")}
                      required
                    />
                    <button
                      className="login-password-toggle"
                      type="button"
                      aria-label={showPassword ? "Hide password" : "Show password"}
                      aria-controls="login-password"
                      onClick={() => setShowPassword((visible) => !visible)}
                    >
                      {showPassword ? (
                        <EyeOff size={19} aria-hidden="true" />
                      ) : (
                        <Eye size={19} aria-hidden="true" />
                      )}
                    </button>
                  </div>
                  {errors.password && (
                    <p className="login-field-error" id="login-password-error" role="alert">
                      {errors.password}
                    </p>
                  )}
                </div>
              )}

              <div className="login-form-actions">
                {!resetting && (
                  <button ref={resetControl} className="login-reset-toggle" type="button" onClick={togglePasswordReset}>
                    Forgot password?
                  </button>
                )}
                <button className="login-submit" disabled={isSubmitting} type="submit">
                  {resetting ? "Send reset link" : isSubmitting ? "Signing in..." : "Sign in"}{" "}
                  <ArrowRight size={17} aria-hidden="true" />
                </button>
              </div>
            </form>
            <div className="login-status" role="status">
              {statusMessage}
            </div>
            </section>

            <LoginIllustrationCarousel />
          </div>
          <img
            className="login-romdoul"
            src="/assets/login-romdoul.webp"
            alt=""
            width={1040}
            height={1040}
          />
        </div>
      </div>
    </main>
  );
}
