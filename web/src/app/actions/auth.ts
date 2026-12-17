"use server";

import { redirect } from "next/navigation";

import { createSupabaseServerClient, isSupabaseConfigured } from "@/lib/supabase";

/** Sign in with Supabase Auth (admin users only - checked by requireAdmin). */
export async function login(formData: FormData): Promise<void> {
  if (!isSupabaseConfigured()) {
    redirect("/admin/login?error=" + encodeURIComponent("Supabase Auth is not configured"));
  }
  const email = String(formData.get("email") ?? "").trim();
  const password = String(formData.get("password") ?? "");
  if (!email || !password) {
    redirect("/admin/login?error=" + encodeURIComponent("Email and password are required"));
  }

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) {
    redirect("/admin/login?error=" + encodeURIComponent(error.message));
  }
  redirect("/admin");
}

export async function logout(): Promise<void> {
  if (isSupabaseConfigured()) {
    const supabase = await createSupabaseServerClient();
    await supabase.auth.signOut();
  }
  redirect("/admin/login");
}
