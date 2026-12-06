"use client";

import { useState } from "react";
import { Plus } from "lucide-react";
import { Chip, ErrorBox, Kpi, Loading, Topbar, Who } from "@/components/ui";
import { OnlineChip } from "@/components/chips";
import { AccountModal } from "@/components/AccountModal";
import { useAuth } from "@/components/auth";
import { q, useLive } from "@/lib/hooks";
import { supabase } from "@/lib/supabase";
import { ago, gnf, phone } from "@/lib/format";
import type { DriverRow } from "@/lib/types";

export default function DriversPage() {
  const { can, profile } = useAuth();
  const [creating, setCreating] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const { data, error, reload } = useLive(
    async () => (await q(supabase.from("v_drivers").select("*").order("full_name"))) as DriverRow[],
    ["orders", "profiles", "payments"],
  );

  async function reconcile(d: DriverRow) {
    if (!confirm(`Confirmer la remise de ${gnf(d.cash_to_reconcile, true)} en espèces par ${d.full_name} ?`)) return;
    const { error } = await supabase.from("payments").update({ reconciled: true, reconciled_at: new Date().toISOString() })
      .eq("collected_by", d.id).eq("method", "especes").eq("reconciled", false);
    setErr(error?.message ?? null);
    reload();
  }
  async function toggle(d: DriverRow) {
    const { error } = await supabase.from("profiles").update({ active: !d.active }).eq("id", d.id);
    setErr(error?.message ?? null);
    reload();
  }

  const list = data ?? [];
  const delivered = list.reduce((a, d) => a + Number(d.delivered_today), 0);
  const weighed = list.reduce((a, d) => a + Number(d.weighed_today), 0);
  const cash = list.reduce((a, d) => a + Number(d.cash_to_reconcile), 0);

  return (
    <>
      <Topbar title="Livreurs" sub="Comptes, disponibilité, courses du jour, pesées et caisse">
        <button className="btn" onClick={() => setCreating(true)}><Plus size={16} /> Créer un compte livreur</button>
      </Topbar>
      <ErrorBox error={error ?? err} />
      {!data ? <Loading /> : (
        <>
          <div className="kpis">
            <Kpi dark label="Livreurs actifs" value={list.filter((d) => d.active).length}
                 sub={`${list.filter((d) => d.is_online).length} en ligne`} />
            <Kpi label="Livrées aujourd'hui" value={delivered} />
            <Kpi label="Livraisons pesées" value={delivered ? `${Math.round((weighed / delivered) * 100)} %` : "100 %"} color="var(--green)" />
            <Kpi label="Espèces à réconcilier" value={gnf(cash)} sub="GNF" color="var(--blue)" />
          </div>
          <div className="card">
            <div className="table-wrap">
              <table className="t">
                <thead><tr><th>Livreur</th><th>Véhicule</th><th>Courses du jour</th><th>En cours</th><th>Livrées</th>
                  <th>Délai moyen</th><th>Espèces à remettre</th><th>Téléphone</th><th></th></tr></thead>
                <tbody>
                  {list.map((d) => (
                    <tr key={d.id} style={d.active ? undefined : { opacity: .5 }}>
                      <td><Who name={d.full_name} detail={phone(d.phone)} /></td>
                      <td>{d.vehicle ?? "—"}</td>
                      <td>{d.courses_today}</td>
                      <td>{d.in_progress}</td>
                      <td>{d.delivered_today}<span className="small muted"> · {d.weighed_today} pesées</span></td>
                      <td>{d.avg_minutes != null ? `${d.avg_minutes} min` : "—"}</td>
                      <td>{Number(d.cash_to_reconcile) > 0
                        ? <span style={{ display: "inline-flex", gap: 8, alignItems: "center" }}>{gnf(d.cash_to_reconcile)}
                          {can("comptable") && <button className="btn sm outline" onClick={() => reconcile(d)}>Réconcilier</button>}</span>
                        : <Chip tone="green">À jour</Chip>}</td>
                      <td><OnlineChip online={d.is_online} /><div className="small muted">{ago(d.last_seen_at)}</div></td>
                      <td>{profile?.role === "admin" && <button className="btn sm ghost" style={{ border: "1px solid #e3e7ee" }} onClick={() => toggle(d)}>
                        {d.active ? "Désactiver" : "Réactiver"}</button>}</td>
                    </tr>
                  ))}
                  {!list.length && <tr><td colSpan={9} className="empty">Aucun livreur.</td></tr>}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
      {creating && <AccountModal role="livreur" onClose={() => setCreating(false)} onDone={() => { setCreating(false); reload(); }} />}
    </>
  );
}
