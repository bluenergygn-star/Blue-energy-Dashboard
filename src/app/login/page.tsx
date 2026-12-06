"use client";

import { FormEvent, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/components/auth";
import { Logo } from "@/components/ui";

export default function LoginPage() {
  const router = useRouter();
  const { session, ready } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);

  useEffect(() => {
    if (ready && session) router.replace("/");
  }, [ready, session, router]);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    setBusy(false);
    if (error) setError(error.message === "Invalid login credentials" ? "Email ou mot de passe incorrect" : error.message);
  }

  async function reset() {
    if (!email) {
      setError("Saisissez d'abord votre email");
      return;
    }
    const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: window.location.origin + "/login" });
    if (error) setError(error.message);
    else setSent(true);
  }

  return (
    <div className="login">
      <form className="box" onSubmit={submit}>
        <div className="brand">
          <Logo size={42} />
          <div>
            <b>blue energy</b>
            <div className="muted small">Dashboard · Livré. Pesé. Sécurisé.</div>
          </div>
        </div>
        <div className="field">
          <label>Email professionnel</label>
          <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required autoComplete="email" />
        </div>
        <div className="field">
          <label>Mot de passe</label>
          <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} required autoComplete="current-password" />
        </div>
        {error && <div className="error">{error}</div>}
        {sent && <div className="note" style={{ marginBottom: 12 }}>Un lien de réinitialisation a été envoyé.</div>}
        <button className="btn" style={{ width: "100%", justifyContent: "center", height: 44 }} disabled={busy}>
          {busy ? "Connexion…" : "Se connecter"}
        </button>
        <button type="button" className="muted small" style={{ marginTop: 14, display: "block" }} onClick={reset}>
          Mot de passe oublié
        </button>
      </form>
    </div>
  );
}
