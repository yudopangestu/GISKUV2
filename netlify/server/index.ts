import type { Config } from "@netlify/server";
import { asc, sql } from "drizzle-orm";
import { db } from "../../db/index.js";
import { hguEdits } from "../../db/schema.js";

// Same PIN that unlocks HGU / PETA information on the map.
const EDIT_PIN = "8789";

const FIELDS = [
  "PROPINSI", "KABUPATEN", "NIB", "TIPEHAK", "LUASTERTUL", "LUASPETA", "PEMILIK",
  "TIPEPEMILI", "GUNATANAHK", "GUNATANAHU", "TERPETAKAN", "KECAMATAN", "DESA",
  "NIBEL_NIB", "NO_SK_HGU", "NO_SU_PLL", "NO_HAK", "MULAI_BERL", "BERAKHIR",
  "BUKU_TANAH", "SURAT_UKUR", "BUKU_TAN_1", "SURAT_UK_1", "STATUS_HAK", "Keterangan",
];
const NUMERIC_FIELDS = new Set(["LUASTERTUL", "LUASPETA"]);

const json = (data: unknown, status = 200) =>
  Response.json(data, { status, headers: { "cache-control": "no-store" } });

function sanitize(input: unknown): Record<string, string | number | null> | string {
  if (!input || typeof input !== "object" || Array.isArray(input)) return "Data atribut tidak valid.";
  const src = input as Record<string, unknown>;
  const out: Record<string, string | number | null> = {};
  for (const key of FIELDS) {
    if (!(key in src)) continue;
    const v = src[key];
    if (v === null || v === "") { out[key] = null; continue; }
    if (NUMERIC_FIELDS.has(key)) {
      const n = typeof v === "number" ? v : Number(String(v).replace(/,/g, ""));
      if (!Number.isFinite(n)) return `${key} harus berupa angka.`;
      out[key] = n;
      continue;
    }
    if (typeof v !== "string" && typeof v !== "number") return `${key} tidak valid.`;
    const s = String(v).trim();
    if (s.length > 1000) return `${key} terlalu panjang.`;
    out[key] = s;
  }
  return out;
}

export default async (req: Request) => {
  const url = new URL(req.url);
  const path = url.pathname.replace(/\/+$/, "");

  if (path === "/api/hgu/edits" && req.method === "GET") {
    const rows = await db.select().from(hguEdits).orderBy(asc(hguEdits.featureIdx));
    return json(rows.map((r) => ({ idx: r.featureIdx, properties: r.properties, updatedAt: r.updatedAt })));
  }

  const match = path.match(/^\/api\/hgu\/edits\/(\d{1,5})$/);
  if (match && req.method === "PUT") {
    const idx = Number(match[1]);
    let body: any;
    try { body = await req.json(); } catch { return json({ error: "Body JSON tidak valid." }, 400); }
    if (!body || String(body.pin ?? "") !== EDIT_PIN) return json({ error: "PIN salah." }, 401);
    const props = sanitize(body.properties);
    if (typeof props === "string") return json({ error: props }, 400);

    const nib = typeof props.NIB === "string" ? props.NIB : null;
    const [row] = await db
      .insert(hguEdits)
      .values({ featureIdx: idx, nib, properties: props })
      .onConflictDoUpdate({
        target: hguEdits.featureIdx,
        set: { nib, properties: props, updatedAt: sql`now()` },
      })
      .returning();
    return json({ idx: row.featureIdx, properties: row.properties, updatedAt: row.updatedAt });
  }

  return json({ error: "Not found" }, 404);
};

export const config: Config = { path: "/api/hgu/*" };
