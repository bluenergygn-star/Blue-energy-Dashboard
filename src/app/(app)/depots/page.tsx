"use client";

import { useState } from "react";
import { Plus, Truck } from "lucide-react";
import { Bar, Chip, Choices, ErrorBox, Field, Loading, Modal, Topbar } from "@/components/ui";
import { RestockModal } from "@/components/RestockModal";
import { q, useLive } from "@/lib/hooks";
import { supabase } from "@/lib/supabase";
import { dayTime, FORMAT_LABEL, gnf, hoursRange } from "@/lib/format";
import type { SiteRow } from "@/lib/types";

interface Restock { id: string; ref: string; format: string; status: string; driver_name: string | null; created_at: string;
  from: { name: string } | null; to: { name: string } | null }
interface Request { id: string; format: string; quantity: number; status: string; created_at: string; sites: { name: string } | null }

export default function DepotsPage() {
  const [editing, setEditing] = useState<SiteRow | "new" | null>(null);
  const [restock, setRestock] = useState<string | undefined | false>(false);
  const { data, error, reload } = useLive(async () => {
    const [sites, restocks, requests, prices] = await Promise.all([
      q(supabase.from("v_sites").select("*").order("name")),
      q(supabase.from("restocks").select("id, ref, format, status, driver_name, created_at, from:sites!restocks_from_site_fkey(name), to:sites!restocks_to_site_fkey(name)")
        .order("created_at", { ascending: false }).limit(10)),
      q(supabase.from("restock_requests").select("id, format, quantity, status, created_at, sites(name)").eq("status", "demandee").order("created_at")),
      q(supabase.from("prices").select("*")),
    ]);
    return { sites: sites as SiteRow[], restocks: restocks as Restock[], requests: requests as Request[],
      prices: prices as { format: string; refill_price: number; deposit: number }[] };
  }, ["site_stock", "restocks", "restock_requests", "sites"]);

  async function setRequest(id: string, status: string) {
    await supabase.from("restock_requests").update({ status }).eq("id", id);
    reload();
  }

  return (
    <>
      <Topbar title="Dépôts et stock" sub="Stock en direct de chaque site, affiché aussi sur la carte des dépôts de l'application">
        <button className="btn ghost" onClick={() => setRestock(undefined)}><Truck size={16} /> Envoyer un réassort</button>
        <button className="btn" onClick={() => setEditing("new")}><Plus size={16} /> Ajouter un site</button>
      </Topbar>
      <ErrorBox error={error} />
      {!data ? <Loading /> : (
        <div className="cols-main">
          <div className="card">
            <div className="table-wrap">
              <table className="t">
                <thead><tr><th>Site</th><th>Vendeur</th><th>Pleines 6 kg</th><th>Pleines 12,5 kg</th><th>Vides</th><th>Horaires</th><th>État</th><th></th></tr></thead>
                <tbody>
                  {data.sites.map((s) => (
                    <tr key={s.id}>
                      <td><b style={{ fontWeight: 500 }}>{s.name}</b><div className="small muted">{s.kind === "relais" ? "Point relais" : "Dépôt"} · {s.address}</div></td>
                      <td>{s.vendor_name ?? <span className="faint">—</span>}</td>
                      <td><Bar value={s.full_6} max={s.capacity_6} alert={s.full_6 < s.threshold_6} />
                        <span className={s.full_6 < s.threshold_6 ? "red" : ""}>{s.full_6}</span> <span className="faint small">/ {s.capacity_6}</span></td>
                      <td><Bar value={s.full_12} max={s.capacity_12} alert={s.full_12 < s.threshold_12} />
                        <span className={s.full_12 < s.threshold_12 ? "red" : ""}>{s.full_12}</span> <span className="faint small">/ {s.capacity_12}</span></td>
                      <td>{s.empty_6 + s.empty_12}</td>
                      <td>{hoursRange(s.open_time, s.close_time)}<div className="small muted">réglées par le vendeur</div></td>
                      <td>{!s.is_open ? <><Chip tone="orange">Fermé</Chip><div className="small muted">fermeture exceptionnelle</div></>
                        : (s.open_now ?? true) ? <Chip tone="green">Ouvert</Chip>
                        : <><Chip tone="grey">Fermé</Chip><div className="small muted">hors des heures</div></>}</td>
                      <td style={{ display: "flex", gap: 6 }}>
                        <button className="btn sm outline" onClick={() => setRestock(s.id)}>Réassort</button>
                        <button className="btn sm ghost" style={{ border: "1px solid #e3e7ee" }} onClick={() => setEditing(s)}>Modifier</button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
          <div className="grid">
            <div className="card">
              <h3>Demandes de réassort</h3>
              {data.requests.map((r) => (
                <div key={r.id} className="feed-item">
                  <div style={{ flex: 1 }}><div>{r.sites?.name}</div>
                    <div className="small muted">{r.quantity} × {FORMAT_LABEL[r.format]} · {dayTime(r.created_at)}</div></div>
                  <button className="btn sm" onClick={() => setRequest(r.id, "planifiee")}>Planifier</button>
                </div>
              ))}
              {!data.requests.length && <div className="muted small">Aucune demande en attente.</div>}
            </div>
            <div className="card">
              <h3>Réassorts récents</h3>
              {data.restocks.map((r) => (
                <div key={r.id} className="feed-item">
                  <div style={{ flex: 1 }}><div className="mono">{r.ref}</div>
                    <div className="small muted">{r.from?.name} → {r.to?.name} · {FORMAT_LABEL[r.format]}</div></div>
                  <Chip tone={r.status === "recu" ? "green" : r.status === "incomplet" ? "red" : "blue"}>
                    {r.status === "recu" ? "Reçu" : r.status === "incomplet" ? "Incomplet" : "En route"}</Chip>
                </div>
              ))}
            </div>
            <PricesCard prices={data.prices} onSaved={reload} />
          </div>
        </div>
      )}
      {editing && <SiteModal site={editing === "new" ? null : editing} onClose={() => { setEditing(null); reload(); }} />}
      {restock !== false && <RestockModal toSite={restock} onClose={() => setRestock(false)} onDone={() => { setRestock(false); reload(); }} />}
    </>
  );
}

function PricesCard({ prices, onSaved }: { prices: { format: string; refill_price: number; deposit: number }[]; onSaved: () => void }) {
  const [edit, setEdit] = useState(false);
  const [vals, setVals] = useState(prices);
  async function save() {
    for (const p of vals) await supabase.from("prices").update({ refill_price: p.refill_price, deposit: p.deposit, updated_at: new Date().toISOString() }).eq("format", p.format);
    setEdit(false);
    onSaved();
  }
  return (
    <div className="card">
      <h3>Prix homologués {!edit ? <button className="blue small" onClick={() => { setVals(prices); setEdit(true); }}>Modifier</button>
        : <button className="blue small" onClick={save}>Enregistrer</button>}</h3>
      {(edit ? vals : prices).map((p, i) => (
        <div key={p.format} className="feed-item">
          <span style={{ width: 60 }}>{FORMAT_LABEL[p.format]}</span>
          {edit ? (<>
            <input className="input" style={{ width: 110 }} type="number" value={p.refill_price}
                   onChange={(e) => setVals(vals.map((x, j) => j === i ? { ...x, refill_price: Number(e.target.value) } : x))} />
            <input className="input" style={{ width: 110 }} type="number" value={p.deposit}
                   onChange={(e) => setVals(vals.map((x, j) => j === i ? { ...x, deposit: Number(e.target.value) } : x))} />
          </>) : (<span className="small">{gnf(p.refill_price, true)} · consigne {gnf(p.deposit)}</span>)}
        </div>
      ))}
    </div>
  );
}

function SiteModal({ site, onClose }: { site: SiteRow | null; onClose: () => void }) {
  const [v, setV] = useState({
    code: site?.code ?? "", name: site?.name ?? "", kind: site?.kind ?? "depot", address: site?.address ?? "",
    open_time: (site?.open_time ?? "07:00").slice(0, 5), close_time: (site?.close_time ?? "20:00").slice(0, 5),
    is_open: site?.is_open ?? true,
    capacity_6: site?.capacity_6 ?? 25, capacity_12: site?.capacity_12 ?? 30, threshold_6: site?.threshold_6 ?? 5, threshold_12: site?.threshold_12 ?? 6,
    lat: site?.lat ?? null as number | null, lng: site?.lng ?? null as number | null,
  });
  const [err, setErr] = useState<string | null>(null);
  const set = <K extends keyof typeof v>(k: K, val: (typeof v)[K]) => setV({ ...v, [k]: val });

  async function save() {
    setErr(null);
    if (!v.name || !v.code) return setErr("Nom et code obligatoires");
    if (!v.open_time || !v.close_time) return setErr("Heures d'ouverture et de fermeture obligatoires");
    if (v.open_time === v.close_time) return setErr("L'ouverture et la fermeture ne peuvent pas être à la même heure");
    // Les heures sont celles du vendeur : on ne les renvoie que si le formulaire les a vraiment changées.
    const { open_time, close_time, ...rest } = v;
    const payload = {
      ...rest,
      ...(!site || open_time !== site.open_time.slice(0, 5) ? { open_time } : {}),
      ...(!site || close_time !== site.close_time.slice(0, 5) ? { close_time } : {}),
    };
    const { error } = site ? await supabase.from("sites").update(payload).eq("id", site.id) : await supabase.from("sites").insert(payload);
    if (error) return setErr(error.message);
    onClose();
  }

  return (
    <Modal title={site ? site.name : "Nouveau site"} onClose={onClose}
           footer={<><button className="btn ghost" onClick={onClose}>Annuler</button><button className="btn" onClick={save}>Enregistrer</button></>}>
      <div className="row">
        <div className="grow"><Field label="Nom"><input value={v.name} onChange={(e) => set("name", e.target.value)} /></Field></div>
        <div style={{ width: 140 }}><Field label="Code"><input value={v.code} onChange={(e) => set("code", e.target.value.toLowerCase())} /></Field></div>
      </div>
      <Field label="Type"><Choices value={v.kind} onChange={(k) => set("kind", k)} options={[{ value: "depot", label: "Dépôt" }, { value: "relais", label: "Point relais" }]} /></Field>
      <Field label="Adresse et repère"><input value={v.address} onChange={(e) => set("address", e.target.value)} /></Field>
      <div className="row">
        <div className="grow"><Field label="Latitude"><input type="number" step="any" value={v.lat ?? ""} onChange={(e) => set("lat", e.target.value ? Number(e.target.value) : null)} /></Field></div>
        <div className="grow"><Field label="Longitude"><input type="number" step="any" value={v.lng ?? ""} onChange={(e) => set("lng", e.target.value ? Number(e.target.value) : null)} /></Field></div>
      </div>
      <div className="row">
        <div className="grow"><Field label="Ouvre à"><input type="time" value={v.open_time} onChange={(e) => set("open_time", e.target.value)} /></Field></div>
        <div className="grow"><Field label="Ferme à"><input type="time" value={v.close_time} onChange={(e) => set("close_time", e.target.value)} /></Field></div>
      </div>
      <div className="note" style={{ marginBottom: 12 }}>
        Le vendeur règle lui-même ces heures dans son application. Le statut Ouvert / Fermé se déduit des heures
        (heure de Conakry) ; une fermeture après minuit est permise (18:00 → 02:00).
      </div>
      <div className="row">
        {(["capacity_6", "capacity_12", "threshold_6", "threshold_12"] as const).map((k) => (
          <div className="grow" key={k}><Field label={{ capacity_6: "Capacité 6 kg", capacity_12: "Capacité 12,5", threshold_6: "Seuil 6 kg", threshold_12: "Seuil 12,5" }[k]}>
            <input type="number" value={v[k]} onChange={(e) => set(k, Number(e.target.value))} /></Field></div>
        ))}
      </div>
      <label style={{ display: "flex", gap: 8, alignItems: "center", marginBottom: 12 }}>
        <input type="checkbox" checked={v.is_open} onChange={(e) => set("is_open", e.target.checked)} />
        <span>Ouvert{" "}<span className="muted small">(décoché : fermeture exceptionnelle, le point reste fermé malgré ses heures)</span></span>
      </label>
      <ErrorBox error={err} />
    </Modal>
  );
}
