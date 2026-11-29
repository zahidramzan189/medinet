"use client";
import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { api, refreshSession, tokenStore } from "@/lib/api";
import type { Role, TokenResponse, User } from "@/types/api";

export const ROLE_HOME: Record<Role, string> = {
  customer: "/customer", pharmacist: "/pharmacy", admin: "/admin", delivery: "/delivery", analyst: "/analyst",
};

interface AuthCtx {
  user: User | null; loading: boolean;
  login: (email: string, password: string, remember: boolean, expectedRole?: Role) => Promise<User>;
  logout: () => Promise<void>; refreshUser: () => Promise<void>; setUser: (u: User) => void;
}
const Ctx = createContext<AuthCtx | null>(null);
const AUTH_CHANNEL = "medinet-auth";
function broadcast(msg: { type: "login" | "logout"; userId?: number }) {
  try { const c = new BroadcastChannel(AUTH_CHANNEL); c.postMessage(msg); c.close(); } catch { /* unsupported */ }
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const router = useRouter();

  useEffect(() => {
    const off = tokenStore.subscribe((t) => setUser(t?.user ?? null));
    refreshSession().finally(() => setLoading(false));
    // All tabs share one session cookie. When another tab signs in or out, follow it right away instead of
    // discovering a different account on the next reload.
    let bc: BroadcastChannel | null = null;
    try {
      bc = new BroadcastChannel(AUTH_CHANNEL);
      bc.onmessage = (e: MessageEvent<{ type: "login" | "logout"; userId?: number }>) => {
        if (e.data?.type === "logout") { tokenStore.set(null); setUser(null); }
        else if (e.data?.type === "login") refreshSession();
      };
    } catch { /* BroadcastChannel unsupported */ }
    return () => { off(); bc?.close(); };
  }, []);

  const login = useCallback(async (email: string, password: string, remember: boolean, expectedRole?: Role) => {
    const t = await api<TokenResponse>("/auth/login", { method: "POST", body: { email, password, remember_me: remember, expected_role: expectedRole } });
    tokenStore.set(t.access_token);
    setUser(t.user);
    broadcast({ type: "login", userId: t.user.id });
    return t.user;
  }, []);

  const logout = useCallback(async () => {
    try { await api("/auth/logout", { method: "POST" }); } finally {
      tokenStore.set(null); setUser(null); broadcast({ type: "logout" }); router.push("/login");
    }
  }, [router]);

  const refreshUser = useCallback(async () => { setUser(await api<User>("/auth/me")); }, []);

  return <Ctx.Provider value={{ user, loading, login, logout, refreshUser, setUser }}>{children}</Ctx.Provider>;
}

export function useAuth() {
  const c = useContext(Ctx);
  if (!c) throw new Error("useAuth outside AuthProvider");
  return c;
}
