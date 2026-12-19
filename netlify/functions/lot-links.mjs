// Public map edges only. One record per unordered pair so edits to other
// driveways never overwrite each other. Reuse the existing staff session.
import { getStore } from "@netlify/blobs";
import { staffFromRequest } from "../shared/staffAuth.mjs";

const reply = (data, status = 200) => Response.json(data, { status, headers: { "cache-control": "no-store" } });
const id = (v) => typeof v === "string" && /^[a-zA-Z0-9_/.+:~-]{1,128}$/.test(v);
const point = (p) =>
  Array.isArray(p) && p.length === 2 && p.every(Number.isFinite) && Math.abs(p[0]) <= 180 && Math.abs(p[1]) <= 85;
export function cleanLink(data) {
  if (!id(data?.from) || !id(data?.to) || data.from === data.to) return null;
  const { from, to, path } = data;
  if (data.disabled === true) return { from, to, disabled: true };
  if (!Array.isArray(path) || path.length < 2 || path.length > 16 || !path.every(point)) return null;
  let length = 0;
  for (let i = 1; i < path.length; i++) {
    const [x, y] = path[i - 1],
      [a, b] = path[i];
    length += Math.hypot((x - a) * 111320 * Math.cos(((y + b) * Math.PI) / 360), (y - b) * 110540);
  }
  if (length < 2 || length > 400 || typeof data.oneWay !== "boolean") return null;
  return { from, to, path, oneWay: data.oneWay };
}
export async function handle(req, store, auth) {
  if (req.method === "GET") {
    const { blobs } = await store.list({ prefix: "edge/" });
    const links = [];
    for (let i = 0; i < blobs.length; i += 12) {
      const rows = await Promise.all(blobs.slice(i, i + 12).map((b) => store.get(b.key, { type: "json" })));
      links.push(...rows.map(cleanLink).filter(Boolean));
    }
    return reply({ links });
  }
  if (req.method !== "PUT") return reply({ error: "Unsupported method." }, 405);
  const user = await staffFromRequest(req, auth);
  if (!["staff", "owner"].includes(user?.role))
    return reply({ error: "Sign in as staff to change connections." }, 401);
  if (Number(req.headers.get("content-length")) > 4096) return reply({ error: "Driveway too large." }, 413);
  const edge = cleanLink(await req.json().catch(() => null));
  if (!edge) return reply({ error: "Check both lots and the driveway points." }, 400);
  const key = "edge/" + [edge.from, edge.to].sort().map(encodeURIComponent).join("|");
  if (
    edge.disabled &&
    !([edge.from, edge.to].includes("way/963072837") && [edge.from, edge.to].includes("way/461598271"))
  )
    await store.delete(key);
  else await store.setJSON(key, edge);
  return reply({ link: edge });
}
export default async (req) =>
  handle(
    req,
    getStore({ name: "lot-links", consistency: "strong" }),
    getStore({ name: "staff", consistency: "strong" }),
  );
