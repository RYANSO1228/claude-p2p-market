const SUPABASE_URL =
  process.env.NEXT_PUBLIC_SUPABASE_URL ||
  "https://vgqgmkppswwkvofvdkkr.supabase.co";

const SUPABASE_ANON_KEY =
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InZncWdta3Bwc3d3a3ZvZnZka2tyIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTcyMzI4NzgsImV4cCI6MjExMjgwODg3OH0.Pn0-SC-g4q9p3OUD3eI1f3CjlW-2WcvKIZUfaFoQggw";

export const ADMIN_EMAIL = (
  process.env.ADMIN_EMAIL || "szwdly@foxmail.com"
).toLowerCase();

export interface VerifiedUser {
  id: string;
  email: string;
  isAdmin: boolean;
}

/**
 * Verifies the Bearer JWT from the Authorization header directly against Supabase Auth.
 */
export async function verifyRequestUser(
  request: Request
): Promise<VerifiedUser | null> {
  const authHeader = request.headers.get("authorization") || "";
  const token = authHeader.startsWith("Bearer ")
    ? authHeader.slice(7).trim()
    : "";
  if (!token) return null;

  try {
    const res = await fetch(`${SUPABASE_URL}/auth/v1/user`, {
      headers: {
        apikey: SUPABASE_ANON_KEY,
        Authorization: `Bearer ${token}`,
      },
      cache: "no-store",
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { id?: string; email?: string };
    if (!data.id || !data.email) return null;
    return {
      id: data.id,
      email: data.email,
      isAdmin: data.email.toLowerCase() === ADMIN_EMAIL,
    };
  } catch {
    return null;
  }
}
