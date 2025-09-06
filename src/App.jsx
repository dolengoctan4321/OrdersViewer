import React, { useEffect, useMemo, useState } from "react";

/** API */
const API_BASE = "/api";

const api = {
  async getOrders() {
    const res = await fetch(`${API_BASE}/orders`);
    if (!res.ok) throw new Error(`HTTP ${res.status}: ${await res.text()}`);
    return res.json();
  },
  async getOrderById(id) {
    const [oRes, lRes] = await Promise.allSettled([
      fetch(`${API_BASE}/orders/${id}`),
      fetch(`${API_BASE}/lines?orderId=${id}`),
    ]);

    if (oRes.status !== "fulfilled" || !oRes.value.ok) {
      const msg =
        oRes.status === "fulfilled" ? await oRes.value.text() : String(oRes.reason);
      throw new Error(`Order fetch failed: ${msg}`);
    }
    const order = await oRes.value.json();

    let lines = [];
    if (lRes.status === "fulfilled" && lRes.value.ok) {
      lines = await lRes.value.json();
    } else if (Array.isArray(order.lines)) {
      lines = order.lines;
    }
    return { ...order, lines };
  },
  async createOrder(orderPayload, lineItems = []) {
    const resAll = await fetch(`${API_BASE}/orders`);
    if (!resAll.ok) throw new Error(`Failed to read orders: ${resAll.status}`);
    const all = await resAll.json();
    const maxNum = all.reduce((m, o) => {
      const n = Number(o.id);
      return Number.isFinite(n) ? Math.max(m, n) : m;
    }, 0);
    const nextId = maxNum + 1;

    // Create order with id
    const res = await fetch(`${API_BASE}/orders`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: nextId, ...orderPayload }),
    });
    if (!res.ok) throw new Error(`Create order failed: ${res.status} ${await res.text()}`);
    const created = await res.json();

    const validLines = (lineItems || []).filter(
      (l) => l && String(l.product_id || "").trim() !== "" && Number(l.quantity) > 0
    );
    if (validLines.length) {
      await Promise.all(
        validLines.map((l) =>
          fetch(`${API_BASE}/lines`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ ...l, orderId: created.id }),
          })
        )
      );
    }
    return created;
  },
  async deleteOrder(id) {
    const res = await fetch(`${API_BASE}/orders/${id}`, { method: "DELETE" });
    if (!res.ok && res.status !== 204) {
      throw new Error(`Delete failed: HTTP ${res.status} ${await res.text()}`);
    }

    try {
      const linesRes = await fetch(`${API_BASE}/lines?orderId=${id}`);
      if (linesRes.ok) {
        const lines = await linesRes.json();
        await Promise.all(
          (lines || []).map((l) =>
            fetch(`${API_BASE}/lines/${l.id}`, { method: "DELETE" })
          )
        );
      }
    } catch {
      // ignore
    }
  },
};

