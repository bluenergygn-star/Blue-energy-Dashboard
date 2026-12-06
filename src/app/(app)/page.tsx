"use client";

import Link from "next/link";
import { AlertTriangle, Check, CloudOff, Clock, Scale, Wallet } from "lucide-react";
import { Chip, ErrorBox, Kpi, Loading, Topbar, Who } from "@/components/ui";
import { OrderStatusChip } from "@/components/chips";
import { q, startOfToday, useLive } from "@/lib/hooks";
import { supabase } from "@/lib/supabase";
import { CHANNEL_LABEL, gnfShort, hhmm, orderTypeLabel, orderWhat, phone as fmtPhone, ROLE_LABEL } from "@/lib/format";
import type { Kpis, OrderRow, PhoneConflict, SaleRow, VendorRow } from "@/lib/types";

export default function Overview() {
  const { data, error } = useLive(
    async () => {
      const [kpis, queue, sales, vendors, conflicts] = await Promise.all([
        q(supabase.from("v_kpis").select("*").single()),
        q(supabase.from("v_orders").select("*").in("status", ["recue", "echec", "affectee", "preparee", "en_route"])
          .order("created_at").limit(8)),
        q(supabase.from("v_vendor_sales").select("*").gte("received_at", startOfToday())
          .order("received_at", { ascending: false }).limit(6)),
        q(supabase.from("v_vendors").select("*").order("full_name")),
        // un numéro = une seule catégorie : cette vue doit toujours être vide
        q<PhoneConflict[]>(supabase.from("v_phone_conflicts").select("*")).catch(() => [] as PhoneConflict[]),
      ]);
      return { kpis: kpis as Kpis, queue: queue as OrderRow[], sales: sales as SaleRow[], vendors: vendors as VendorRow[], conflicts };
    },
    ["orders", "vendor_sales", "complaints", "payments", "profiles", "site_stock", "customers"],
  );

  const today = new Date().toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" });
  if (!data) return (<><Topbar title="Aperçu du jour" sub={today} /><ErrorBox error={error} />{!error && <Loading />}</>);
  const { kpis: k, queue, sales, vendors, conflicts } = data;
  const alerts = vendors.filter((v) => v.is_online === false || v.stock_alerts > 0 || v.equipment_alerts > 0);

  return (
    <>
      <Topbar title="Aperçu du jour" sub={today}>
        <Link className="btn" href="/commandes?nouvelle=1">Saisir une commande</Link>
      </Topbar>
      <ErrorBox error={error} />
      {conflicts.length > 0 && (
        <div className="note" style={{ marginBottom: 14, color: "var(--red)" }}>
          <b style={{ fontWeight: 500 }}>Numéro utilisé dans deux catégories</b> — un numéro ne peut être que client, livreur ou vendeur.
          {conflicts.map((c) => (
            <div key={c.customer_id}>{fmtPhone(c.phone)} : compte {ROLE_LABEL[c.profile_role] ?? c.profile_role} ({c.full_name})
              et fiche client « {c.customer_name ?? "sans nom"} ». Corrigez le compte ou la fiche.</div>
          ))}
        </div>
      )}
      <div className="kpis">
        <Kpi dark label="Commandes du jour" value={k.orders_today}
             sub={`${k.delivered_today} livrées · ${k.orders_in_progress} en cours · ${k.orders_waiting} à affecter`} />
        <Kpi label="Délai moyen" icon={<Clock size={15} className="faint" />}
             value={k.avg_delivery_minutes == null ? "—" : `${k.avg_delivery_minutes} min`} sub="objectif : 90 min"
             color={k.avg_delivery_minutes != null && k.avg_delivery_minutes > 90 ? "var(--red)" : undefined} />
        <Kpi label="Livraisons pesées" icon={<Scale size={15} className="faint" />} value={`${k.weighed_pct} %`}
             sub="pesée obligatoire" color="var(--green)" />
        <Kpi label="Urgences fuite" icon={<AlertTriangle size={15} className="faint" />} value={k.emergencies_open}
             sub={`${k.complaints_open} réclamation(s) ouvertes`} color={k.emergencies_open ? "var(--red)" : undefined} />
        <Kpi label="Caisse à réconcilier" icon={<Wallet size={15} className="faint" />} value={gnfShort(k.cash_to_reconcile)}
             sub="espèces livreurs et vendeurs" color="var(--blue)" />
        <Kpi label="Ventes au comptoir" value={k.counter_sales_today}
             sub={`${gnfShort(k.counter_revenue_today)} GNF · ${k.pending_sync} en attente de synchro`} />
      </div>

      <div className="cols-main">
        <div className="card">
          <h3>File d'attente <Link href="/commandes" className="blue small">Tout voir</Link></h3>
          <div className="table-wrap">
            <table className="t">
              <thead><tr><th>Commande</th><th>Client</th><th>Canal · type</th><th>Article</th><th>Créneau</th><th>Livreur</th><th>Statut</th></tr></thead>
              <tbody>
                {queue.map((o) => (
                  <tr key={o.id}>
                    <td className="mono">{o.ref}<div className="small muted">{hhmm(o.created_at)}</div></td>
                    <td><Who name={o.customer_name} detail={o.area} light /></td>
                    <td>{CHANNEL_LABEL[o.channel]}<div className="small muted">{orderTypeLabel(o.kind, o.mode)}</div></td>
                    <td>{orderWhat(o)}</td>
                    <td>{o.slot ?? "—"}</td>
                    <td>{o.mode === "achat" ? <span className="muted">Retrait au point de vente</span> : o.driver_name ?? <span className="orange">À affecter</span>}</td>
                    <td><OrderStatusChip status={o.status} mode={o.mode} /></td>
                  </tr>
                ))}
                {!queue.length && <tr><td colSpan={7} className="empty">Aucune commande en attente.</td></tr>}
              </tbody>
            </table>
          </div>
        </div>

        <div className="grid">
          <div className="card">
            <h3>Ventes scannées en direct <Link href="/vendeurs/ventes" className="blue small">Tout voir</Link></h3>
            {sales.map((s) => (
              <div className="feed-item" key={s.id}>
                <div className={`ic ${s.status === "refusee" ? "red" : s.offline ? "orange" : "green"}`}>
                  {s.status === "refusee" ? <AlertTriangle size={14} /> : s.offline ? <CloudOff size={14} /> : <Check size={14} />}
                </div>
                <div style={{ flex: 1 }}>
                  <div className="mono">{s.bottle_serial}</div>
                  <div className="small muted">{s.vendor_name} · {s.site_name}</div>
                  <div className={`small ${s.status === "refusee" ? "red" : s.offline ? "orange" : "green"}`}>
                    {s.status === "refusee" ? s.reject_reason
                      : s.offline ? `vendue ${hhmm(s.scanned_at)} · reçue ${hhmm(s.received_at)}` : `${hhmm(s.scanned_at)} · en ligne`}
                  </div>
                </div>
              </div>
            ))}
            {!sales.length && <div className="empty">Aucune vente reçue aujourd&apos;hui.</div>}
          </div>
          <div className="card">
            <h3>Points de vente à surveiller</h3>
            {alerts.map((v) => (
              <Link key={v.id} href={`/vendeurs/fiche?id=${v.id}`} className="feed-item">
                <Who name={v.full_name} detail={v.site_name} />
                <div style={{ marginLeft: "auto", textAlign: "right", flexShrink: 1, minWidth: 0 }}>
                  {v.is_online === false && <div><Chip tone="orange">Hors ligne{v.pending_count ? ` · ${v.pending_count} en attente` : ""}</Chip></div>}
                  {v.stock_alerts > 0 && <div style={{ marginTop: 3 }}><Chip tone="red">Stock bas</Chip></div>}
                  {v.equipment_alerts > 0 && <div style={{ marginTop: 3 }}><Chip tone="red">{v.equipment_alert_names}</Chip></div>}
                </div>
              </Link>
            ))}
            {!alerts.length && <div className="empty">Tout est en ordre.</div>}
          </div>
        </div>
      </div>
    </>
  );
}
