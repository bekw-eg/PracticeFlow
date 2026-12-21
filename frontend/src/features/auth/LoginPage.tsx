import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "./useAuth";
import { ArrowRightIcon, BuildingLibraryIcon, CheckIcon, AcademicCapIcon, KeyIcon, LockClosedIcon, UserIcon, XMarkIcon } from "@heroicons/react/24/outline";
import { getApiErrorPresentation } from "../../lib/apiError";
import { useTranslation } from "react-i18next";
import { LanguageSwitcher } from "../../components/LanguageSwitcher";
import { api } from "../../lib/api";
import { BrandMark } from "../../components/BrandMark";

export function LoginPage() {
  const { t } = useTranslation(["auth", "common"]);
  const { login } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [organizationSlug, setOrganizationSlug] = useState("demo-university");
  const [error, setError] = useState<unknown>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [accessDialogOpen, setAccessDialogOpen] = useState(false);

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError(null);
    setIsSubmitting(true);
    try {
      const challenge = await login({ email, password, organization_slug: organizationSlug });
      if (challenge) {
        sessionStorage.setItem("practiceflow_mfa_challenge", JSON.stringify(challenge));
        navigate("/mfa", { state: { challenge } });
      } else {
        navigate("/");
      }
    } catch (requestError) {
      setError(requestError);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <main className="grid min-h-dvh grid-rows-[auto_1fr] bg-white lg:grid-rows-1 lg:grid-cols-[46%_1fr]">
      <section className="login-cover relative flex flex-col justify-between gap-10 overflow-hidden px-3 py-5 text-white min-[380px]:px-5 sm:px-10 lg:p-[5vw]" aria-label={t("common:appName")}>
        <Link to="/" className="relative w-fit rounded-lg"><BrandMark inverse /></Link>
        <div className="login-paper" aria-hidden="true">
          <div className="login-sheet">
            <AcademicCapIcon className="w-1/4 text-brand-600" />
            <div className="login-lines" />
            <span className="absolute -right-[15%] bottom-[5%] grid aspect-square w-[43%] place-items-center rounded-full border-4 border-navy bg-teal-200 text-teal-950">
              <CheckIcon className="size-3/5" strokeWidth={2.5} />
            </span>
          </div>
        </div>
        <div className="relative hidden max-w-xl lg:block">
          <p className="text-balance text-[clamp(2rem,3vw,3.5rem)] font-semibold leading-[1.12] tracking-[-0.04em]">{t("auth:platformDescription")}</p>
          <p className="mt-5 text-base text-slate-300">{t("common:brandPrinciple")}</p>
        </div>
      </section>
      <section className="flex items-center justify-center px-6 py-10 sm:px-10 lg:py-20">
        <LanguageSwitcher className="absolute right-3 top-5 min-[380px]:right-5 sm:right-10 lg:top-8" />
        <div className="w-full max-w-[420px]">
          <form onSubmit={handleSubmit}>
            <div className="mb-8">
              <p className="page-kicker">{t("auth:welcome")}</p>
              <h1 className="mt-2 text-balance text-3xl font-semibold leading-tight tracking-tight sm:text-4xl">{t("auth:signInHeading")}</h1>
              <p className="page-description lg:hidden">{t("auth:platformDescription")}</p>
            </div>
            <div className="space-y-4">
              <Field label={t("auth:organization")} icon={BuildingLibraryIcon}>
                <input
                  name="organization"
                  autoComplete="organization"
                  spellCheck={false}
                  value={organizationSlug}
                  onChange={(e) => setOrganizationSlug(e.target.value)}
                  className="input min-h-12"
                  placeholder="demo-university"
                  required
                />
              </Field>
              <Field label={t("auth:email")} icon={UserIcon}>
                <input
                  type="email"
                  name="email"
                  spellCheck={false}
                  autoComplete="username"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="input min-h-12"
                  placeholder="teacher@demo.edu"
                  required
                />
              </Field>
              <Field label={t("auth:password")} icon={LockClosedIcon}>
                <input
                  type="password"
                  name="password"
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="input min-h-12"
                  placeholder="••••••••"
                  required
                />
              </Field>
            </div>

            {error !== null && <LoginError error={error} />}

            <button
              type="submit"
              disabled={isSubmitting}
              className="btn btn-primary mt-7 min-h-12 w-full text-base"
            >
              {isSubmitting ? t("auth:signingIn") : <>{t("auth:signIn")}<ArrowRightIcon className="size-4" /></>}
            </button>
            <button type="button" onClick={() => setAccessDialogOpen(true)} className="mt-5 w-full text-sm text-muted hover:text-ink">
              {t("auth:cantSignIn")} <span className="font-semibold text-brand-600 underline underline-offset-4">{t("auth:recoverAccess")}</span>
            </button>
          </form>
        </div>
      </section>
      {accessDialogOpen && <AccessRequestDialog initialEmail={email} initialOrganizationSlug={organizationSlug} onClose={() => setAccessDialogOpen(false)} />}
    </main>
  );
}