/*************************** Shared UI ***************************/
function Icon({ name, className = "w-6 h-6" }) {
  const common = {
    fill: "none",
    stroke: "currentColor",
    strokeWidth: "1.75",
    strokeLinecap: "round",
    strokeLinejoin: "round",
    style: { overflow: "visible" },
    className,
  };

  switch (name) {
    case "menu":
      return (
        <svg {...common} viewBox="0 0 24 24">
          <line x1="3" y1="12" x2="21" y2="12" />
          <line x1="3" y1="6" x2="21" y2="6" />
          <line x1="3" y1="18" x2="21" y2="18" />
        </svg>
      );
    case "+":
      return (
        <svg {...common} viewBox="0 0 24 24">
          <line x1="12" y1="5" x2="12" y2="19" />
          <line x1="5" y1="12" x2="19" y2="12" />
        </svg>
      );
    case "search":
      return (
        <svg {...common} viewBox="0 0 24 24">
          <circle cx="11" cy="11" r="8" />
          <line x1="21" y1="21" x2="16.65" y2="16.65" />
        </svg>
      );
    case "chevron-right":
      return (
        <svg {...common} viewBox="0 0 24 24">
          <polyline points="9 18 15 12 9 6" />
        </svg>
      );
    case "home":
      return (
        <svg {...common} viewBox="0 0 24 24">
          <path d="M3 11l9-7 9 7" />
          <path d="M9 22V12h6v10" />
        </svg>
      );
    case "orders":
      return (
        <svg {...common} viewBox="0 0 24 24">
          <rect x="3" y="4" width="18" height="14" rx="2" />
          <path d="M7 8h10M7 12h6" />
        </svg>
      );
    case "settings":
      return (
        <svg {...common} fill="currentColor">
          <path d="M11.983 2.25a1.5 1.5 0 0 1 1.463 1.19l.177.84c.228.1.45.214.665.34l.81-.333a1.5 1.5 0 0 1 1.9.72l.9 1.8a1.5 1.5 0 0 1-.437 1.86l-.66.523c.046.24.079.486.097.736l.793.476a1.5 1.5 0 0 1 .7 1.63l-.45 2.01a1.5 1.5 0 0 1-1.45 1.17h-.83a6.98 6.98 0 0 1-.66.64l.17.81a1.5 1.5 0 0 1-1.19 1.76l-2.04.37a1.5 1.5 0 0 1-1.66-.86l-.34-.75a7.4 7.4 0 0 1-.83-.29l-.73.43a1.5 1.5 0 0 1-1.91-.49l-1.16-1.74a1.5 1.5 0 0 1 .25-1.95l.61-.55a6.5 6.5 0 0 1-.1-.79l-.76-.45a1.5 1.5 0 0 1-.71-1.61l.45-2.02a1.5 1.5 0 0 1 1.45-1.17h.89c.19-.2.39-.39.6-.57l-.19-.9a1.5 1.5 0 0 1 1.2-1.76l2.04-.37a1.5 1.5 0 0 1 .27-.02Zm.02 5.75a3.75 3.75 0 1 0 0 7.5 3.75 3.75 0 0 0 0-7.5Z" />
        </svg>
      );
    case "trash":
      return (
        <svg className={className} viewBox="0 0 24 24" fill="none"
          stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <polyline points="3 6 5 6 21 6" />
          <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" />
          <path d="M10 11v6M14 11v6" />
          <path d="M9 6V4a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v2" />
        </svg>
      );
    default:
      return null;
  }
}

function TopBar({ onMenu, query, setQuery }) {
  return (
    <header className="sticky top-0 z-30 bg-white/80 backdrop-blur border-b border-slate-200">
      <div className="flex items-center gap-3 px-3 py-2">
        <button
          aria-label="Open menu"
          onClick={onMenu}
          className="md:hidden p-2 rounded-xl hover:bg-slate-100 active:scale-95 transition"
        >
          <Icon name="menu" />
        </button>
        <h1 className="text-lg font-semibold tracking-tight select-none">Orders</h1>
        <div className="ml-auto flex-1 md:max-w-md">
          <div className="flex items-center gap-2 px-3 py-2 bg-slate-100 rounded-2xl focus-within:ring-2 ring-slate-300">
            <Icon name="search" className="w-5 h-5" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search by customer ID or status…"
              className="w-full bg-transparent outline-none text-sm"
            />
          </div>
        </div>
      </div>
    </header>
  );
}

