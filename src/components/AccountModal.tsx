"use client";

import { useState } from "react";
import { Choices, ErrorBox, Field, Modal } from "./ui";
import { q, useLive } from "@/lib/hooks";
import { supabase } from "@/lib/supabase";
import { normalizePhone, ROLE_LABEL } from "@/lib/format";
import { useAuth } from "@/components/auth";
import type { Role } from "@/lib/types";

/**
 * Création d'un compte de terrain ou du personnel.
 * Le profil est relié au compte Supabase Auth à la première connexion
 * (par SMS pour le terrain, par email pour le personnel).
 *
 * Un numéro de téléphone = une seule catégorie (client, livreur ou vendeur). Si le numéro
 * est déjà pris, on le dit clairement ; l'administrateur peut alors faire passer ce compte
 * dans la nouvelle catégorie au lieu d'en créer un second.
 */
export function AccountModal({ role: initialRole, onClose, onDone }: { role: Role; onClose: () => void; onDone: () => void }) {
  const [role, setRole] = useState<Role>(initialRole);
  const [name, setName] = useState("");
  const [tel, setTel] = useState("");
  const [email, setEmail] = useState("");
  const [siteId, setSiteId] = useState("");
  const [vehicle, setVehicle] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [taken, setTaken] = useState<{ id: string; full_name: string; role: Role } | null>(null);
  const { profile: me } = useAuth();
  const { data: sites } = useLive(async () => q(supabase.from("sites").select("id, name").order("name")), [], []);
  const staff = ["admin", "dispatch", "agent_appel", "comptable"].includes(role);

  async function save() {
    setBusy(true);
    setErr(null);
    try {
      if (!name.trim()) throw new Error("Nom obligatoire");
      if (role === "vendeur" && !siteId) throw new Error("Choisissez le point de vente du vendeur");
      if (!staff && normalizePhone(tel).length < 12) throw new Error("Numéro de téléphone invalide (9 chiffres)");
      if (staff && !email.includes("@")) throw new Error("Email obligatoire pour le personnel du dashboard");
      // Le numéro est-il déjà pris ? (les numéros sont enregistrés sous la seule forme 224XXXXXXXXX)
      setTaken(null);
      if (tel) {
        const { data: owner } = await supabase.from("profiles").select("id, full_name, role").eq("phone", normalizePhone(tel)).maybeSingle();
        if (owner) {
          setTaken(owner as { id: string; full_name: string; role: Role });
          throw new Error(`Le numéro est déjà utilisé par ${owner.full_name} (${ROLE_LABEL[owner.role] ?? owner.role}). Un numéro ne peut avoir qu'une seule catégorie : client, livreur ou vendeur.`);
        }
      }
      await q(supabase.from("profiles").insert({
        full_name: name.trim(),
        phone: tel ? normalizePhone(tel) : null,
        email: staff ? email.trim().toLowerCase() : null,
        role,
        site_id: role === "vendeur" ? siteId : null,
        vehicle: role === "livreur" ? vehicle || null : null,
      }).select("id"));
      onDone();
    } catch (e) {
      const m = e instanceof Error ? e.message : String(e);
      // Le message de la base (« Le numéro … est déjà utilisé par un compte … ») est déjà clair : on le garde.
      setErr(m.includes("déjà utilisé") ? m : m.includes("duplicate") ? "Ce numéro ou cet email a déjà un compte." : m);
    } finally {
      setBusy(false);
    }
  }

  /** Fait passer le compte existant dans la catégorie choisie (sa fiche client est détachée par la base). */
  async function switchRole() {
    if (!taken) return;
    setBusy(true);
    setErr(null);
    try {
      await q(supabase.from("profiles").update({
        role,
        site_id: role === "vendeur" ? siteId || null : null,
        vehicle: role === "livreur" ? vehicle || null : null,
      }).eq("id", taken.id).select("id"));
      onDone();
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }
  // Seuls les comptes de terrain changent de catégorie ici ; le personnel du dashboard n'est jamais modifié depuis ce formulaire.
  const canSwitch = !!taken && me?.role === "admin" && !staff && taken.role !== role
    && ["client", "livreur", "vendeur"].includes(taken.role) && (role !== "vendeur" || !!siteId);

  return (
    <Modal title="Créer un compte" onClose={onClose}
           sub={staff ? "La personne crée ensuite son mot de passe depuis Supabase (invitation) avec cet email."
                      : "La personne se connecte à l'application avec ce numéro et le code reçu par SMS."}
           footer={<><button className="btn ghost" onClick={onClose}>Annuler</button>
             <button className="btn" onClick={save} disabled={busy}>Créer le compte</button></>}>
      <Field label="Rôle">
        <Choices<Role> value={role} onChange={setRole} options={[
          { value: "vendeur", label: "Vendeur" }, { value: "livreur", label: "Livreur" },
          { value: "dispatch", label: "Dispatch" }, { value: "agent_appel", label: "Agent d'appel" },
          { value: "comptable", label: "Comptable" }, { value: "admin", label: "Admin" },
        ]} />
      </Field>
      <Field label="Nom complet"><input value={name} onChange={(e) => setName(e.target.value)} /></Field>
      <Field label={staff ? "Téléphone (facultatif)" : "Téléphone"}>
        <input value={tel} onChange={(e) => setTel(e.target.value)} placeholder="651 23 00 00" />
      </Field>
      {staff && <Field label="Email"><input type="email" value={email} onChange={(e) => setEmail(e.target.value)} /></Field>}
      {role === "vendeur" && (
        <Field label="Point de vente">
          <select value={siteId} onChange={(e) => setSiteId(e.target.value)}>
            <option value="">— Choisir —</option>
            {((sites ?? []) as { id: string; name: string }[]).map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
        </Field>
      )}
      {role === "livreur" && <Field label="Véhicule"><input value={vehicle} onChange={(e) => setVehicle(e.target.value)} placeholder="Tricycle 05" /></Field>}
      <ErrorBox error={err} />
      {canSwitch && taken && (
        <div className="note" style={{ marginTop: 8 }}>
          Pour faire de {taken.full_name} un {ROLE_LABEL[role].toLowerCase()}, changez sa catégorie : son ancienne fiche client est
          détachée et il se connecte avec le même numéro.{" "}
          <button className="btn sm outline" onClick={switchRole} disabled={busy}>Passer en {ROLE_LABEL[role].toLowerCase()}</button>
        </div>
      )}
    </Modal>
  );
}
