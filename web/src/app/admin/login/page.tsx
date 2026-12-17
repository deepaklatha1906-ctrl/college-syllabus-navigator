import Link from "next/link";

import { login } from "@/app/actions/auth";
import { buttonClass, inputClass, Notice } from "@/components/admin/ui";
import { isSupabaseConfigured } from "@/lib/supabase";

export const metadata = { title: "Admin sign in" };
// Admin pages depend on cookies/search params - they are dynamic by nature.
export const instant = false;

export default async function LoginPage({ searchParams }: PageProps<"/admin/login">) {
  const { error } = await searchParams;
  const message = Array.isArray(error) ? error[0] : error;
  const configured = isSupabaseConfigured();

  return (
    <div className="flex min-h-screen items-center justify-center bg-zinc-50 px-4">
      <div className="w-full max-w-sm rounded-2xl border border-zinc-200 bg-white p-8 shadow-sm">
        <h1 className="text-xl font-semibold tracking-tight text-zinc-900">Admin sign in</h1>
        <p className="mt-1 text-sm text-zinc-500">College Syllabus Navigator</p>

        {message ? (
          <div className="mt-4">
            <Notice tone="error">{message}</Notice>
          </div>
        ) : null}

        {configured ? (
          <form action={login} className="mt-6 space-y-4">
            <label className="block text-sm">
              <span className="mb-1 block font-medium text-zinc-700">Email</span>
              <input name="email" type="email" required autoComplete="email" className={inputClass} />
            </label>
            <label className="block text-sm">
              <span className="mb-1 block font-medium text-zinc-700">Password</span>
              <input name="password" type="password" required autoComplete="current-password" className={inputClass} />
            </label>
            <button type="submit" className={`${buttonClass("primary")} w-full`}>
              Sign in
            </button>
          </form>
        ) : (
          <div className="mt-6 space-y-3 text-sm text-zinc-600">
            <Notice>
              Supabase Auth is not configured. Set <code>NEXT_PUBLIC_SUPABASE_URL</code> and{" "}
              <code>NEXT_PUBLIC_SUPABASE_ANON_KEY</code> in <code>web/.env</code>.
            </Notice>
            <p>
              For local UI work only, you can set <code>ADMIN_DEV_BYPASS=true</code> (development mode
              only) and open <Link href="/admin" className="font-medium text-emerald-700 underline">/admin</Link>.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