/** Drawer */
function Drawer({ open, onClose, current, navigate }) {
  return (
    <>
      {/* Overlay (mobile) */}
      <div
        onClick={onClose}
        className={`fixed inset-0 z-40 bg-black/30 transition-opacity md:hidden ${open ? "opacity-100" : "pointer-events-none opacity-0"
          }`}
      />
      {/* Panel */}
      <aside
        className={`fixed z-50 inset-y-0 left-0 w-72 transform transition-transform md:static md:translate-x-0 ${open ? "translate-x-0" : "-translate-x-full"
          }`}
      >
        {/* Card-shell */}
        <div className="h-full flex flex-col bg-white border-r border-slate-200 shadow-xl">
          <div className="p-4 border-b border-slate-200 bg-gradient-to-br from-slate-50 to-slate-100">
            <div className="flex items-center gap-3">
              <div className="h-9 w-9 rounded-xl bg-slate-900 text-white flex items-center justify-center text-sm font-bold">
                AE
              </div>
              <div>
                <div className="text-base font-bold tracking-tight">Acme ERP</div>
                <div className="text-xs text-slate-500">Mobile-first Orders</div>
              </div>
            </div>
          </div>

          <nav className="flex-1 p-3 space-y-2 overflow-y-auto">
            {[
              { key: "home", label: "Home", icon: "home" },
              { key: "orders", label: "Orders", icon: "orders" },
              { key: "settings", label: "Settings", icon: "settings" },
            ].map((item) => {
              const active = current === item.key;
              return (
                <button
                  key={item.key}
                  onClick={() => {
                    navigate(item.key);
                    onClose();
                  }}
                  className={`w-full text-left group flex items-center gap-3 px-4 py-3 rounded-xl transition border ${active
                      ? "bg-slate-900 text-white border-slate-900"
                      : "bg-white border-slate-200 hover:bg-slate-50"
                    }`}
                >
                  <div
                    className={`flex h-7 w-7 items-center justify-center rounded-lg ring-1 p-2.5 ${active ? "ring-white/30 bg-white/10" : "ring-slate-200 bg-slate-100"
                      }`}
                  >
                    <Icon name={item.icon} className={`w-4 h-4 ${active ? "text-white" : "text-slate-700"}`} />
                  </div>
                  <span className="text-sm font-medium">{item.label}</span>
                  <span className={`ml-auto transition ${active ? "opacity-100" : "opacity-0 group-hover:opacity-100"}`}>
                    <Icon name="chevron-right" className={`w-4 h-4 ${active ? "text-white" : "text-slate-400"}`} />
                  </span>
                </button>
              );
            })}
          </nav>

          <div className="p-4 text-xs text-slate-500 border-t border-slate-200">
            <p>© 2025 Acme. Demo build.</p>
          </div>
        </div>
      </aside>
    </>
  );
}

