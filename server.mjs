// server.mjs
import { createServer } from "http";
import { existsSync } from "fs";
import { readFile, writeFile, mkdir } from "fs/promises";
import { fileURLToPath } from "url";
import path from "path";

// ---------- config ----------
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT || 4000);
const DELAY_MS = Number(process.env.DELAY_MS || 0);

// Determine DB path
function resolvePathMaybe(p) {
  return path.isAbsolute(p) ? p : path.join(__dirname, p);
}
const candidates = [
  process.env.DB_PATH && resolvePathMaybe(process.env.DB_PATH),
  resolvePathMaybe("db.json"),
  resolvePathMaybe(path.join("src", "data", "db.json")),
].filter(Boolean);
let DB_PATH = candidates.find((p) => existsSync(p)) || resolvePathMaybe("db.json");

const DEFAULT_DB = {
  orders: [
    { id: 1, customer_id: 456, order_date: "2025-08-05", status: "pending" },
    { id: 2, customer_id: 789, order_date: "2025-08-03", status: "shipped" },
  ],
  lines: [
    { id: 1, orderId: 1, product_id: 1001, quantity: 2, unit_price: 25.5 },
    { id: 2, orderId: 1, product_id: 1002, quantity: 1, unit_price: 15.0 },
  ],
};

// ---------- tiny DB helpers ----------
async function ensureDbFile() {
  try { await readDB(); }
  catch {
    const dir = path.dirname(DB_PATH);
    if (!existsSync(dir)) await mkdir(dir, { recursive: true });
    await writeDB(DEFAULT_DB);
  }
}
async function readDB() {
  const raw = await readFile(DB_PATH, "utf8");
  return JSON.parse(raw || "{}");
}
async function writeDB(db) {
  await writeFile(DB_PATH, JSON.stringify(db, null, 2), "utf8");
}
function nextNumericId(list) {
  const max = (list || []).reduce((m, it) => {
    const n = Number(it?.id);
    return Number.isFinite(n) ? Math.max(m, n) : m;
  }, 0);
  return max + 1;
}

// ---------- utils ----------
function send(res, status, data, extraHeaders = {}) {
  const body = data === undefined ? "" : JSON.stringify(data);
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "GET,POST,DELETE,OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
    ...extraHeaders,
  });
  res.end(body);
}
const notFound = (res) => send(res, 404, { error: "Not found" });
const badRequest = (res, msg) => send(res, 400, { error: msg || "Bad request" });

async function parseBody(req) {
  return new Promise((resolve, reject) => {
    let data = "";
    req.on("data", (c) => (data += c));
    req.on("end", () => {
      if (!data) return resolve({});
      try { resolve(JSON.parse(data)); }
      catch { reject(new Error("Invalid JSON")); }
    });
    req.on("error", reject);
  });
}

// ---------- server ----------
await ensureDbFile();

