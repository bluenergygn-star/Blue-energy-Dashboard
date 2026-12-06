"use client";

import { useState } from "react";
import { Plus, Search } from "lucide-react";
import { Choices, ErrorBox, Field, Kpi, Loading, Modal, Tabs, Topbar } from "@/components/ui";
import { BottleStatusChip } from "@/components/chips";
import { q, useLive } from "@/lib/hooks";
import { supabase } from "@/lib/supabase";
import { BOTTLE_STATUS_LABEL, day, dayTime, FORMAT_LABEL } from "@/lib/format";
import type { Bottle } from "@/lib/types";

type F = "tous" | "depot" | "client" | "transit" | "bloquee" | "requalif" | "nonrevenues";

export default function FleetPage() {
  const [f, setF] = useState<F>("tous");
  const [search, setSearch] = useState("");
  const [open, setOpen] = useState<Bottle | null>(null);
  const [adding, setAdding] = useState(false);

  const { data, error, reload } = useLive(async () => {
    let query = supabase.from("bottles").select("*").order("updated_at", { ascending: false }).limit(500);
    const soon = new Date(Date.now() + 180 * 86400000).toISOString().slice(0, 10);
    if (["depot", "client", "transit", "bloquee"].includes(f)) query = query.eq("status", f);
    if (f === "requalif") query = query.lte("next_requalification", soon);
    if (f === "nonrevenues") query = query.eq("status", "client").lt("updated_at", new Date(Date.now() - 90 * 86400000).toISOString());
    if (search.trim()) query = query.ilike("serial", `%${search.trim()}%`);
    const [bottles, sites, counts] = await Promise.all([
      q(query),
      q(supabase.from("sites").select("id, name")),
      q(supabase.from("bottles").select("status")),
    ]);
    const c: Record<string, number> = {};
    for (const b of counts as { status: string }[]) c[b.status] = (c[b.status] ?? 0) + 1;
    return {
      bottles: bottles as Bottle[],
      sites: Object.fromEntries((sites as { id: string; name: string }[]).map((s) => [s.id, s.name])) as Record<string, string>,
      counts: c, total: (counts as unknown[]).length,
    };
  }, ["bottles"], [f, search]);

  return (
    <>
      <Topbar title="Parc de bouteilles" sub="Chaque bouteille suivie individuellement : série, requalification, statut, poids, mouvements">
        <div className="search"><Search size={16} className="faint" />
          <input placeholder="BLU-12K-004587" value={search} onChange={(e) => setSearch(e.target.value)} /></div>
        <button className="btn" onClick={() => setAdding(true)}><Plus size={16} /> Enregistrer des bouteilles</button>
      </Topbar>
      <ErrorBox error={error} />
      {data && (
        <div className="kpis">
          <Kpi dark label="Bouteilles suivies" value={data.total} />
          <Kpi label="En dépôt" value={data.counts.depot ?? 0} color="var(--green)" />
          <Kpi label="Chez les clients" value={data.counts.client ?? 0} color="var(--blue)" />
          <Kpi label="En transit" value={data.counts.transit ?? 0} />
          <Kpi label="Bloquées" value={data.counts.bloquee ?? 0} color={(data.counts.bloquee ?? 0) ? "var(--red)" : undefined} />
        </div>
      )}
      <Tabs<F> value={f} onChange={setF} tabs={[
        { value: "tous", label: "Toutes" }, { value: "depot", label: "En dépôt" }, { value: "client", label: "Chez client" },
        { value: "transit", label: "En transit" }, { value: "bloquee", label: "Bloquées" },
        { value: "requalif", label: "Requalification < 6 mois" }, { value: "nonrevenues", label: "Non revenues > 90 j" },
      ]} />
      <div className="card">
        {!data ? <Loading /> : (
          <div className="table-wrap">
            <table className="t">
              <thead><tr><th>Série</th><th>Format</th><th>Statut</th><th>Lieu</th><th>Dernier poids</th><th>Requalifiée</th><th>Prochaine</th><th>Mise à jour</th></tr></thead>
              <tbody>
                {data.bottles.map((b) => (
                  <tr key={b.serial} className="click" onClick={() => setOpen(b)}>
                    <td className="mono">{b.serial}</td>
                    <td>{FORMAT_LABEL[b.format]}{!b.is_full && <span className="muted small"> · vide</span>}</td>
                    <td><BottleStatusChip status={b.status} /></td>
                    <td>{b.site_id ? data.sites[b.site_id] : b.customer_id ? "Client" : "—"}</td>
                    <td>{b.last_weight != null ? `${String(b.last_weight).replace(".", ",")} kg` : "—"}</td>
                    <td>{day(b.requalified_on)}</td>
                    <td>{day(b.next_requalification)}</td>
                    <td>{dayTime(b.updated_at)}</td>
                  </tr>
                ))}
                {!data.bottles.length && <tr><td colSpan={8} className="empty">Aucune bouteille.</td></tr>}
              </tbody>
            </table>
          </div>
        )}
      </div>
      {open && <BottleModal b={open} sites={data?.sites ?? {}} onClose={() => { setOpen(null); reload(); }} />}
      {adding && <AddBottles onClose={() => { setAdding(false); reload(); }} />}
    </>
  );
}

