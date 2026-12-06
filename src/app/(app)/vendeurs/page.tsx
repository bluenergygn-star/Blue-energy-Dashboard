"use client";

import Link from "next/link";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { AlertTriangle, Check, CloudOff, Plus } from "lucide-react";
import { Bar, Chip, ErrorBox, Kpi, Loading, Topbar, Who } from "@/components/ui";
import { OnlineChip } from "@/components/chips";
import { AccountModal } from "@/components/AccountModal";
import { q, startOfToday, useLive } from "@/lib/hooks";
import { supabase } from "@/lib/supabase";
import { ago, gnfShort, hhmm } from "@/lib/format";
import type { SaleRow, VendorRow } from "@/lib/types";

export default function VendorsPage() {
  const router = useRouter();
  const [creating, setCreating] = useState(false);
  const { data, error, reload } = useLive(
    async () => {
      const [vendors, feed, sites] = await Promise.all([
        q(supabase.from("v_vendors").select("*").order("sales_today", { ascending: false })),
        q(supabase.from("v_vendor_sales").select("*").gte("received_at", startOfToday())
          .order("received_at", { ascending: false }).limit(8)),
        // statut du moment, déduit des heures d'ouverture réglées par chaque vendeur
        q(supabase.from("v_sites").select("id, open_now")),
      ]);
      const openNow = new Map((sites as { id: string; open_now: boolean }[]).map((s) => [s.id, s.open_now]));
      return { vendors: vendors as VendorRow[], feed: feed as SaleRow[], openNow };
    },
    ["vendor_sales", "site_stock", "profiles", "equipment", "sites"],
  );

  const vendors = data?.vendors ?? [];
  const sales = vendors.reduce((a, v) => a + Number(v.sales_today), 0);
  const revenue = vendors.reduce((a, v) => a + Number(v.revenue_today), 0);
  const pending = vendors.reduce((a, v) => a + v.pending_count, 0);
  const offline = vendors.filter((v) => v.is_online === false && v.pending_count > 0);
  const stockAlerts = vendors.reduce((a, v) => a + v.stock_alerts, 0);
  const eqAlerts = vendors.reduce((a, v) => a + Number(v.equipment_alerts), 0);

  return (
    <>
      <Topbar title="Vendeurs et points de vente" sub="Ventes scannées au comptoir, même hors ligne · stock et matériel de chaque site">
        <Link className="btn ghost" href="/vendeurs/ventes">Ventes scannées</Link>
        <button className="btn" onClick={() => setCreating(true)}><Plus size={16} /> Créer un compte vendeur</button>
      </Topbar>
      <ErrorBox error={error} />
      {!data ? <Loading /> : (
        <>
          <div className="kpis">
            <Kpi dark label="Ventes au comptoir" value={sales} sub={`${vendors.filter((v) => v.active).length} vendeurs actifs`} />
            <Kpi label="Encaissé au comptoir" value={gnfShort(revenue)} sub="GNF aujourd'hui" color="var(--blue)" />
            <Kpi label="En attente de synchro" icon={<CloudOff size={15} className="faint" />} value={pending} color="var(--orange)"
                 sub={offline.length ? offline.map((v) => `${v.site_name} · hors ligne ${hhmm(v.last_seen_at)}`).join(" · ") : "tous les téléphones sont à jour"} />
            <Kpi label="Alertes stock" icon={<AlertTriangle size={15} className="faint" />} value={stockAlerts + eqAlerts}
                 color={stockAlerts + eqAlerts ? "var(--red)" : undefined} sub={`${stockAlerts} bouteilles · ${eqAlerts} matériel`} />
          </div>
          <div className="cols-main">
            <div className="card">
              <h3>Vendeurs du réseau <span className="muted">Stock mis à jour à chaque scan</span></h3>
              <div className="table-wrap">
                <table className="t">
                  <thead><tr><th>Vendeur · site</th><th>Ventes</th><th>Pleines 6 kg</th><th>Pleines 12,5 kg</th><th>Vides</th>
                    <th>Matériel</th><th>Dernière synchro</th><th>Statut</th></tr></thead>
                  <tbody>
                    {vendors.map((v) => (
                      <tr key={v.id} className="click" onClick={() => router.push(`/vendeurs/fiche?id=${v.id}`)}>
                        <td><Who name={v.full_name} detail={v.site_name} /></td>
                        <td>{v.sales_today}<div className="small muted">{gnfShort(v.revenue_today)}</div></td>
                        <td><Bar value={v.full_6} max={v.capacity_6} alert={v.full_6 < v.threshold_6} />
                          <span className={v.full_6 < v.threshold_6 ? "red" : ""}>{v.full_6}</span></td>
                        <td><Bar value={v.full_12} max={v.capacity_12} alert={v.full_12 < v.threshold_12} />
                          <span className={v.full_12 < v.threshold_12 ? "red" : ""}>{v.full_12}</span></td>
                        <td>{v.empty_6 + v.empty_12}</td>
                        <td>{Number(v.equipment_alerts) > 0
                          ? <Chip tone="red">{v.equipment_alert_names}</Chip> : <Chip tone="green">Complet</Chip>}</td>
                        <td className={v.pending_count ? "orange" : ""}>
                          {v.last_sync ? hhmm(v.last_sync) : "—"}{v.pending_count ? ` · ${v.pending_count} en attente` : ""}
                          <div className="small muted">{ago(v.last_sync)}</div>
                        </td>
                        <td><OnlineChip online={v.is_online} closed={!(data.openNow.get(v.site_id) ?? v.is_open)} /></td>
                      </tr>
                    ))}
                    {!vendors.length && <tr><td colSpan={8} className="empty">Aucun vendeur. Créez le premier compte.</td></tr>}
                  </tbody>
                </table>
              </div>
            </div>
            <div className="card">
              <h3>Ventes scannées en direct</h3>
              {data.feed.map((s) => (
                <div key={s.id} className="feed-item">
                  <div className={`ic ${s.status === "refusee" ? "red" : s.offline ? "orange" : "green"}`}>
                    {s.status === "refusee" ? <AlertTriangle size={14} /> : s.offline ? <CloudOff size={14} /> : <Check size={14} />}
                  </div>
                  <div>
                    <div className="mono">{s.bottle_serial}</div>
                    <div className="small muted">{s.vendor_name} · {s.site_name}</div>
                    <div className={`small ${s.status === "refusee" ? "red" : s.offline ? "orange" : "green"}`}>
                      {s.status === "refusee" ? s.reject_reason
                        : s.offline ? `vendue ${hhmm(s.scanned_at)} · reçue ${hhmm(s.received_at)}` : `${hhmm(s.scanned_at)} · en ligne`}
                    </div>
                  </div>
                </div>
              ))}
              {!data.feed.length && <div className="empty">Aucune vente reçue aujourd&apos;hui.</div>}
              <div className="note" style={{ marginTop: 10 }}>
                Une vente faite hors ligne garde l&apos;heure réelle du scan. Le stock du site et la carte des dépôts se
                corrigent dès la synchronisation.
              </div>
            </div>
          </div>
        </>
      )}
      {creating && <AccountModal role="vendeur" onClose={() => setCreating(false)} onDone={() => { setCreating(false); reload(); }} />}
    </>
  );
}
