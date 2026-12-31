import { useTranslation } from "../i18n/Language"
import {
  ArrowRight,
  CheckCircle2,
  Eye,
  EyeOff,
  LockKeyhole,
  ShieldCheck,
  Sparkles,
} from "lucide-react"
import { useState, type FormEvent } from "react"
import { Button, Field, inputClass } from "../components/ui"
import { api, type User } from "../features/lab/client"

export default function AuthPage({
  onLogin,
}: {
  onLogin: (user: User) => void
}) {
  const tr = useTranslation()

  const [mode, setMode] = useState<"login" | "register">("login")
  const [showPassword, setShowPassword] = useState(false)
  const [error, setError] = useState("")
  const [pending, setPending] = useState(false)
  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    setPending(true)
    setError("")
    try {
      onLogin(
        await api<User>("/api/auth", {
          method: "POST",
          body: JSON.stringify({
            action: mode,
            email: form.get("email"),
            password: form.get("password"),
            name: form.get("name"),
            inviteCode: form.get("inviteCode"),
          }),
        }),
      )
    } catch (e) {
      setError(e instanceof Error ? e.message : "Authentication failed")
    } finally {
      setPending(false)
    }
  }
  return (
    <div className="grid min-h-screen bg-canvas/70 lg:grid-cols-[1.05fr_0.95fr]">
      <section className="relative hidden overflow-hidden bg-sidebar p-12 text-white lg:flex lg:flex-col">
        <div className="absolute -left-36 -top-44 size-[34rem] rounded-full border-[5rem] border-white/5" />
        <div className="absolute -bottom-48 -right-36 size-[32rem] rounded-full border-[5rem] border-accent/10" />
        <div className="relative flex items-center gap-3">
          <div className="grid size-11 place-items-center rounded-2xl bg-accent font-display text-xl font-black text-sidebar">
            F
          </div>
          <div>
            <p className="font-display text-xl font-bold">FinTest</p>
            <p className="text-[10px] font-semibold uppercase tracking-widest text-sidebar-muted">
              {tr("QA banking lab")}
            </p>
          </div>
        </div>
        <div className="relative my-auto max-w-xl">
          <div className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/5 px-3 py-2 text-xs font-semibold text-accent">
            <Sparkles size={14} /> {tr("Banking built for quality")}
          </div>
          <h1 className="mt-7 font-display text-5xl font-semibold leading-tight tracking-tight xl:text-6xl">
            {tr("One workspace.")}
            <br />
            {tr("Every quality signal.")}
          </h1>
          <p className="mt-6 max-w-lg text-base leading-7 text-sidebar-text">
            {tr(
              "Experience a complete digital bank and the QA workspace that keeps every requirement, test, defect, and release connected.",
            )}
          </p>
          <div className="mt-10 grid grid-cols-3 gap-3">
            {[
              ["API", "Real HTTP"],
              ["SQL", "Synthetic data"],
              ["QA", "Practice workspace"],
            ].map(([value, label]) => (
              <div
                key={label}
                className="rounded-2xl border border-white/10 bg-white/5 p-4"
              >
                <p className="font-display text-2xl font-semibold">{value}</p>
                <p className="mt-1 text-xs text-sidebar-muted">{tr(label)}</p>
              </div>
            ))}
          </div>
        </div>
        <p className="relative text-xs text-sidebar-muted">
          {tr("Secure synthetic environment · No real funds")}
        </p>
      </section>
      <main className="flex items-center justify-center bg-canvas p-5 sm:p-10">
        <div className="w-full max-w-md">
          <div className="mb-10 flex items-center gap-3 lg:hidden">
            <div className="grid size-10 place-items-center rounded-xl bg-sidebar font-display text-lg font-black text-accent">
              F
            </div>
            <p className="font-display text-xl font-bold">FinTest</p>
          </div>
          <div className="flex rounded-xl bg-panel p-1 shadow-card">
            <button
              onClick={() => setMode("login")}
              className={`flex-1 rounded-lg px-4 py-2.5 text-sm font-bold transition ${
                mode === "login" ? "bg-sidebar text-white" : "text-muted"
              }`}
            >
              {tr("Sign in")}
            </button>
            <button
              onClick={() => setMode("register")}
              className={`flex-1 rounded-lg px-4 py-2.5 text-sm font-bold transition ${
                mode === "register" ? "bg-sidebar text-white" : "text-muted"
              }`}
            >
              {tr("Create account")}
            </button>
          </div>
          <div className="mt-8">
            <p className="text-xs font-bold uppercase tracking-widest text-accent-strong">
              {mode === "login" ? tr("Welcome back") : tr("Start exploring")}
            </p>
            <h2 className="mt-2 font-display text-3xl font-semibold tracking-tight">
              {mode === "login"
                ? tr("Sign in to FinTest")
                : tr("Create your workspace")}
            </h2>
            <p className="mt-2 text-sm leading-6 text-muted">
              {mode === "login"
                ? tr("Use your synthetic .test email and a practice password.")
                : tr(
                    "Your safe, synthetic banking environment is ready in seconds.",
                  )}
            </p>
          </div>
          <form className="mt-8 space-y-5" onSubmit={submit}>
            {mode === "register" && (
              <Field label={tr("Full name")}>
                <input
                  className={inputClass}
                  name="name"
                  required
                  placeholder="Alex Lewis"
                />
              </Field>
            )}
            <Field label={tr("Practice email (.test)")}>
              <input
                className={inputClass}
                type="email"
                name="email"
                required
                placeholder="alex@example.test"
              />
            </Field>
            <Field label={tr("Password")}>
              <div className="relative">
                <LockKeyhole
                  className="absolute left-3.5 top-3.5 text-muted"
                  size={17}
                />
                <input
                  className={`${inputClass} px-10`}
                  type={showPassword ? "text" : "password"}
                  name="password"
                  required
                  minLength={8}
                  placeholder={tr("Practice password")}
                />
                <button
                  type="button"
                  aria-label={
                    showPassword ? tr("Hide password") : tr("Show password")
                  }
                  aria-pressed={showPassword}
                  onClick={() => setShowPassword((v) => !v)}
                  className="absolute right-2 top-2 rounded-lg p-1.5 text-muted hover:bg-canvas"
                >
                  {showPassword ? <EyeOff size={17} /> : <Eye size={17} />}
                </button>
              </div>
            </Field>
            {mode === "register" && (
              <Field label={tr("Invitation code (required on hosted QA)")}>
                <input
                  className={inputClass}
                  name="inviteCode"
                  placeholder={tr("One-time invitation")}
                  autoComplete="off"
                />
              </Field>
            )}
            <p className="text-xs text-muted">
              {tr(
                "Use fictional details only. Never enter your real email or password.",
              )}
            </p>
            {error && (
              <p role="alert" className="text-sm text-danger">
                {tr(error)}
              </p>
            )}
            <Button type="submit" disabled={pending} className="w-full py-3.5">
              {mode === "login" ? tr("Enter workspace") : tr("Create account")}{" "}
              <ArrowRight size={16} />
            </Button>
          </form>
          <div className="mt-7 flex items-center justify-center gap-5 text-xs font-semibold text-muted">
            <span className="flex items-center gap-1.5">
              <ShieldCheck size={14} className="text-success" />{" "}
              {tr("Secure login")}
            </span>
            <span className="flex items-center gap-1.5">
              <CheckCircle2 size={14} className="text-success" />{" "}
              {tr("Demo ready")}
            </span>
          </div>
        </div>
      </main>
    </div>
  )
}