const server = createServer(async (req, res) => {
  const start = Date.now();
  const method = req.method || "GET";
  const url = new URL(req.url || "/", `http://${req.headers.host}`);

  // CORS preflight
  if (method === "OPTIONS") return send(res, 204);

  if (DELAY_MS > 0) await new Promise((r) => setTimeout(r, DELAY_MS));

  try {
    const [ , resource, idRaw = "" ] = url.pathname.split("/"); // ["", "orders", "123"]
    const idStr = decodeURIComponent(idRaw);
    const idNum = Number(idStr);
    const hasId = Boolean(idStr);

    // ---- /orders ----
    if (resource === "orders") {
      // GET /orders
      if (!hasId && method === "GET") {
        const db = await readDB();
        return send(res, 200, db.orders || []);
      }

      // GET /orders/:id
      if (hasId && method === "GET") {
        const db = await readDB();
        const order = (db.orders || []).find(
          (o) => String(o.id) === idStr || (Number.isFinite(idNum) && Number(o.id) === idNum)
        );
        if (!order) return notFound(res);

        if (url.searchParams.get("_embed") === "lines") {
          const lines = (db.lines || []).filter(
            (l) => String(l.orderId) === idStr || (Number.isFinite(idNum) && Number(l.orderId) === idNum)
          );
          return send(res, 200, { ...order, lines });
        }
        return send(res, 200, order);
      }

      // POST /orders
      if (!hasId && method === "POST") {
        const body = await parseBody(req);
        const db = await readDB();

        const id = body.id != null ? body.id : nextNumericId(db.orders);
        const customer_id = Number(body.customer_id);
        if (!Number.isFinite(customer_id)) return badRequest(res, "customer_id must be a number");

        const order = {
          id,
          customer_id,
          order_date: String(body.order_date || new Date().toISOString().slice(0, 10)),
          status: String(body.status || "pending"),
        };

        db.orders = Array.isArray(db.orders) ? db.orders : [];
        db.orders.push(order);
        await writeDB(db);
        return send(res, 201, order, { Location: `/orders/${order.id}` });
      }

      // DELETE /orders/:id
      if (hasId && method === "DELETE") {
        const db = await readDB();
        const before = db.orders?.length || 0;

        db.orders = (db.orders || []).filter(
          (o) => !(String(o.id) === idStr || (Number.isFinite(idNum) && Number(o.id) === idNum))
        );
        const removed = before !== (db.orders?.length || 0);

        // Cascade
        db.lines = (db.lines || []).filter(
          (l) => !(String(l.orderId) === idStr || (Number.isFinite(idNum) && Number(l.orderId) === idNum))
        );

        await writeDB(db);
        return removed ? send(res, 204) : notFound(res);
      }
    }

    // ---- /lines ----
    if (resource === "lines") {
      // GET /lines?orderId=…
      if (!hasId && method === "GET") {
        const db = await readDB();
        const orderIdParam = url.searchParams.get("orderId");
        if (!orderIdParam) return send(res, 200, db.lines || []);
        const orderIdNum = Number(orderIdParam);
        const list = (db.lines || []).filter(
          (l) => String(l.orderId) === String(orderIdParam) ||
                 (Number.isFinite(orderIdNum) && Number(l.orderId) === orderIdNum)
        );
        return send(res, 200, list);
      }

      // POST /lines
      if (!hasId && method === "POST") {
        const body = await parseBody(req);
        const db = await readDB();

        const orderId = body.orderId ?? body.order_id;
        if (orderId == null) return badRequest(res, "orderId is required");

        const line = {
          id: body.id != null ? body.id : nextNumericId(db.lines),
          orderId: Number(orderId),
          product_id: body.product_id,
          quantity: Number(body.quantity || 0),
          unit_price: Number(body.unit_price || 0),
        };

        db.lines = Array.isArray(db.lines) ? db.lines : [];
        db.lines.push(line);
        await writeDB(db);
        return send(res, 201, line, { Location: `/lines/${line.id}` });
      }

      // DELETE
      if (hasId && method === "DELETE") {
        const db = await readDB();
        const before = db.lines?.length || 0;
        db.lines = (db.lines || []).filter(
          (l) => !(String(l.id) === idStr || (Number.isFinite(idNum) && Number(l.id) === idNum))
        );
        const removed = before !== (db.lines?.length || 0);
        await writeDB(db);
        return removed ? send(res, 204) : notFound(res);
      }
    }

    return notFound(res);
  } catch (e) {
    console.error("API error:", e);
    return send(res, 500, { error: e?.message || String(e) });
  } finally {
    const ms = Date.now() - start;
    console.log(`[API] ${req.method} ${req.url} ${ms}ms`);
  }
});

server.listen(PORT, () => {
  console.log(`Mock API running at http://localhost:${PORT}`);
  console.log(`DB file: ${DB_PATH}`);
  if (DELAY_MS) console.log(`Artificial delay: ${DELAY_MS}ms`);
});
