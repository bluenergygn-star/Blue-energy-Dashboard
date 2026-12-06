"use client";

import { useState } from "react";
import { Search } from "lucide-react";
import { Chip, ErrorBox, Loading, Modal, Topbar, Who } from "@/components/ui";
import { BottleStatusChip, OrderStatusChip } from "@/components/chips";
import { q, useLive } from "@/lib/hooks";
import { supabase } from "@/lib/supabase";
import { CHANNEL_LABEL, day, FORMAT_LABEL, gnf, phone } from "@/lib/format";
import type { Bottle, CustomerRow, OrderRow } from "@/lib/types";

export default function CustomersPage() {
  const [search, setSearch] = useState("");
  const [open, setOpen] = useState<CustomerRow | null>(null);
  const { data, error } = useLive(
    async () => (await q(supabase.from("v_customers").select("*").order("last_order_at", { ascending: false, nullsFirst: false }).limit(500))) as CustomerRow[],
    ["orders"],
  );
  const s = search.trim().toLowerCase();
  const list = (data ?? []).filter((c) => !s || (c.full_name ?? "").toLowerCase().includes(s)
    || c.phone.includes(s.replace(/\D/g, "") || "§") || (c.area ?? "").toLowerCase().includes(s));

  return (
    <>
      <Topbar title="Clients" sub="Fiche unique par numéro · historique tous canaux · recharge prédite">
        <div className="search"><Search size={16} className="faint" />
          <input placeholder="Nom, numéro, quartier" value={search} onChange={(e) => setSearch(e.target.value)} /></div>
      </Topbar>
      <ErrorBox error={error} />
      <div className="card">
        {!data ? <Loading /> : (
          <div className="table-wrap">
            <table className="t">
              <thead><tr><th>Client</th><th>Quartier</th><th>Canaux</th><th>Commandes</th><th>Dernière livraison</th>
                <th>Recharge prédite</th><th>Portefeuille</th></tr></thead>
              <tbody>
                {list.map((c) => {
                  const late = c.predicted_refill && new Date(c.predicted_refill) < new Date();
                  return (
                    <tr key={c.id} className="click" onClick={() => setOpen(c)}>
                      <td><Who name={c.full_name ?? "Client"} detail={phone(c.phone)} light />
                        {c.is_b2b && <Chip tone="dark">B2B</Chip>}</td>
                      <td>{c.area ?? "—"}</td>
                      <td>{(c.channels ?? "").split(", ").filter(Boolean).map((x) => CHANNEL_LABEL[x] ?? x).join(", ") || "—"}</td>
                      <td>{c.orders_count}</td>
                      <td>{day(c.last_delivery)}</td>
                      <td className={late ? "orange" : ""}>{day(c.predicted_refill)}{late && " · à relancer"}</td>
                      <td>{gnf(c.wallet_balance)}</td>
                    </tr>
                  );
                })}
                {!list.length && <tr><td colSpan={7} className="empty">Aucun client.</td></tr>}
              </tbody>
            </table>
          </div>
        )}
      </div>
      {open && <CustomerModal c={open} onClose={() => setOpen(null)} />}
    </>
  );
}

function CustomerModal({ c, onClose }: { c: CustomerRow; onClose: () => void }) {
  const [notes, setNotes] = useState(c.notes ?? "");
  const { data } = useLive(async () => {
    const [orders, addresses, bottles] = await Promise.all([
      q(supabase.from("v_orders").select("*").eq("customer_id", c.id).order("created_at", { ascending: false }).limit(20)),
      q(supabase.from("addresses").select("*").eq("customer_id", c.id)),
      q(supabase.from("bottles").select("*").eq("customer_id", c.id)),
    ]);
    return { orders: orders as OrderRow[], addresses: addresses as { id: string; label: string; area: string; landmark: string; lat: number | null }[], bottles: bottles as Bottle[] };
  }, [], [c.id]);

  async function saveNotes() {
    await supabase.from("customers").update({ notes }).eq("id", c.id);
    onClose();
  }

  return (
    <Modal wide title={c.full_name ?? "Client"} sub={`${phone(c.phone)} · client depuis ${day(c.created_at)}`} onClose={onClose}
           footer={<><button className="btn ghost" onClick={onClose}>Fermer</button><button className="btn" onClick={saveNotes}>Enregistrer la consigne</button></>}>
      <div className="field"><label>Consigne pour le livreur (affichée avant le départ)</label>
        <textarea value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Ex. : appelez en arrivant" /></div>
      <div className="cols-2">
        <div>
          <h3 style={{ fontSize: 14, fontWeight: 500, marginBottom: 6 }}>Adresses</h3>
          {(data?.addresses ?? []).map((a) => (
            <div key={a.id} className="note" style={{ marginBottom: 6 }}>{a.label} · {a.area}<br />{a.landmark}
              {a.lat != null && <><br /><span className="green">Point GPS enregistré</span></>}</div>
          ))}
        </div>
        <div>
          <h3 style={{ fontSize: 14, fontWeight: 500, marginBottom: 6 }}>Bouteilles détenues</h3>
          {(data?.bottles ?? []).map((b) => (
            <div key={b.serial} className="feed-item"><span className="mono">{b.serial}</span>
              <span className="muted small">{b.last_weight ? `${b.last_weight} kg` : ""}</span>
              <span style={{ marginLeft: "auto" }}><BottleStatusChip status={b.status} /></span></div>
          ))}
          {!data?.bottles.length && <div className="muted small">Aucune.</div>}
        </div>
      </div>
      <h3 style={{ fontSize: 14, fontWeight: 500, margin: "12px 0 6px" }}>Historique des commandes</h3>
      <table className="t">
        <tbody>
          {(data?.orders ?? []).map((o) => (
            <tr key={o.id}><td className="mono">{o.ref}</td><td>{day(o.created_at)}</td><td>{CHANNEL_LABEL[o.channel]}</td>
              <td>{FORMAT_LABEL[o.format]}</td><td>{gnf(o.amount)}</td><td><OrderStatusChip status={o.status} /></td></tr>
          ))}
        </tbody>
      </table>
    </Modal>
  );
}
