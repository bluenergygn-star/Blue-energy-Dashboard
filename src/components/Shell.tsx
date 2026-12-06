"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { ReactNode, useEffect } from "react";
import {
  AlertTriangle, Box, CreditCard, Home, List, LogOut, MessageCircle, ScanLine, Store, Truck, Users,
} from "lucide-react";
import { useAuth } from "./auth";
import { Avatar, Logo } from "./ui";
import { useLive, q } from "@/lib/hooks";
import { supabase, supabaseConfigured } from "@/lib/supabase";
import { ROLE_LABEL } from "@/lib/format";

const NAV = [
  { href: "/", label: "Aperçu", icon: Home },
  { href: "/commandes", label: "Commandes et affectation", icon: List, dot: "orders" },
  { href: "/livreurs", label: "Livreurs", icon: Truck },
  { href: "/clients", label: "Clients", icon: Users },
  { href: "/parc", label: "Parc de bouteilles", icon: Box },
  { href: "/depots", label: "Dépôts et stock", icon: Store },
  { href: "/vendeurs", label: "Vendeurs et points de vente", icon: ScanLine, dot: "sync" },
  { href: "/reclamations", label: "Messages et réclamations", icon: MessageCircle, dot: "complaints" },
  { href: "/paiements", label: "Paiements et caisse", icon: CreditCard },
];

export function Shell({ children }: { children: ReactNode }) {
  const { ready, session, profile, isStaff, signOut } = useAuth();
  const router = useRouter();
  const path = usePathname();

  useEffect(() => {
    if (ready && !session) router.replace("/login");
  }, [ready, session, router]);

  const { data: badges } = useLive(
    async () => {
      if (!isStaff) return null;
      const [k] = await q(supabase.from("v_kpis").select("orders_waiting,complaints_open,emergencies_open,pending_sync"));
      return k as { orders_waiting: number; complaints_open: number; emergencies_open: number; pending_sync: number };
    },
    ["orders", "complaints", "profiles"],
    [isStaff],
  );

  if (!supabaseConfigured) {
    return (
      <div className="login">
        <div className="box">
          <h2>Configuration manquante</h2>
          <p className="muted" style={{ marginTop: 8 }}>
            Renseignez NEXT_PUBLIC_SUPABASE_URL et NEXT_PUBLIC_SUPABASE_ANON_KEY dans le fichier .env.local.
          </p>
        </div>
      </div>
    );
  }
  if (!ready || !session) return <div className="empty">Chargement…</div>;
  if (!isStaff) {
    return (
      <div className="login">
        <div className="box">
          <div className="brand"><Logo size={36} /><b>blue energy</b></div>
          <h2 style={{ fontWeight: 500 }}>Accès réservé au personnel</h2>
          <p className="muted" style={{ margin: "8px 0 16px" }}>
            {profile
              ? `Ce compte a le rôle « ${ROLE_LABEL[profile.role]} ». Le dashboard est ouvert aux rôles administrateur, dispatch, agent d'appel et comptable.`
              : "Aucun profil n'est associé à ce compte. Un administrateur doit créer votre profil avec cet email."}
          </p>
          <button className="btn" onClick={signOut}>Se déconnecter</button>
        </div>
      </div>
    );
  }

  const dots: Record<string, boolean> = {
    orders: (badges?.orders_waiting ?? 0) > 0,
    complaints: (badges?.complaints_open ?? 0) > 0,
    sync: (badges?.pending_sync ?? 0) > 0,
  };

  return (
    <div className="shell">
      <aside className="side">
        <div className="logo"><Logo size={40} light /></div>
        <nav className="nav">
          {NAV.map((n) => {
            const active = n.href === "/" ? path === "/" : path.startsWith(n.href);
            const Icon = n.icon;
            return (
              <Link key={n.href} href={n.href} className={active ? "active" : ""}>
                <Icon size={20} />
                {n.dot && dots[n.dot] && <span className="dot" />}
                <span className="tip">{n.label}</span>
              </Link>
            );
          })}
        </nav>
        <div className="bottom">
          <Link href="/reclamations?filtre=urgences" className="alert-btn" title="Urgences fuite">
            <AlertTriangle size={20} />
            {(badges?.emergencies_open ?? 0) > 0 && <span className="n">{badges?.emergencies_open}</span>}
          </Link>
          <div title={`${profile?.full_name} · ${ROLE_LABEL[profile?.role ?? "admin"]}`}>
            <Avatar name={profile?.full_name} />
          </div>
          <button onClick={signOut} title="Se déconnecter" style={{ color: "#aeb6c2" }}>
            <LogOut size={18} />
          </button>
        </div>
      </aside>
      <main className="main">{children}</main>
    </div>
  );
}
