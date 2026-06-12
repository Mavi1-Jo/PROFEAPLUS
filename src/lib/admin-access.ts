import "server-only";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export type AdminAccess = {
  isAdmin: boolean;
  role: "admin" | "superadmin" | null;
  source: "database" | "env" | null;
  email?: string | null;
};

function getAllowlistEmails(): string[] {
  const raw = process.env.ADMIN_EMAIL_ALLOWLIST ?? "";
  if (!raw.trim()) return [];
  return raw
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
}

export async function getCurrentAdminAccess(): Promise<AdminAccess> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user?.email) {
    return { isAdmin: false, role: null, source: null, email: null };
  }

  const email = user.email.toLowerCase();

  // Check database first (canonical source) using service role to bypass RLS
  const serviceClient = (await import("@/lib/supabase/service")).createServiceClient();
  const { data: adminRow } = await serviceClient
    .from("admin_users")
    .select("role, is_active")
    .or(`email.eq.${email},user_id.eq.${user.id}`)
    .eq("is_active", true)
    .maybeSingle();

  if (adminRow) {
    return {
      isAdmin: true,
      role: adminRow.role as "admin" | "superadmin",
      source: "database",
      email: user.email,
    };
  }

  // Fallback: server-only env allowlist (bootstrap / emergency)
  const allowlist = getAllowlistEmails();
  if (allowlist.length > 0 && allowlist.includes(email)) {
    return {
      isAdmin: true,
      role: "admin",
      source: "env",
      email: user.email,
    };
  }

  return { isAdmin: false, role: null, source: null, email: user.email };
}

export async function isCurrentUserAdmin(): Promise<boolean> {
  const access = await getCurrentAdminAccess();
  return access.isAdmin;
}

export async function requireAdmin(): Promise<AdminAccess> {
  const access = await getCurrentAdminAccess();
  if (!access.isAdmin) {
    notFound();
  }
  return access;
}
