import Link from "next/link";

import { logout } from "@/app/actions/auth";
import { buttonClass } from "@/components/admin/ui";
import { requireAdmin } from "@/lib/auth";

// Admin pages depend on cookies - they are dynamic by nature.
export const instant = false;

export default async function AdminLayout({ children }: LayoutProps<"/admin">) {
  const session = await requireAdmin();

  return (
    <div className="min-h-screen bg-zinc-50">
      <header className="border-b border-zinc-200 bg-white">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3">
          <div className="flex items-center gap-6">
            <Link href="/admin" className="text-sm font-semibold tracking-tight text-zinc-900">
              Syllabus Navigator <span className="text-emerald-600">Admin</span>
            </Link>
            <nav className="flex items-center gap-4 text-sm text-zinc-600">
              <Link href="/admin" className="hover:text-zinc-900">
                Versions
              </Link>
              <Link href="/admin/upload" className="hover:text-zinc-900">
                Upload
              </Link>
            </nav>
          </div>
          <div className="flex items-center gap-3">
            <span className="hidden text-xs text-zinc-500 sm:inline">{session.email}</span>
            {session.devBypass ? (
              <span className="rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-800 ring-1 ring-inset ring-amber-300">
                DEV BYPASS
              </span>
            ) : (
              <form action={logout}>
                <button type="submit" className={buttonClass("secondary")}>
                  Sign out
                </button>
              </form>
            )}
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-4 py-8">{children}</main>
    </div>
  );
}
