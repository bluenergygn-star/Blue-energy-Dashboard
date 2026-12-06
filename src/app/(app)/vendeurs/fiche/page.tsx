"use client";

import { Suspense, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ArrowLeft, Minus, Plus, Truck } from "lucide-react";
import { Chip, ErrorBox, Loading, Topbar } from "@/components/ui";
import { OnlineChip } from "@/components/chips";
import { RestockModal } from "@/components/RestockModal";
import { q, startOfToday, useLive } from "@/lib/hooks";
import { supabase } from "@/lib/supabase";
import { ago, day, FORMAT_LABEL, gnf, gnfShort, hhmm, hoursRange, PAYMENT_LABEL, phone } from "@/lib/format";
import type { Equipment, SaleRow, SiteRow, VendorRow } from "@/lib/types";

interface LogRow { id: number; event: string; detail: string | null; at: string }
interface Closure { id: string; sales_count: number; total: number; cash: number; stock_gap: number | null; closed_at: string }

function Fiche() {
  const id = useSearchParams().get("id") ?? "";
  const [restock, setRestock] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const { data, error, reload } = useLive(
    async () => {
      const v = (await q(supabase.from("v_vendors").select("*").eq("id", id).single())) as VendorRow;
      const [sales, equipment, log, closures, restocks, site] = await Promise.all([
        q(supabase.from("v_vendor_sales").select("*").eq("vendor_id", id).order("scanned_at", { ascending: false }).limit(50)),
        q(supabase.from("equipment").select("*").eq("site_id", v.site_id).order("kind").order("name")),
        q(supabase.from("sync_log").select("*").eq("profile_id", id).order("at", { ascending: false }).limit(8)),
        q(supabase.from("day_closures").select("*").eq("vendor_id", id).order("closed_at", { ascending: false }).limit(5)),
        q(supabase.from("restocks").select("ref, format, status, created_at, driver_name").eq("to_site", v.site_id)
          .order("created_at", { ascending: false }).limit(4)),
        q(supabase.from("v_sites").select("id, open_time, close_time, is_open, open_now").eq("id", v.site_id).single()),
      ]);
      const { count } = await supabase.from("vendor_sales").select("id", { count: "exact", head: true })
        .eq("vendor_id", id).eq("status", "acceptee")
        .gte("scanned_at", new Date(new Date().getFullYear(), new Date().getMonth(), 1).toISOString());
      return {
        v, site: site as Pick<SiteRow, "open_time" | "close_time" | "is_open" | "open_now">, sales: sales as SaleRow[], equipment: equipment as Equipment[], log: log as LogRow[],
        closures: closures as Closure[], monthCount: count ?? 0,
        restocks: restocks as { ref: string; format: string; status: string; created_at: string; driver_name: string | null }[],
      };
    },
    ["vendor_sales", "site_stock", "equipment", "sync_log", "profiles", "restocks", "sites"],
    [id],
  );

  async function setQty(e: Equipment, delta: number) {
    const { error } = await supabase.from("equipment").update({ quantity: Math.max(0, e.quantity + delta) }).eq("id", e.id);
    if (error) setErr(error.message);
    reload();
  }
  async function toggleOk(e: Equipment) {
    const { error } = await supabase.from("equipment").update({ ok: !e.ok }).eq("id", e.id);
    if (error) setErr(error.message);
    reload();
  }
  async function toggleActive(v: VendorRow) {
    const { error } = await supabase.from("profiles").update({ active: !v.active }).eq("id", v.id);
    if (error) setErr(error.message);
    reload();
  }

  if (!data) return (<><Topbar title="Fiche vendeur" /><ErrorBox error={error} />{!error && <Loading />}</>);
  const { v, site, sales, equipment, log, closures, restocks } = data;
  const today = sales.filter((s) => s.scanned_at >= startOfToday());
  const accepted = today.filter((s) => s.status === "acceptee");
  const cash = accepted.filter((s) => s.payment === "especes").reduce((a, s) => a + s.amount, 0);
  const hours = Array.from({ length: 13 }, (_, i) => 8 + i);
  const byHour = hours.map((h) => {
    const hs = accepted.filter((s) => new Date(s.scanned_at).getHours() === h);
    return { h, online: hs.filter((s) => !s.offline).length, offline: hs.filter((s) => s.offline).length };
  });
  const maxH = Math.max(1, ...byHour.map((b) => b.online + b.offline));
  const enRoute = restocks.find((r) => r.status === "en_route");

  return (
    <>
      <Topbar title="Fiche vendeur" sub={`Ce que ${v.full_name.split(" ")[0]} voit dans son espace, tenu à jour par ses scans`}>
        <Link className="btn ghost" href="/vendeurs"><ArrowLeft size={16} /> Vendeurs</Link>
        <button className="btn" onClick={() => setRestock(true)}><Truck size={16} /> Envoyer un réassort</button>
      </Topbar>
      <ErrorBox error={error ?? err} />
      <div className="cols-main" style={{ gridTemplateColumns: "300px minmax(0,1fr)" }}>
        <div className="card" style={{ textAlign: "center" }}>
          <div style={{ display: "flex", justifyContent: "center", marginTop: 6 }}>
            <span className="av light" style={{ width: 64, height: 64, fontSize: 20 }}>
              {v.full_name.split(" ").map((p) => p[0]).join("").slice(0, 2)}</span>
          </div>
          <div style={{ fontSize: 18, marginTop: 10, fontWeight: 500 }}>{v.full_name}</div>
          <div className="muted small">{phone(v.phone)} · vendeur depuis {day(v.created_at)}</div>
          <div style={{ display: "flex", gap: 6, justifyContent: "center", marginTop: 8 }}>
            <Chip>{v.site_name}</Chip><OnlineChip online={v.is_online} pending={v.pending_count} />
          </div>
          <div className="small muted" style={{ marginTop: 8 }}>
            {!site.is_open ? "Fermé (fermeture exceptionnelle)" : site.open_now ? "Ouvert maintenant" : "Fermé maintenant"}
            {" · "}{hoursRange(site.open_time, site.close_time)}
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8, marginTop: 16, textAlign: "left" }}>
            {[["Ventes du jour", accepted.length], ["Ce mois", data.monthCount], ["Espèces à remettre", gnfShort(cash)],
              ["Écart de stock", closures[0]?.stock_gap ?? "—"]].map(([k, val]) => (
              <div key={String(k)} className="note"><div className="small">{k}</div><div style={{ fontSize: 18, color: "var(--text)" }}>{val}</div></div>
            ))}
          </div>
          <div className="note" style={{ textAlign: "left", marginTop: 12 }}>
            <b style={{ color: "var(--text)", fontWeight: 500 }}>Téléphone du vendeur</b><br />
            {v.device ?? "—"} · appli {v.app_version ?? "—"}<br />
            <span className={v.is_online === false ? "orange" : "green"}>
              {v.is_online === false ? `Hors ligne depuis ${hhmm(v.last_seen_at)}` : `Vu ${ago(v.last_seen_at)}`}</span><br />
            {v.pending_count} vente(s) gardée(s) en local
          </div>
          <button className="btn sm ghost" style={{ marginTop: 12, border: "1px solid #e3e7ee" }} onClick={() => toggleActive(v)}>
            {v.active ? "Désactiver le compte" : "Réactiver le compte"}
          </button>
        </div>

        <div className="grid">
          <div className="kpis" style={{ marginBottom: 0 }}>
            {(["kg6", "kg12"] as const).map((f) => {
              const full = f === "kg6" ? v.full_6 : v.full_12;
              const cap = f === "kg6" ? v.capacity_6 : v.capacity_12;
              const thr = f === "kg6" ? v.threshold_6 : v.threshold_12;
              return (
                <div key={f} className="card kpi">
                  <div className="k">Pleines {FORMAT_LABEL[f]}</div>
                  <div className="v" style={{ color: full < thr ? "var(--red)" : undefined }}>{full}</div>
                  <div className="s">sur {cap} · seuil {thr}</div>
                  <div style={{ height: 5, background: "#e8edf4", borderRadius: 3, marginTop: 8 }}>
                    <div style={{ height: 5, borderRadius: 3, width: `${Math.min(100, (full / cap) * 100)}%`, background: full < thr ? "var(--red)" : "var(--blue)" }} />
                  </div>
                </div>
              );
            })}
            <div className="card kpi"><div className="k">Vides en boutique</div><div className="v">{v.empty_6 + v.empty_12}</div>
              <div className="s">{v.empty_6} × 6 kg · {v.empty_12} × 12,5 kg</div></div>
            <div className="card kpi"><div className="k">Réassort</div>
              <div className="v" style={{ fontSize: 22, color: "var(--blue)" }}>{enRoute ? `${FORMAT_LABEL[enRoute.format]}` : "—"}</div>
              <div className="s">{enRoute ? `${enRoute.ref} · en route` : "aucun en cours"}</div></div>
          </div>

          <div className="cols-2">
            <div className="card">
              <h3>Matériel du point de vente</h3>
              <table className="t">
                <thead><tr><th>Article</th><th>Qté</th><th>Seuil</th><th>État</th></tr></thead>
                <tbody>
                  {equipment.map((e) => (
                    <tr key={e.id}>
                      <td>{e.name}<div className="small muted">{e.detail}</div></td>
                      <td>
                        {e.kind === "accessoire" ? (
                          <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
                            <button className="icon-btn" style={{ width: 24, height: 24, background: "#f1f3f6" }} onClick={() => setQty(e, -1)}><Minus size={12} /></button>
                            <span className={e.quantity < e.threshold ? "red" : ""}>{e.quantity}</span>
                            <button className="icon-btn" style={{ width: 24, height: 24, background: "#f1f3f6" }} onClick={() => setQty(e, 1)}><Plus size={12} /></button>
                          </span>
                        ) : e.quantity}
                      </td>
                      <td>{e.kind === "accessoire" ? e.threshold : "—"}</td>
                      <td>
                        {e.kind === "fixe"
                          ? <button onClick={() => toggleOk(e)}>{e.ok ? <Chip tone="green">OK</Chip> : <Chip tone="red">À contrôler</Chip>}</button>
                          : e.quantity < e.threshold ? <Chip tone="red">À réapprovisionner</Chip> : <Chip tone="green">OK</Chip>}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="card">
              <h3>Ventes par heure <span className="muted">aujourd&apos;hui</span></h3>
              <div className="hbars">
                {byHour.map((b) => (
                  <div className="col" key={b.h}>
                    <div className="b" style={{ height: `${((b.online + b.offline) / maxH) * 100}%` }}>
                      <i style={{ height: `${b.online + b.offline ? (b.offline / (b.online + b.offline)) * 100 : 0}%` }} />
                    </div>
                    <span>{b.h}h</span>
                  </div>
                ))}
              </div>
              <div className="legend"><span><i style={{ background: "var(--dark)" }} />en ligne</span>
                <span><i style={{ background: "var(--amber)" }} />hors ligne, synchronisées</span></div>
              <h3 style={{ marginTop: 16 }}>Journal de synchronisation</h3>
              {log.map((l) => (
                <div key={l.id} className="feed-item" style={{ padding: "6px 0" }}>
                  <span className="muted mono small" style={{ width: 42 }}>{hhmm(l.at)}</span>
                  <span className={l.event === "reseau_perdu" ? "orange" : l.event.includes("refus") || l.event.includes("alerte") ? "red" : "green"}>●</span>
                  <span className="small">{LOG_LABEL[l.event] ?? l.event}{l.detail ? ` · ${l.detail}` : ""}</span>
                </div>
              ))}
              {!log.length && <div className="muted small">Aucun événement.</div>}
            </div>
          </div>

          <div className="card">
            <h3>Dernières ventes</h3>
            <div className="table-wrap">
              <table className="t">
                <thead><tr><th>Bouteille</th><th>Type</th><th>Paiement</th><th>Montant</th><th>Scannée</th><th>Reçue</th><th>Statut</th></tr></thead>
                <tbody>
                  {sales.slice(0, 12).map((s) => (
                    <tr key={s.id}>
                      <td className="mono">{s.bottle_serial}</td>
                      <td>{s.sale_type === "echange" ? "Échange" : "1re + consigne"}</td>
                      <td>{PAYMENT_LABEL[s.payment]}</td>
                      <td>{gnf(s.amount)}</td>
                      <td>{hhmm(s.scanned_at)}<div className="small muted">{day(s.scanned_at)}</div></td>
                      <td>{hhmm(s.received_at)}</td>
                      <td>{s.status === "refusee" ? <Chip tone="red">{s.reject_reason ?? "Refusée"}</Chip>
                        : s.offline ? <Chip tone="blue">Hors ligne · reçue</Chip> : <Chip tone="green">En ligne</Chip>}</td>
                    </tr>
                  ))}
                  {!sales.length && <tr><td colSpan={7} className="empty">Aucune vente.</td></tr>}
                </tbody>
              </table>
            </div>
            {closures.length > 0 && (
              <div className="note" style={{ marginTop: 10 }}>
                Dernière clôture : {day(closures[0].closed_at)} {hhmm(closures[0].closed_at)} · {closures[0].sales_count} ventes ·
                {" "}{gnf(closures[0].total, true)} · espèces {gnf(closures[0].cash)} · écart de stock {closures[0].stock_gap ?? 0}
              </div>
            )}
          </div>
        </div>
      </div>
      {restock && <RestockModal toSite={v.site_id} onClose={() => setRestock(false)} onDone={() => { setRestock(false); reload(); }} />}
    </>
  );
}

const LOG_LABEL: Record<string, string> = {
  envoi: "Ventes reçues",
  reseau_perdu: "Réseau perdu",
  reseau_retrouve: "Réseau retrouvé",
  alerte_stock: "Alerte stock",
  vente_refusee: "Vente refusée",
  horaires: "Horaires modifiés",
};

export default function Page() {
  return <Suspense fallback={<Loading />}><Fiche /></Suspense>;
}
