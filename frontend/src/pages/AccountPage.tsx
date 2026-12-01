import { LogIn, LogOut, ShieldCheck, UserPlus } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/motion/button/base";
import { Card } from "@/components/motion/card";
import {
  useCurrentUser,
  useLogin,
  useLogout,
  useRegister,
} from "@/hooks/useReconQueries";
import { formatAbsoluteTime } from "@/lib/formatters";

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function AccountPage() {
  const userQuery = useCurrentUser();
  const loginMutation = useLogin();
  const registerMutation = useRegister();
  const logoutMutation = useLogout();

  const [mode, setMode] = useState<"login" | "register">("login");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  const user = userQuery.data;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (mode === "register") {
      registerMutation.mutate({
        name: name.trim(),
        email: email.trim(),
        password,
      });
    } else {
      loginMutation.mutate({
        email: email.trim(),
        password,
      });
    }
  };

  const activeError =
    mode === "register"
      ? (registerMutation.error as Error | null)?.message
      : (loginMutation.error as Error | null)?.message;

  const isSubmitting =
    mode === "register" ? registerMutation.isPending : loginMutation.isPending;

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-6">
      {/* Page Header */}
      <div className="border-b border-[#1E293B] pb-5">
        <h1 className="text-[24px] leading-[32px] font-semibold tracking-[-0.02em] text-[#F8FAFC]">
          Account
        </h1>
        <p className="mt-0.5 text-sm text-[#94A3B8]">
          {user
            ? "Manage your active Recon session and evaluation identity."
            : "Sign in or register an account to attribute Playground checks and approvals."}
        </p>
      </div>

      {user ? (
        <section className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          <div className="lg:col-span-4">
            <h2 className="text-sm font-semibold text-[#F8FAFC]">Signed-In Profile</h2>
            <p className="mt-1 text-xs leading-5 text-[#94A3B8]">
              Evaluations and human approval actions you submit are recorded under this verified workspace account.
            </p>
          </div>

          <div className="lg:col-span-8">
            <Card
              size="compact"
              className="gap-0 overflow-hidden rounded-[12px] border border-[#23304A] bg-[#141E30] py-0 shadow-[0_1px_2px_rgba(2,6,23,0.45),inset_0_1px_0_rgba(255,255,255,0.03)]"
            >
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#23304A] bg-[#0E1626] px-5 py-4">
                <div className="flex items-center gap-3">
                  <div className="flex size-10 items-center justify-center rounded-full bg-gradient-to-br from-[#3B82F6] to-[#6366F1] text-xs font-semibold text-white shadow-[0_2px_8px_rgba(59,130,246,0.35)]">
                    {getInitials(user.name)}
                  </div>
                  <div>
                    <p className="text-sm font-semibold text-[#F8FAFC]">{user.name}</p>
                    <p className="text-xs text-[#94A3B8]">{user.email}</p>
                  </div>
                </div>

                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={logoutMutation.isPending}
                  onClick={() => logoutMutation.mutate()}
                  className="h-8 rounded-[8px] border border-[#23304A] bg-[#141E30] px-3 text-xs font-medium text-[#E2E8F0] hover:border-[#334566] hover:bg-[#1A2740]"
                >
                  <LogOut className="size-3.5" aria-hidden="true" />
                  <span>{logoutMutation.isPending ? "Signing out..." : "Sign out"}</span>
                </Button>
              </div>

              <dl className="divide-y divide-[#1E293B] text-xs">
                <div className="grid grid-cols-1 gap-1 px-5 py-3.5 sm:grid-cols-3 sm:items-center">
                  <dt className="font-medium text-[#94A3B8]">Session status</dt>
                  <dd className="sm:col-span-2">
                    <span className="inline-flex items-center gap-1.5 rounded-full border border-[#10B981]/30 bg-[#10B981]/12 px-2.5 py-0.5 text-[11px] font-medium text-[#34D399]">
                      <span className="size-1.5 rounded-full bg-[#10B981]" />
                      Authenticated
                    </span>
                  </dd>
                </div>
                <div className="grid grid-cols-1 gap-1 px-5 py-3.5 sm:grid-cols-3 sm:items-center">
                  <dt className="font-medium text-[#94A3B8]">Account ID</dt>
                  <dd className="font-mono text-[#E2E8F0] sm:col-span-2">{user.id}</dd>
                </div>
                <div className="grid grid-cols-1 gap-1 px-5 py-3.5 sm:grid-cols-3 sm:items-center">
                  <dt className="font-medium text-[#94A3B8]">Registered</dt>
                  <dd className="text-[#E2E8F0] tabular-nums sm:col-span-2">
                    {formatAbsoluteTime(user.created_at)}
                  </dd>
                </div>
              </dl>
            </Card>
          </div>
        </section>
      ) : (
        <section className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          <div className="lg:col-span-5">
            <Card
              size="compact"
              className="gap-3 rounded-[12px] border border-[#23304A] bg-[#141E30] p-5 shadow-[0_1px_2px_rgba(2,6,23,0.45),inset_0_1px_0_rgba(255,255,255,0.03)]"
            >
              <div className="flex size-9 items-center justify-center rounded-[8px] bg-[#3B82F6]/15 text-[#60A5FA] ring-1 ring-[#3B82F6]/30">
                <ShieldCheck className="size-4.5" aria-hidden="true" />
              </div>
              <div>
                <h2 className="text-sm font-semibold text-[#F8FAFC]">Workspace Identity</h2>
                <p className="mt-1 text-xs leading-5 text-[#94A3B8]">
                  Create a local workspace account or sign in with existing credentials. No placeholder or dummy profiles are created automatically.
                </p>
              </div>
              <ul className="space-y-2 border-t border-[#1E293B] pt-3 text-xs text-[#CBD5E1]">
                <li className="flex items-center gap-2">
                  <span className="size-1.5 rounded-full bg-[#3B82F6]" />
                  <span>Password-hashed SQLite authentication</span>
                </li>
                <li className="flex items-center gap-2">
                  <span className="size-1.5 rounded-full bg-[#10B981]" />
                  <span>Real attribution in Playground checks</span>
                </li>
              </ul>
            </Card>
          </div>

          <div className="lg:col-span-7">
            <Card
              size="compact"
              className="gap-0 overflow-hidden rounded-[12px] border border-[#23304A] bg-[#141E30] py-0 shadow-[0_1px_2px_rgba(2,6,23,0.45),inset_0_1px_0_rgba(255,255,255,0.03)]"
            >
              <div className="flex items-center justify-between border-b border-[#23304A] bg-[#0E1626] px-5 py-3">
                <div className="inline-flex rounded-[8px] border border-[#23304A] bg-[#0B1120] p-0.5">
                  <button
                    type="button"
                    onClick={() => {
                      setMode("login");
                      loginMutation.reset();
                      registerMutation.reset();
                    }}
                    className={`rounded-[6px] px-3 py-1 text-xs font-medium transition-colors ${
                      mode === "login"
                        ? "bg-[#3B82F6] text-white"
                        : "text-[#94A3B8] hover:text-[#F1F5F9]"
                    }`}
                  >
                    Sign in
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMode("register");
                      loginMutation.reset();
                      registerMutation.reset();
                    }}
                    className={`rounded-[6px] px-3 py-1 text-xs font-medium transition-colors ${
                      mode === "register"
                        ? "bg-[#3B82F6] text-white"
                        : "text-[#94A3B8] hover:text-[#F1F5F9]"
                    }`}
                  >
                    Register
                  </button>
                </div>

                <span className="text-[11px] text-[#94A3B8]">
                  {mode === "login" ? "Existing user" : "New account"}
                </span>
              </div>

              <form onSubmit={handleSubmit} className="flex flex-col gap-4 p-5">
                {mode === "register" && (
                  <div>
                    <label
                      htmlFor="auth-name"
                      className="mb-1.5 block text-xs font-medium text-[#CBD5E1]"
                    >
                      Full name
                    </label>
                    <input
                      id="auth-name"
                      required
                      minLength={2}
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="Enter your name"
                      className="h-9 w-full rounded-[8px] border border-[#23304A] bg-[#0B1120] px-3 text-xs text-[#F1F5F9] placeholder:text-[#64748B] focus:border-[#3B82F6] focus:outline-none"
                    />
                  </div>
                )}

                <div>
                  <label
                    htmlFor="auth-email"
                    className="mb-1.5 block text-xs font-medium text-[#CBD5E1]"
                  >
                    Work email
                  </label>
                  <input
                    id="auth-email"
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@company.com"
                    className="h-9 w-full rounded-[8px] border border-[#23304A] bg-[#0B1120] px-3 text-xs text-[#F1F5F9] placeholder:text-[#64748B] focus:border-[#3B82F6] focus:outline-none"
                  />
                </div>

                <div>
                  <label
                    htmlFor="auth-password"
                    className="mb-1.5 block text-xs font-medium text-[#CBD5E1]"
                  >
                    Password
                  </label>
                  <input
                    id="auth-password"
                    type="password"
                    required
                    minLength={6}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Minimum 6 characters"
                    className="h-9 w-full rounded-[8px] border border-[#23304A] bg-[#0B1120] px-3 text-xs text-[#F1F5F9] placeholder:text-[#64748B] focus:border-[#3B82F6] focus:outline-none"
                  />
                </div>

                {activeError && (
                  <div
                    role="alert"
                    className="rounded-[8px] border border-[#F43F5E]/30 bg-[#F43F5E]/12 px-3 py-2 text-xs text-[#FB7185]"
                  >
                    {activeError}
                  </div>
                )}

                <div className="flex justify-end border-t border-[#1E293B] pt-3">
                  <Button
                    type="submit"
                    variant="primary"
                    size="sm"
                    disabled={isSubmitting}
                    className="h-9 w-full justify-center rounded-[8px] bg-[#3B82F6] px-4 text-xs font-medium text-white shadow-[0_1px_2px_rgba(37,99,235,0.4)] hover:bg-[#2563EB]"
                  >
                    {mode === "register" ? (
                      <UserPlus className="size-3.5" aria-hidden="true" />
                    ) : (
                      <LogIn className="size-3.5" aria-hidden="true" />
                    )}
                    <span>
                      {isSubmitting
                        ? mode === "register"
                          ? "Creating account..."
                          : "Signing in..."
                        : mode === "register"
                          ? "Create Account"
                          : "Sign In"}
                    </span>
                  </Button>
                </div>
              </form>
            </Card>
          </div>
        </section>
      )}
    </div>
  );
}
