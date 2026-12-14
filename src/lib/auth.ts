const SUPABASE_URL =
  process.env.NEXT_PUBLIC_SUPABASE_URL ||
  "https://vgqgmkppswwkvofvdkkr.supabase.co";

const SUPABASE_ANON_KEY =
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InZncWdta3Bwc3d3a3ZvZnZka2tyIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTcyMzI4NzgsImV4cCI6MjExMjgwODg3OH0.Pn0-SC-g4q9p3OUD3eI1f3CjlW-2WcvKIZUfaFoQggw";

export interface AuthUser {
  id: string;
  email: string;
  accessToken?: string;
}

const STORAGE_KEY = "claudehub_user_v1";

export function loadUserSession(): AuthUser | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? (JSON.parse(raw) as AuthUser) : null;
  } catch {
    return null;
  }
}

export function saveUserSession(user: AuthUser) {
  if (typeof window === "undefined") return;
  localStorage.setItem(STORAGE_KEY, JSON.stringify(user));
}

export function clearUserSession() {
  if (typeof window === "undefined") return;
  localStorage.removeItem(STORAGE_KEY);
}

export async function signUpWithEmail(
  email: string,
  password: string
): Promise<{ user?: AuthUser; needsConfirm?: boolean; error?: string }> {
  try {
    const res = await fetch(`${SUPABASE_URL}/auth/v1/signup`, {
      method: "POST",
      headers: {
        apikey: SUPABASE_ANON_KEY,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ email, password }),
    });
    const data = await res.json();
    if (!res.ok) {
      return { error: data.msg || data.error_description || data.message || "注册失败" };
    }
    const id = data.user?.id || data.id;
    const userEmail = data.user?.email || data.email || email;
    if (data.access_token && id) {
      const user: AuthUser = { id, email: userEmail, accessToken: data.access_token };
      saveUserSession(user);
      return { user };
    }
    // If email confirmation is enabled on Supabase, still inform clearly
    return { needsConfirm: true };
  } catch {
    return { error: "网络错误，请稍后重试" };
  }
}

export async function signInWithEmail(
  email: string,
  password: string
): Promise<{ user?: AuthUser; error?: string }> {
  try {
    const res = await fetch(`${SUPABASE_URL}/auth/v1/token?grant_type=password`, {
      method: "POST",
      headers: {
        apikey: SUPABASE_ANON_KEY,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ email, password }),
    });
    const data = await res.json();
    if (!res.ok) {
      return { error: data.error_description || data.msg || "邮箱或密码错误" };
    }
    const user: AuthUser = {
      id: data.user?.id || email,
      email: data.user?.email || email,
      accessToken: data.access_token,
    };
    saveUserSession(user);
    return { user };
  } catch {
    return { error: "网络错误，请稍后重试" };
  }
}
