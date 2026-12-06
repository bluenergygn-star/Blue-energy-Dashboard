"use client";

import { createContext, ReactNode, useContext, useEffect, useState } from "react";
import type { Session } from "@supabase/supabase-js";
import { supabase } from "@/lib/supabase";
import type { Profile, Role } from "@/lib/types";

const STAFF: Role[] = ["admin", "dispatch", "agent_appel", "comptable"];

interface AuthState {
  session: Session | null;
  profile: Profile | null;
  ready: boolean;
  isStaff: boolean;
  can: (...roles: Role[]) => boolean;
  signOut: () => Promise<void>;
}

const Ctx = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let alive = true;
    async function load(s: Session | null) {
      setSession(s);
      if (!s) {
        setProfile(null);
        setReady(true);
        return;
      }
      const { data } = await supabase.from("profiles").select("*").eq("auth_user_id", s.user.id).maybeSingle();
      if (!alive) return;
      setProfile((data as Profile) ?? null);
      setReady(true);
    }
    supabase.auth.getSession().then(({ data }) => load(data.session));
    const { data: sub } = supabase.auth.onAuthStateChange((_e, s) => load(s));
    return () => {
      alive = false;
      sub.subscription.unsubscribe();
    };
  }, []);

  const isStaff = !!profile && profile.active && STAFF.includes(profile.role);
  const value: AuthState = {
    session,
    profile,
    ready,
    isStaff,
    can: (...roles) => !!profile && (profile.role === "admin" || roles.includes(profile.role)),
    signOut: async () => {
      await supabase.auth.signOut();
    },
  };
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useAuth(): AuthState {
  const v = useContext(Ctx);
  if (!v) throw new Error("useAuth hors AuthProvider");
  return v;
}
