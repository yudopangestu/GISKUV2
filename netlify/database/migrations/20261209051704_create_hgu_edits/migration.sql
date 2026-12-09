CREATE TABLE "hgu_edits" (
	"feature_idx" integer PRIMARY KEY,
	"nib" text,
	"properties" jsonb NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