function AccessRequestDialog({ initialEmail, initialOrganizationSlug, onClose }: { initialEmail: string; initialOrganizationSlug: string; onClose: () => void }) {
  const { t } = useTranslation(["auth", "common"]);
  const [email, setEmail] = useState(initialEmail);
  const [organizationSlug, setOrganizationSlug] = useState(initialOrganizationSlug);
  const [state, setState] = useState<"idle" | "submitting" | "submitted" | "error">("idle");
  const [error, setError] = useState<unknown>(null);

  const requestAccess = async (event: React.FormEvent) => {
    event.preventDefault();
    setError(null);
    setState("submitting");
    try {
      await api.post("/auth/password-reset/request", { email, organization_slug: organizationSlug });
      setState("submitted");
    } catch (requestError) {
      setError(requestError);
      setState("error");
    }
  };

  const presentation = error !== null ? getApiErrorPresentation(error, "auth") : null;
  const errorMessage = presentation?.status === 429 ? t("auth:passwordResetRateLimited") : presentation?.description;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto overscroll-contain bg-navy/55 p-4" role="presentation">
      <section className="card my-auto w-full max-w-md p-6 sm:p-7" role="dialog" aria-modal="true" aria-labelledby="access-request-heading" aria-describedby="access-request-description">
        <div className="flex items-start justify-between gap-4"><div className="flex size-11 items-center justify-center rounded-xl bg-[var(--color-brand-50)] text-[var(--color-brand-600)]"><KeyIcon aria-hidden="true" className="size-6" /></div><button type="button" onClick={onClose} className="rounded-lg p-1.5 text-[var(--color-muted)] hover:bg-[var(--color-surface)] hover:text-[var(--color-ink)]" aria-label={t("auth:closeRecoveryDialog")}><XMarkIcon aria-hidden="true" className="size-5" /></button></div>
        <h2 id="access-request-heading" className="mt-4 font-display text-xl font-bold text-[var(--color-ink)]">{t("auth:recoverAccessHeading")}</h2>
        {state === "submitted" ? <div className="mt-4"><p className="rounded-xl bg-[var(--color-success-50)] px-3 py-2.5 text-sm leading-6 text-[var(--color-success-500)]" role="status">{t("auth:passwordResetRequestSent")}</p><p className="mt-4 text-sm leading-6 text-[var(--color-muted)]">{t("auth:contactAdministrator")}</p><button type="button" onClick={onClose} className="btn btn-primary mt-5 w-full">{t("auth:closeRecoveryDialog")}</button></div> : <form onSubmit={requestAccess} className="mt-4 space-y-4"><p id="access-request-description" className="text-sm leading-6 text-[var(--color-muted)]">{t("auth:recoverAccessDescription")}</p><label className="block"><span className="form-label flex items-center gap-1.5"><BuildingLibraryIcon aria-hidden="true" className="size-4" />{t("auth:organization")}</span><input value={organizationSlug} onChange={(event) => setOrganizationSlug(event.target.value)} className="input" required /></label><label className="block"><span className="form-label flex items-center gap-1.5"><UserIcon aria-hidden="true" className="size-4" />{t("auth:email")}</span><input type="email" value={email} onChange={(event) => setEmail(event.target.value)} className="input" required /></label><p className="rounded-xl bg-[var(--color-surface)] px-3 py-2.5 text-sm leading-6 text-[var(--color-muted)]">{t("auth:contactAdministrator")}</p>{state === "error" && <p className="rounded-xl bg-[var(--color-danger-50)] px-3 py-2.5 text-sm font-medium text-[var(--color-danger-500)]" role="alert">{errorMessage}</p>}<button disabled={state === "submitting"} className="btn btn-primary w-full">{state === "submitting" ? t("auth:sendingRecoveryInstructions") : t("auth:sendRecoveryInstructions")}</button></form>}
      </section>
    </div>
  );
}

function LoginError({ error }: { error: unknown }) {
  const { t } = useTranslation("auth");
  const presentation = getApiErrorPresentation(error, "auth");
  const message = presentation.status === 401 || presentation.status === 403
    ? t("invalidCredentials")
    : presentation.description;
  return <p className="mt-4 rounded-xl bg-[var(--color-danger-50)] px-3 py-2.5 text-sm font-medium text-[var(--color-danger-500)]" role="alert">{message}</p>;
}

function Field({ label, icon: Icon, children }: { label: string; icon: typeof BuildingLibraryIcon; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="form-label flex items-center gap-1.5"><Icon className="size-4 text-[var(--color-muted)]" />{label}</span>{children}
    </label>
  );
}
