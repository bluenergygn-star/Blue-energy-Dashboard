"use client";

import { useState } from "react";
import { Choices, ErrorBox, Field, Modal } from "./ui";
import { q, useLive } from "@/lib/hooks";
import { supabase } from "@/lib/supabase";

/**
 * Prépare un réassort d'un dépôt vers un point de vente : les bouteilles
 * pleines du dépôt passent « en transit » et le vendeur les scanne à l'arrivée.
 */
export function RestockModal({ toSite, onClose, onDone }: { toSite?: string; onClose: () => void; onDone: () => void }) {
  const [from, setFrom] = useState("");
  const [to, setTo] = useState(toSite ?? "");
  const [format, setFormat] = useState<"kg6" | "kg12">("kg12");
  const [qty, setQty] = useState(20);
  const [driver, setDriver] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const { data } = useLive(async () => {
    const [sites, avail] = await Promise.all([
      q(supabase.from("sites").select("id, name, kind").order("name")),
      from ? q(supabase.from("bottles").select("serial", { count: "exact" }).eq("site_id", from).eq("status", "depot")
        .eq("is_full", true).eq("format", format).limit(500)) : Promise.resolve([]),
    ]);
    return { sites: sites as { id: string; name: string; kind: string }[], avail: avail as { serial: string }[] };
  }, [], [from, format]);

  async function save() {
    setBusy(true);
    setErr(null);
    try {
      if (!from || !to || from === to) throw new Error("Choisissez un dépôt de départ et un point de vente différents");
      const serials = (data?.avail ?? []).slice(0, qty).map((b) => b.serial);
      if (!serials.length) throw new Error("Aucune bouteille pleine de ce format suivie dans le dépôt de départ");
      const ref = `R-${String(Date.now()).slice(-4)}`;
      const r = await q(supabase.from("restocks").insert({ ref, from_site: from, to_site: to, format, driver_name: driver || null }).select("id").single());
      const rid = (r as { id: string }).id;
      await q(supabase.from("restock_items").insert(serials.map((serial) => ({ restock_id: rid, serial }))).select("serial"));
      await q(supabase.from("bottles").update({ status: "transit" }).in("serial", serials).select("serial"));
      // Le stock du dépôt de départ diminue tout de suite
      const st = await q(supabase.from("site_stock").select("*").eq("site_id", from).single());
      const col = format === "kg6" ? "full_6" : "full_12";
      await q(supabase.from("site_stock").update({ [col]: Math.max(0, (st as Record<string, number>)[col] - serials.length) })
        .eq("site_id", from).select("site_id"));
      onDone();
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  const sites = data?.sites ?? [];
  return (
    <Modal title="Envoyer un réassort" sub="Le vendeur scanne chaque bouteille à la réception" onClose={onClose}
           footer={<><button className="btn ghost" onClick={onClose}>Annuler</button>
             <button className="btn" onClick={save} disabled={busy}>Créer le bon</button></>}>
      <div className="row">
        <div className="grow"><Field label="Depuis">
          <select value={from} onChange={(e) => setFrom(e.target.value)}>
            <option value="">— Dépôt —</option>
            {sites.filter((s) => s.kind === "depot").map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select></Field></div>
        <div className="grow"><Field label="Vers">
          <select value={to} onChange={(e) => setTo(e.target.value)}>
            <option value="">— Point de vente —</option>
            {sites.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select></Field></div>
      </div>
      <Field label="Format"><Choices value={format} onChange={setFormat}
        options={[{ value: "kg6", label: "6 kg" }, { value: "kg12", label: "12,5 kg" }]} /></Field>
      <div className="row">
        <div style={{ width: 130 }}><Field label="Quantité">
          <input type="number" min={1} value={qty} onChange={(e) => setQty(Math.max(1, Number(e.target.value)))} /></Field></div>
        <div className="grow"><Field label="Chauffeur · véhicule">
          <input value={driver} onChange={(e) => setDriver(e.target.value)} placeholder="Alpha Bangoura · tricycle 21" /></Field></div>
      </div>
      {from && <div className="note" style={{ marginBottom: 12 }}>{data?.avail.length ?? 0} bouteille(s) pleine(s) suivie(s) disponible(s) dans ce dépôt.</div>}
      <ErrorBox error={err} />
    </Modal>
  );
}
