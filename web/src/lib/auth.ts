import "server-only";

import { redirect } from "next/navigation";
import { connection } from "next/server";

import { prisma } from "@/lib/prisma";
import { createSupabaseServerClient, isSupabaseConfigured } from "@/lib/supabase";

export type AdminSession = {
  email: string;
  userId: string;
  role: "ADMIN" | "SUPERADMIN";
  devBypass?: boolean;
};

/**
 * Local-development shortcut for UI work without Supabase Auth.
 * It requires BOTH a non-production build and an explicit opt-in env var,
 * so it can never activate in a deployed production environment.
 */
function devBypassEnabled(): boolean {
  return process.env.NODE_ENV === "development" && process.env.ADMIN_DEV_BYPASS === "true";
}

export async function getAdminSession(): Promise<AdminSession | null> {
  if (!isSupabaseConfigured()) {
    return null;
  }
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user?.email) {
    return null;
  }

  // Being signed in is not enough - the user must be an explicit admin.
  const admin = await prisma.adminUser.findUnique({ where: { email: user.email } });
  if (!admin) {
    return null;
  }
  return { email: admin.email, userId: user.id, role: admin.role };
}

/** Page/action guard: redirects to the login page when not an admin. */
export async function requireAdmin(): Promise<AdminSession> {
  // Admin output depends on cookies + the database: never prerender it.
  await connection();
  if (devBypassEnabled()) {
    return { email: "dev-bypass@localhost", userId: "dev-bypass", role: "SUPERADMIN", devBypass: true };
  }
  const session = await getAdminSession();
  if (!session) {
    redirect("/admin/login");
  }
  return session;
}