function Badge({ children, tone = "default" }) {
  const tones = {
    default: "bg-slate-100 text-slate-700",
    pending: "bg-amber-100 text-amber-800",
    shipped: "bg-emerald-100 text-emerald-800",
    cancelled: "bg-rose-100 text-rose-800",
    processing: "bg-blue-100 text-blue-800",
  };
  return (
    <span
      className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${tones[tone] || tones.default
        }`}
    >
      {children}
    </span>
  );
}

function StatusChips({ active, onSelect }) {
  const statuses = ["all", "pending", "processing", "shipped", "cancelled"];
  return (
    <div className="flex gap-2 overflow-x-auto no-scrollbar py-2 px-2">
      {statuses.map((s) => (
        <button
          key={s}
          onClick={() => onSelect(s)}
          className={`px-3 py-1.5 rounded-full text-sm border transition whitespace-nowrap ${active === s
              ? "bg-slate-900 text-white border-slate-900"
              : "bg-white hover:bg-slate-50 border-slate-200"
            }`}
        >
          {s[0].toUpperCase() + s.slice(1)}
        </button>
      ))}
    </div>
  );
}

function EmptyState({ title, subtitle, action }) {
  return (
    <div className="flex flex-col items-center justify-center text-center p-8 gap-2">
      <div className="w-16 h-16 rounded-2xl bg-slate-100 flex items-center justify-center">
        <Icon name="search" />
      </div>
      <h3 className="text-base font-semibold">{title}</h3>
      <p className="text-sm text-slate-500 max-w-sm">{subtitle}</p>
      {action}
    </div>
  );
}

/*************************** Orders Views ***************************/
function OrdersView({ onSelectOrder }) {
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("all");
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [deletingId, setDeletingId] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const refetch = async () => {
    try {
      setLoading(true);
      const data = await api.getOrders();
      setOrders(data);
    } catch (e) {
      setError(e.message || "Failed to load orders");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let mounted = true;
    (async () => {
      if (mounted) await refetch();
    })();
    return () => (mounted = false);
  }, []);

  // listen for global refresh after creating an order
  useEffect(() => {
    const handler = () => refetch();
    document.addEventListener("orders:refresh", handler);
    return () => document.removeEventListener("orders:refresh", handler);
  }, []);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return orders.filter((o) => {
      const byStatus = status === "all" ? true : o.status.toLowerCase() === status;
      if (!q) return byStatus;
      const matchStatus = o.status.toLowerCase().includes(q);
      const matchCustomer = String(o.customer_id).includes(q);
      return byStatus && (matchStatus || matchCustomer);
    });
  }, [orders, query, status]);

  function askDelete(id) {
    setDeletingId(id);
    setConfirmOpen(true);
  }

  async function doDelete() {
    if (!deletingId) return;
    setDeleting(true);
    try {
      await api.deleteOrder(deletingId);
      setOrders((prev) => prev.filter((o) => o.id !== deletingId));
    } catch (e) {
      alert(e.message || "Failed to delete");
    } finally {
      setDeleting(false);
      setConfirmOpen(false);
      setDeletingId(null);
    }
  }

  return (
    <div className="flex flex-col h-full">
      <TopBar
        onMenu={() => document.dispatchEvent(new CustomEvent("toggle-drawer"))}
        query={query}
        setQuery={setQuery}
      />

      {/* Filters */}
      <div className="border-b border-slate-200 bg-white">
        <StatusChips active={status} onSelect={setStatus} />
      </div>

      {/* Content */}
      <div className="flex-1 overflow-auto">
        {loading && (
          <div className="p-4 animate-pulse space-y-3">
            {[...Array(6)].map((_, i) => (
              <div key={i} className="h-16 bg-slate-100 rounded-2xl" />
            ))}
          </div>
        )}
        {!loading && error && (
          <EmptyState
            title="Couldn’t load orders"
            subtitle={error}
            action={
              <button
                onClick={() => window.location.reload()}
                className="mt-2 px-4 py-2 rounded-xl bg-slate-900 text-white"
              >
                Retry
              </button>
            }
          />
        )}
        {!loading && !error && filtered.length === 0 && (
          <EmptyState title="No orders found" subtitle="Try adjusting your search or filters." />
        )}
        {!loading && !error && filtered.length > 0 && (
          <ul className="divide-y divide-slate-200">
            {filtered.map((o) => (
              <li key={o.id}>
                <div
                  role="button"
                  tabIndex={0}
                  aria-label={`Open details for Order #${o.id}`}
                  onClick={() => onSelectOrder(o.id)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      onSelectOrder(o.id);
                    }
                  }}
                  className="group w-full px-4 py-3 md:px-6 hover:bg-slate-50 transition
               flex items-center gap-3 cursor-pointer"
                >
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-semibold">Order #{o.id}</span>
                      <Badge tone={o.status}>{o.status}</Badge>
                    </div>
                    <div className="text-sm text-slate-500 truncate">
                      Customer ID: {o.customer_id} • {new Date(o.order_date).toLocaleDateString()}
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={(e) => { e.stopPropagation(); askDelete(o.id); }}
                      aria-label={`Delete Order #${o.id}`}
                      className="p-2 rounded-lg text-rose-600 hover:bg-rose-50 active:scale-95"
                      title="Delete"
                    >
                      <Icon name="trash" className="w-5 h-5" />
                    </button>
                    <Icon name="chevron-right" className="w-5 h-5 text-slate-400" />
                  </div>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
      <ConfirmDialog
        open={confirmOpen}
        title="Delete this order?"
        message="This will remove the order and its line items. This action cannot be undone."
        confirmText="Delete"
        onCancel={() => { setConfirmOpen(false); setDeletingId(null); }}
        onConfirm={doDelete}
        loading={deleting}
      />
    </div>
  );
}

