"use client";

import { FormEvent, Suspense, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";

import { BrandMark } from "@/components/BrandMark";
import { useAuth } from "@/lib/auth-context";
import { loginWithPassword, requestOtp, verifyOtp } from "@/lib/auth";

const ROLE_HOME: Record<string, string> = {
  landlord: "/landlord",
  reseller: "/reseller",
  investor: "/investor",
  caretaker: "/caretaker",
  admin: "/admin",
  tenant: "/",
};

const QUICK_ACCOUNTS = [
  { username: "admin", label: "Admin" },
  { username: "landlord", label: "Landlord" },
  { username: "reseller", label: "Reseller" },
  { username: "investor", label: "Investor" },
  { username: "caretaker", label: "Caretaker" },
];

export default function LoginPage() {
  return (
    <Suspense fallback={null}>
      <LoginForm />
    </Suspense>
  );
}

function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { refresh } = useAuth();

  const [mode, setMode] = useState<"password" | "otp">("password");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [phoneNumber, setPhoneNumber] = useState("");
  const [code, setCode] = useState("");
  const [otpRequested, setOtpRequested] = useState(false);
  const [debugCode, setDebugCode] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function afterLogin(user: { role: string; is_super_admin: boolean }) {
    await refresh();
    const next = searchParams.get("next");
    const destination = next || (user.is_super_admin ? "/admin" : ROLE_HOME[user.role] ?? "/");
    router.push(destination);
  }

  async function handlePasswordSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setIsSubmitting(true);
    try {
      const { user } = await loginWithPassword(username, password);
      await afterLogin(user);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Login failed.");
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleQuickSignIn(account: string) {
    setError(null);
    setIsSubmitting(true);
    try {
      const { user } = await loginWithPassword(account, "demo-access");
      await afterLogin(user);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Login failed.");
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleOtpRequest(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setIsSubmitting(true);
    try {
      const result = await requestOtp(phoneNumber);
      setOtpRequested(true);
      setDebugCode(result.debug_code ?? null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not send a code.");
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleOtpVerify(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setIsSubmitting(true);
    try {
      const { user } = await verifyOtp(phoneNumber, code);
      await afterLogin(user);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Invalid or expired code.");
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <main className="grid min-h-screen bg-mist-50 lg:grid-cols-2">
      <div className="relative hidden overflow-hidden bg-ink-900 lg:block">
        <img
          src="/images/hero_nairobi_apartments_1798540828221.jpg"
          alt="Modern residential apartments in Nairobi managed with Makao"
          referrerPolicy="no-referrer"
          className="h-full w-full object-cover opacity-85"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-ink-900/90 via-ink-900/35 to-ink-900/20" />
        <div className="absolute inset-x-10 bottom-10 text-mist-50">
          <div className="mb-4 flex items-center gap-3">
            <BrandMark inverted />
            <span className="font-serif text-2xl font-medium">Makao</span>
          </div>
          <h2 className="max-w-md font-serif text-3xl font-medium leading-tight">
            Rent collection, WhatsApp workflows, and KRA returns on one ledger.
          </h2>
          <p className="mt-3 max-w-md text-sm text-mist-200">
            Every invoice and receipt is standardized in PDF and settled exclusively through FortPesa STK Push or Card checkout.
          </p>
        </div>
      </div>

      <div className="flex items-center justify-center p-6 sm:p-10">
        <div className="w-full max-w-sm rounded-xl border border-border bg-surface p-8 shadow-ledger">
          <div className="mb-7 flex items-center gap-3">
            <BrandMark className="h-10 w-10" />
            <div>
              <p className="font-serif text-xl font-medium leading-none text-ink-900">Makao</p>
              <p className="mt-1 text-xs text-ink-500">Sign in to your workspace</p>
            </div>
          </div>

          <div className="mb-5 flex gap-1 rounded-lg bg-mist-100 p-1 text-xs font-medium">
            <button
              type="button"
              onClick={() => {
                setMode("password");
                setError(null);
              }}
              className={`flex-1 rounded-md py-2 transition-colors whitespace-nowrap ${
                mode === "password" ? "bg-white text-ink-900 shadow-sm" : "text-ink-600"
              }`}
            >
              Username
            </button>
            <button
              type="button"
              onClick={() => {
                setMode("otp");
                setError(null);
              }}
              className={`flex-1 rounded-md py-2 transition-colors whitespace-nowrap ${
                mode === "otp" ? "bg-white text-ink-900 shadow-sm" : "text-ink-600"
              }`}
            >
              Phone (OTP)
            </button>
          </div>

          {error && <p className="mb-4 rounded-lg bg-rust-50 px-3 py-2 text-xs text-rust-700">{error}</p>}

          {mode === "password" ? (
            <form onSubmit={handlePasswordSubmit} className="space-y-4">
              <div>
                <label className="mb-1 block text-xs font-medium text-ink-700">Username</label>
                <input
                  required
                  autoFocus
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="admin, landlord, reseller…"
                  className="w-full rounded-md border border-border bg-white px-3 py-2 text-sm text-ink-900 focus:outline-none focus:ring-2 focus:ring-teal-600"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-ink-700">Password</label>
                <input
                  required
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter password"
                  className="w-full rounded-md border border-border bg-white px-3 py-2 text-sm text-ink-900 focus:outline-none focus:ring-2 focus:ring-teal-600"
                />
              </div>
              <button
                type="submit"
                disabled={isSubmitting}
                className="w-full rounded-md bg-teal-600 py-2.5 text-sm font-medium text-white transition-colors hover:bg-teal-500 disabled:opacity-60"
              >
                {isSubmitting ? "Signing in…" : "Sign in"}
              </button>
            </form>
          ) : otpRequested ? (
            <form onSubmit={handleOtpVerify} className="space-y-4">
              <div>
                <label className="mb-1 block text-xs font-medium text-ink-700">6-digit code</label>
                <input
                  required
                  autoFocus
                  inputMode="numeric"
                  maxLength={6}
                  value={code}
                  onChange={(e) => setCode(e.target.value)}
                  className="w-full rounded-md border border-border bg-white px-3 py-2 text-center font-mono text-lg tracking-[0.5em] text-ink-900 focus:outline-none focus:ring-2 focus:ring-teal-600"
                />
                {debugCode && (
                  <p className="mt-2 text-xs text-amber-800">
                    Verification code: <span className="font-mono font-semibold">{debugCode}</span>
                  </p>
                )}
              </div>
              <button
                type="submit"
                disabled={isSubmitting}
                className="w-full rounded-md bg-teal-600 py-2.5 text-sm font-medium text-white transition-colors hover:bg-teal-500 disabled:opacity-60"
              >
                {isSubmitting ? "Verifying…" : "Verify & sign in"}
              </button>
              <button
                type="button"
                onClick={() => {
                  setOtpRequested(false);
                  setCode("");
                  setDebugCode(null);
                }}
                className="w-full text-center text-xs text-ink-500 hover:text-ink-800"
              >
                Use a different number
              </button>
            </form>
          ) : (
            <form onSubmit={handleOtpRequest} className="space-y-4">
              <div>
                <label className="mb-1 block text-xs font-medium text-ink-700">Phone number</label>
                <input
                  required
                  autoFocus
                  type="tel"
                  placeholder="+254700000002"
                  value={phoneNumber}
                  onChange={(e) => setPhoneNumber(e.target.value)}
                  className="w-full rounded-md border border-border bg-white px-3 py-2 text-sm text-ink-900 focus:outline-none focus:ring-2 focus:ring-teal-600"
                />
              </div>
              <button
                type="submit"
                disabled={isSubmitting}
                className="w-full rounded-md bg-teal-600 py-2.5 text-sm font-medium text-white transition-colors hover:bg-teal-500 disabled:opacity-60"
              >
                {isSubmitting ? "Sending…" : "Send code"}
              </button>
            </form>
          )}

          <div className="mt-6 border-t border-border pt-5">
            <p className="mb-2.5 text-xs text-ink-500">Quick role preview</p>
            <div className="flex flex-wrap gap-1.5">
              {QUICK_ACCOUNTS.map((acct) => (
                <button
                  key={acct.username}
                  type="button"
                  disabled={isSubmitting}
                  onClick={() => handleQuickSignIn(acct.username)}
                  className="rounded-md border border-border bg-surface-100 px-2.5 py-1.5 text-xs font-medium text-ink-700 transition-colors hover:border-teal-600 hover:text-teal-700 whitespace-nowrap"
                >
                  {acct.label}
                </button>
              ))}
            </div>
          </div>

          <p className="mt-6 text-center text-xs text-ink-500">
            <Link href="/" className="hover:text-ink-900">
              Back to home
            </Link>
          </p>
        </div>
      </div>
    </main>
  );
}
