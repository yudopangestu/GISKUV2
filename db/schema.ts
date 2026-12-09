import { pgTable, integer, text, jsonb, timestamp } from "drizzle-orm/pg-core";

// Attribute edits for HGU parcels. One row per edited feature, keyed by the
// feature's position in layers/HGU_13.js. `properties` holds the full set of
// edited attribute values, which override the values shipped in the static file.
export const hguEdits = pgTable("hgu_edits", {
  featureIdx: integer("feature_idx").primaryKey(),
  nib: text("nib"),
  properties: jsonb("properties").notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});
