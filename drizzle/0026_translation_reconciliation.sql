ALTER TABLE "translation_docs" ADD COLUMN IF NOT EXISTS "kind" text DEFAULT 'translation' NOT NULL;
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "translation_reconciliations" (
	"id" bigserial PRIMARY KEY,
	"source_doc_id" bigint NOT NULL REFERENCES "translation_docs"("id") ON DELETE CASCADE,
	"final_doc_id" bigint NOT NULL REFERENCES "translation_docs"("id"),
	"title" text NOT NULL,
	"items" jsonb NOT NULL,
	"variant_a" jsonb NOT NULL,
	"variant_b" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "translation_reconciliations_source_idx" ON "translation_reconciliations" ("source_doc_id", "id");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "translation_reviewers" (
	"reconciliation_id" bigint NOT NULL REFERENCES "translation_reconciliations"("id") ON DELETE CASCADE,
	"slot" integer NOT NULL CHECK ("slot" IN (1, 2)),
	"doc_id" bigint NOT NULL REFERENCES "translation_docs"("id"),
	"profile" jsonb NOT NULL,
	PRIMARY KEY ("reconciliation_id", "slot"),
	CONSTRAINT "translation_reviewers_doc_key" UNIQUE ("doc_id")
);
