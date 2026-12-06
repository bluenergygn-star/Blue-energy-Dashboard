"use client";

import { useState } from "react";
import { Chip, ErrorBox, Kpi, Loading, Tabs, Topbar, Who } from "@/components/ui";
import { useAuth } from "@/components/auth";
import { q, startOfToday, useLive } from "@/lib/hooks";
import { supabase } from "@/lib/supabase";
import { dayTime, gnf, gnfShort, PAYMENT_KIND_LABEL, PAYMENT_LABEL, ROLE_LABEL } from "@/lib/format";
import type { Payment } from "@/lib/types";

type P = "jour" | "7j" | "30j";

export default function PaymentsPage() {
  const { can } = useAuth();
  const [period, setPeriod] = useState<P>("jour");
  const [err, setErr] = useState<string | null>(null);
  const { data, error, reload } = useLive(async () => {
    const since = period === "jour" ? startOfToday() : new Date(Date.now() - (period === "7j" ? 7 : 30) * 86400000).toISOString();
    const [pay, open] = await Promise.all([
      q(supabase.from("payments").select("*, profiles:collected_by(full_name, role)").gte("created_at", since).order("created_at", { ascending: false }).limit(1000)),
      q(supabase.from("payments").select("*, profiles:collected_by(full_name, role)").eq("method", "especes").eq("reconciled", false)),
    ]);
    return { pay: pay as Payment[], open: open as Payment[] };
  }, ["payments"], [period]);

  const pay = data?.pay ?? [];
  const sum = (f: (p: Payment) => boolean) => pay.filter(f).reduce((a, p) => a + p.amount, 0);
  const byCollector = new Map<string, { name: string; role: string; amount: number; n: number }>();
  for (const p of data?.open ?? []) {
    const k = p.collected_by ?? "—";
    const cur = byCollector.get(k) ?? { name: p.profiles?.full_name ?? "—", role: p.profiles?.role ?? "", amount: 0, n: 0 };
    cur.amount += p.amount;
    cur.n += 1;
    byCollector.set(k, cur);
  }

  async function reconcile(collector: string) {
    const c = byCollector.get(collector);
    if (!c || !confirm(`Confirmer la remise de ${gnf(c.amount, true)} par ${c.name} ?`)) return;
    const { error } = await supabase.from("payments").update({ reconciled: true, reconciled_at: new Date().toISOString() })
      .eq("collected_by", collector).eq("method", "especes").eq("reconciled", false);
    setErr(error?.message ?? null);
    reload();
  }

  return (
    <>
      <Topbar title="Paiements et caisse" sub="Orange Money, MoMo, espèces · consignes sur un compte distinct · réconciliation quotidienne" />
      <ErrorBox error={error ?? err} />
      <Tabs<P> value={period} onChange={setPeriod} tabs={[{ value: "jour", label: "Aujourd'hui" }, { value: "7j", label: "7 jours" }, { value: "30j", label: "30 jours" }]} />
      {!data ? <Loading /> : (
        <>
          <div className="kpis">
            <Kpi dark label="Encaissé" value={gnfShort(sum((p) => p.kind !== "consigne"))} sub="GNF hors consignes" />
            <Kpi label="Orange Money" value={gnfShort(sum((p) => p.method === "orange_money" && p.kind !== "consigne"))} />
            <Kpi label="MTN MoMo" value={gnfShort(sum((p) => p.method === "momo" && p.kind !== "consigne"))} />
            <Kpi label="Espèces" value={gnfShort(sum((p) => p.method === "especes" && p.kind !== "consigne"))} />
            <Kpi label="Consignes (compte distinct)" value={gnfShort(sum((p) => p.kind === "consigne"))} color="var(--blue)" />
          </div>
          <div className="cols-main" style={{ gridTemplateColumns: "minmax(0,1fr) 380px" }}>
            <div className="card">
              <h3>Mouvements</h3>
              <div className="table-wrap">
                <table className="t">
                  <thead><tr><th>Date</th><th>Encaissé par</th><th>Origine</th><th>Moyen</th><th>Nature</th><th>Montant</th><th>Réconcilié</th></tr></thead>
                  <tbody>
                    {pay.slice(0, 200).map((p) => (
                      <tr key={p.id}>
                        <td>{dayTime(p.created_at)}</td>
                        <td>{p.profiles?.full_name ?? "—"}<div className="small muted">{p.profiles ? ROLE_LABEL[p.profiles.role] : ""}</div></td>
                        <td>{p.order_id ? "Livraison" : p.sale_id ? "Comptoir" : "—"}</td>
                        <td>{PAYMENT_LABEL[p.method]}</td>
                        <td>{PAYMENT_KIND_LABEL[p.kind] ?? p.kind}</td>
                        <td>{gnf(p.amount)}</td>
                        <td>{p.method !== "especes" ? <span className="faint">—</span> : p.reconciled ? <Chip tone="green">Oui</Chip> : <Chip tone="orange">À remettre</Chip>}</td>
                      </tr>
                    ))}
                    {!pay.length && <tr><td colSpan={7} className="empty">Aucun paiement.</td></tr>}
                  </tbody>
                </table>
              </div>
            </div>
            <div className="card">
              <h3>Espèces à réconcilier</h3>
              {Array.from(byCollector.entries()).map(([id, c]) => (
                <div key={id} className="feed-item">
                  <Who name={c.name} detail={`${ROLE_LABEL[c.role] ?? ""} · ${c.n} encaissement(s)`} />
                  <div style={{ marginLeft: "auto", textAlign: "right" }}>
                    <div>{gnf(c.amount)}</div>
                    {can("comptable") && <button className="btn sm outline" style={{ marginTop: 4 }} onClick={() => reconcile(id)}>Réconcilier</button>}
                  </div>
                </div>
              ))}
              {!byCollector.size && <div className="empty">Toute la caisse est réconciliée.</div>}
            </div>
          </div>
        </>
      )}
    </>
  );
}