function OrderDetails({ orderId, onBack }) {
  const [order, setOrder] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        setLoading(true);
        const data = await api.getOrderById(orderId);
        if (mounted) setOrder(data);
      } catch (e) {
        setError(e.message || "Failed to load order");
      } finally {
        if (mounted) setLoading(false);
      }
    })();
    return () => (mounted = false);
  }, [orderId]);

  const total = (order?.lines || []).reduce(
    (sum, l) => sum + Number(l.quantity || 0) * Number(l.unit_price || 0),
    0
  );

  return (
    <div className="flex flex-col h-full">
      <header className="sticky top-0 z-30 bg-white/80 backdrop-blur border-b border-slate-200">
        <div className="flex items-center gap-3 px-3 py-2">
          <button
            onClick={onBack}
            className="p-2 rounded-xl hover:bg-slate-100 active:scale-95 transition"
            aria-label="Back to orders"
          >
            <svg className="w-6 h-6" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <polyline points="15 18 9 12 15 6" />
            </svg>
          </button>
          <h1 className="text-lg font-semibold tracking-tight select-none">Order Details</h1>
        </div>
      </header>

      <div className="flex-1 overflow-auto">
        {loading && (
          <div className="p-4 space-y-3 animate-pulse">
            <div className="h-24 bg-slate-100 rounded-2xl" />
            <div className="h-40 bg-slate-100 rounded-2xl" />
          </div>
        )}
        {!loading && error && <EmptyState title="Couldn’t load order" subtitle={error} />}

        {!loading && order && (
          <div className="p-4 md:p-6 space-y-4">
            {/* Header Card */}
            <section className="bg-white border border-slate-200 rounded-2xl p-4 shadow-sm">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-semibold">Order #{order.id}</h2>
                <Badge tone={order.status}>{order.status}</Badge>
              </div>
              <dl className="mt-3 grid grid-cols-2 gap-y-2 text-sm">
                <div>
                  <dt className="text-slate-500">Customer ID</dt>
                  <dd className="font-medium">{order.customer_id}</dd>
                </div>
                <div>
                  <dt className="text-slate-500">Date</dt>
                  <dd className="font-medium">
                    {new Date(order.order_date).toLocaleDateString()}
                  </dd>
                </div>
              </dl>
            </section>

            {/* Lines Table */}
            <section className="bg-white border border-slate-200 rounded-2xl p-4 shadow-sm">
              <h3 className="text-sm font-semibold mb-3">Order Lines</h3>
              <div className="overflow-auto -mx-2 sm:mx-0">
                <table className="min-w-full text-sm">
                  <thead>
                    <tr className="text-left text-slate-500 border-b border-slate-200">
                      <th className="py-2 px-2">Product</th>
                      <th className="py-2 px-2">Qty</th>
                      <th className="py-2 px-2">Unit Price</th>
                      <th className="py-2 px-2">Line Total</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(order.lines || []).map((line, idx) => (
                      <tr key={idx} className="border-b last:border-0 border-slate-100">
                        <td className="py-2 px-2 font-medium">{line.product_id}</td>
                        <td className="py-2 px-2">{line.quantity}</td>
                        <td className="py-2 px-2">${Number(line.unit_price).toFixed(2)}</td>
                        <td className="py-2 px-2 font-semibold">
                          ${(Number(line.unit_price) * Number(line.quantity)).toFixed(2)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr>
                      <td className="py-2 px-2 text-right font-semibold" colSpan={3}>
                        Total
                      </td>
                      <td className="py-2 px-2 font-bold">${total.toFixed(2)}</td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            </section>
          </div>
        )}
      </div>
    </div>
  );
}

/*************************** FAB + Create Sheet ***************************/
function FAB({ onClick }) {
  return (
    <button
      onClick={onClick}
      aria-label="Create Order"
      className="fixed bottom-5 right-5 md:bottom-6 md:right-6 z-50 w-14 h-14 rounded-full shadow-lg bg-slate-900 text-white flex items-center justify-center active:scale-95"
    >
      <Icon name="+" />
    </button>
  );
}

function CreateOrderSheet({ open, onClose, onCreated }) {
  const [customerId, setCustomerId] = useState("");
  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [status, setStatus] = useState("pending");
  const [lines, setLines] = useState([{ product_id: "", quantity: 1, unit_price: 0 }]);
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState("");

  const addLine = () => setLines((a) => [...a, { product_id: "", quantity: 1, unit_price: 0 }]);
  const removeLine = (i) => setLines((a) => a.filter((_, idx) => idx !== i));

  const updateLine = (i, key, val) =>
    setLines((a) =>
      a.map((l, idx) => (idx === i ? { ...l, [key]: key === "product_id" ? val : Number(val) } : l))
    );

  const submit = async () => {
    setErr("");
    const cid = Number(customerId);
    if (!cid || !date || !status) {
      setErr("Please enter Customer ID, Date, and Status.");
      return;
    }
    setSaving(true);
    try {
      const payload = { customer_id: cid, order_date: date, status };
      const created = await api.createOrder(payload, lines);
      onCreated(created.id);
      onClose();
      // notify list to refresh
      document.dispatchEvent(new CustomEvent("orders:refresh"));
    } catch (e) {
      setErr(e.message || "Failed to create order");
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <div
        className={`fixed inset-0 z-50 bg-black/40 transition ${open ? "opacity-100" : "opacity-0 pointer-events-none"}`}
      />
      <div
        className={`fixed z-50 inset-x-0 bottom-0 md:inset-auto md:left-1/2 md:-translate-x-1/2 md:top-24 md:w-[620px] 
        bg-white border border-slate-200 rounded-t-2xl md:rounded-2xl shadow-xl 
        transition-transform ${open ? "translate-y-0" : "translate-y-full md:scale-95 pointer-events-none"}`}
      >
        <div className="p-4 border-b border-slate-200 flex items-center justify-between">
          <h3 className="text-base font-semibold">Create Order</h3>
          <button onClick={onClose} className="p-2 rounded-lg hover:bg-slate-100" aria-label="Close">
            ✕
          </button>
        </div>

        <div className="p-4 space-y-4 text-sm">
          {err && <div className="p-2 rounded-lg bg-rose-50 text-rose-700">{err}</div>}

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <label className="space-y-1">
              <span className="text-slate-600">Customer ID</span>
              <input
                type="number"
                className="w-full rounded-xl border border-slate-300 px-3 py-2"
                value={customerId}
                onChange={(e) => setCustomerId(e.target.value)}
                placeholder="e.g., 456"
              />
            </label>
            <label className="space-y-1">
              <span className="text-slate-600">Date</span>
              <input
                type="date"
                className="w-full rounded-xl border border-slate-300 px-3 py-2"
                value={date}
                onChange={(e) => setDate(e.target.value)}
              />
            </label>
            <label className="space-y-1">
              <span className="text-slate-600">Status</span>
              <select
                className="w-full rounded-xl border border-slate-300 px-3 py-2"
                value={status}
                onChange={(e) => setStatus(e.target.value)}
              >
                {["pending", "processing", "shipped", "cancelled"].map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <h4 className="font-semibold">Lines (optional)</h4>
              <button onClick={addLine} className="text-slate-700 hover:underline">
                + Add line
              </button>
            </div>

            <div className="space-y-2">
              {lines.map((l, i) => (
                <div key={i} className="grid grid-cols-12 gap-2 items-center">
                  <input
                    className="col-span-5 rounded-xl border border-slate-300 px-3 py-2"
                    placeholder="Product ID"
                    value={l.product_id}
                    onChange={(e) => updateLine(i, "product_id", e.target.value)}
                  />
                  <input
                    type="number"
                    className="col-span-2 rounded-xl border border-slate-300 px-3 py-2"
                    placeholder="Qty"
                    value={l.quantity}
                    onChange={(e) => updateLine(i, "quantity", e.target.value)}
                  />
                  <input
                    type="number"
                    step="0.01"
                    className="col-span-3 rounded-xl border border-slate-300 px-3 py-2"
                    placeholder="Unit Price"
                    value={l.unit_price}
                    onChange={(e) => updateLine(i, "unit_price", e.target.value)}
                  />
                  <button
                    onClick={() => removeLine(i)}
                    className="col-span-2 text-rose-600 hover:underline"
                  >
                    Remove
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="p-3 border-t border-slate-200 flex justify-end gap-2">
          <button onClick={onClose} className="px-4 py-2 rounded-xl border border-slate-300">
            Cancel
          </button>
          <button
            onClick={submit}
            disabled={saving}
            className="px-4 py-2 rounded-xl bg-slate-900 text-white disabled:opacity-60"
          >
            {saving ? "Saving…" : "Create"}
          </button>
        </div>
      </div>
    </>
  );
}

function ConfirmDialog({ open, title, message, confirmText = "Delete", onCancel, onConfirm, loading }) {
  if (!open) return null;
  return (
    <>
      <div className="fixed inset-0 z-50 bg-black/40" onClick={onCancel} />
      <div className="fixed z-50 inset-x-0 bottom-0 md:inset-auto md:left-1/2 md:-translate-x-1/2 md:top-32 md:w-[420px]
                      bg-white border border-slate-200 rounded-t-2xl md:rounded-2xl shadow-xl">
        <div className="p-4 border-b border-slate-200">
          <h3 className="text-base font-semibold">{title}</h3>
        </div>
        <div className="p-4 text-sm text-slate-600">{message}</div>
        <div className="p-3 border-t border-slate-200 flex justify-end gap-2">
          <button onClick={onCancel} className="px-4 py-2 rounded-xl border border-slate-300">Cancel</button>
          <button onClick={onConfirm} disabled={loading}
            className="px-4 py-2 rounded-xl bg-rose-600 text-white disabled:opacity-60">
            {loading ? "Deleting…" : confirmText}
          </button>
        </div>
      </div>
    </>
  );
}

/*************************** Root App ***************************/
export default function App() {
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [route, setRoute] = useState("orders"); // 'home' | 'orders' | 'settings'
  const [detailId, setDetailId] = useState(null);
  const [createOpen, setCreateOpen] = useState(false);

  useEffect(() => {
    const handler = () => setDrawerOpen((v) => !v);
    document.addEventListener("toggle-drawer", handler);
    return () => document.removeEventListener("toggle-drawer", handler);
  }, []);

  useEffect(() => {
    if (route !== "orders" || detailId) setCreateOpen(false);
  }, [route, detailId]);

  const navigate = (key) => {
    setRoute(key);
    setDetailId(null);
  };

  return (
    <div className="h-screen w-screen overflow-hidden bg-slate-50 text-slate-900">
      <div className="flex h-full">
        {/* Desktop drawer */}
        <div className="hidden md:block md:w-72">
          <Drawer open={true} onClose={() => { }} current={route} navigate={navigate} />
        </div>
        {/* Mobile drawer */}
        <div className="md:hidden">
          <Drawer
            open={drawerOpen}
            onClose={() => setDrawerOpen(false)}
            current={route}
            navigate={navigate}
          />
        </div>

        <main className="flex-1 flex flex-col">
          {route === "home" && (
            <div className="flex-1 flex flex-col">
              <header className="sticky top-0 z-30 bg-white/80 backdrop-blur border-b border-slate-200">
                <div className="flex items-center gap-3 px-3 py-2">
                  <button
                    aria-label="Open menu"
                    onClick={() => setDrawerOpen(true)}
                    className="md:hidden p-2 rounded-xl hover:bg-slate-100 active:scale-95 transition"
                  >
                    <Icon name="menu" />
                  </button>
                  <h1 className="text-lg font-semibold tracking-tight">Home</h1>
                </div>
              </header>
              <div className="p-4 md:p-6">
                <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm">
                  <h2 className="text-xl font-bold mb-2">Welcome back 👋</h2>
                  <p className="text-slate-600">
                    Use the drawer to navigate, search by <code>status</code> (e.g., <em>pending</em>) or{" "}
                    <code>customer_id</code> (e.g., <em>456</em>), and open an order to view line items.
                  </p>
                </div>
              </div>
            </div>
          )}

          {route === "orders" &&
            (detailId ? (
              <OrderDetails orderId={detailId} onBack={() => setDetailId(null)} />
            ) : (
              <OrdersView onSelectOrder={(id) => setDetailId(id)} />
            ))}

          {route === "settings" && (
            <div className="flex-1 flex flex-col">
              <header className="sticky top-0 z-30 bg-white/80 backdrop-blur border-b border-slate-200">
                <div className="flex items-center gap-3 px-3 py-2">
                  <button
                    aria-label="Open menu"
                    onClick={() => setDrawerOpen(true)}
                    className="md:hidden p-2 rounded-xl hover:bg-slate-100 active:scale-95 transition"
                  >
                    <Icon name="menu" />
                  </button>
                  <h1 className="text-lg font-semibold tracking-tight">Settings</h1>
                </div>
              </header>
              <div className="p-4 md:p-6">
                <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm space-y-2">
                  <h2 className="text-base font-semibold">Not yet implemented</h2>
                  <p className="text-sm text-slate-600">Please add app settings.</p>
                </div>
              </div>
            </div>
          )}
        </main>
      </div>

      {/* Orders list */}
      {route === "orders" && !detailId && <FAB onClick={() => setCreateOpen(true)} />}

      {route === "orders" && !detailId && createOpen && (
        <CreateOrderSheet
          open
          onClose={() => setCreateOpen(false)}
          onCreated={(newId) => {
            setCreateOpen(false);
            // refresh the list
            document.dispatchEvent(new CustomEvent("orders:refresh"));
          }}
        />
      )}
    </div>
  );
}

/** Utility: hide scrollbars for chip row on some browsers */
const style = document.createElement("style");
style.textContent =
  `.no-scrollbar::-webkit-scrollbar{display:none}` +
  `.no-scrollbar{-ms-overflow-style:none;scrollbar-width:none}`;
document.head.appendChild(style);