function BottleModal({ b, sites, onClose }: { b: Bottle; sites: Record<string, string>; onClose: () => void }) {
  const [reason, setReason] = useState(b.blocked_reason ?? "");
  const { data } = useLive(async () => q(supabase.from("bottle_movements").select("*").eq("serial", b.serial).order("at", { ascending: false }).limit(30)), [], [b.serial]);
  const moves = (data ?? []) as { id: number; kind: string; from_site: string | null; to_site: string | null; ref: string | null; weight: number | null; at: string }[];

  async function toggleBlock() {
    const blocked = b.status === "bloquee";
    await supabase.from("bottles").update(blocked
      ? { status: b.site_id ? "depot" : "client", blocked_reason: null }
      : { status: "bloquee", blocked_reason: reason || "bloquée depuis le dashboard" }).eq("serial", b.serial);
    if (!blocked) await supabase.from("bottle_movements").insert({ serial: b.serial, kind: "blocage", ref: reason || null });
    onClose();
  }

  return (
    <Modal title={b.serial} sub={`${FORMAT_LABEL[b.format]} · ${BOTTLE_STATUS_LABEL[b.status]}`} onClose={onClose}
           footer={<><button className="btn ghost" onClick={onClose}>Fermer</button>
             <button className={`btn${b.status === "bloquee" ? "" : " danger"}`} onClick={toggleBlock}>
               {b.status === "bloquee" ? "Débloquer" : "Bloquer la bouteille"}</button></>}>
      <div className="note" style={{ marginBottom: 12 }}>
        Fabriquée : {day(b.manufactured_on)} · requalifiée : {day(b.requalified_on)} · prochaine : {day(b.next_requalification)}<br />
        Dernier poids : {b.last_weight ?? "—"} kg ({dayTime(b.last_weighed_at)})
      </div>
      {b.status !== "bloquee" && <Field label="Motif de blocage (rappel de lot, poids contesté…)">
        <input value={reason} onChange={(e) => setReason(e.target.value)} /></Field>}
      <h3 style={{ fontSize: 14, fontWeight: 500, marginBottom: 6 }}>Historique des mouvements</h3>
      {moves.map((m) => (
        <div key={m.id} className="feed-item" style={{ padding: "7px 0" }}>
          <span className="muted small" style={{ width: 90 }}>{dayTime(m.at)}</span>
          <span className="small">{m.kind}{m.from_site ? ` · de ${sites[m.from_site]}` : ""}{m.to_site ? ` · vers ${sites[m.to_site]}` : ""}
            {m.weight ? ` · ${m.weight} kg` : ""}{m.ref ? ` · ${m.ref}` : ""}</span>
        </div>
      ))}
      {!moves.length && <div className="muted small">Aucun mouvement enregistré.</div>}
    </Modal>
  );
}

function AddBottles({ onClose }: { onClose: () => void }) {
  const [format, setFormat] = useState<"kg6" | "kg12">("kg12");
  const [from, setFrom] = useState(1);
  const [count, setCount] = useState(10);
  const [site, setSite] = useState("");
  const [requal, setRequal] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const { data: sites } = useLive(async () => q(supabase.from("sites").select("id, name").order("name")), [], []);
  const prefix = format === "kg6" ? "BLU-06K-" : "BLU-12K-";

  async function save() {
    setErr(null);
    if (!site) return setErr("Choisissez le site");
    const rows = Array.from({ length: count }, (_, i) => ({
      serial: prefix + String(from + i).padStart(6, "0"), format, status: "depot", is_full: true, site_id: site,
      requalified_on: requal || null,
      next_requalification: requal ? new Date(new Date(requal).setFullYear(new Date(requal).getFullYear() + 10)).toISOString().slice(0, 10) : null,
    }));
    const { error } = await supabase.from("bottles").upsert(rows, { onConflict: "serial", ignoreDuplicates: true });
    if (error) return setErr(error.message);
    const st = (await q(supabase.from("site_stock").select("*").eq("site_id", site).single())) as Record<string, number>;
    const col = format === "kg6" ? "full_6" : "full_12";
    await supabase.from("site_stock").update({ [col]: st[col] + count }).eq("site_id", site);
    onClose();
  }

  return (
    <Modal title="Enregistrer des bouteilles" sub="Création d'une série de numéros (un QR par collerette)" onClose={onClose}
           footer={<><button className="btn ghost" onClick={onClose}>Annuler</button><button className="btn" onClick={save}>Enregistrer</button></>}>
      <Field label="Format"><Choices value={format} onChange={setFormat} options={[{ value: "kg6", label: "6 kg" }, { value: "kg12", label: "12,5 kg" }]} /></Field>
      <div className="row">
        <div className="grow"><Field label="Premier numéro"><input type="number" min={1} value={from} onChange={(e) => setFrom(Number(e.target.value))} /></Field></div>
        <div className="grow"><Field label="Nombre"><input type="number" min={1} max={500} value={count} onChange={(e) => setCount(Number(e.target.value))} /></Field></div>
      </div>
      <div className="note" style={{ marginBottom: 12 }}>
        De {prefix}{String(from).padStart(6, "0")} à {prefix}{String(from + count - 1).padStart(6, "0")}</div>
      <Field label="Site"><select value={site} onChange={(e) => setSite(e.target.value)}>
        <option value="">— Choisir —</option>
        {((sites ?? []) as { id: string; name: string }[]).map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
      </select></Field>
      <Field label="Date de requalification"><input type="date" value={requal} onChange={(e) => setRequal(e.target.value)} /></Field>
      <ErrorBox error={err} />
    </Modal>
  );
}
