-- Экспертная оценка сведённого перевода: у каждого эксперта свой документ kind='expert'
-- с зафиксированным текстом и закрытой ссылкой. Ответы — в translation_entries.
CREATE TABLE IF NOT EXISTS "translation_experts" (
	"id" bigserial PRIMARY KEY,
	"reconciliation_id" bigint NOT NULL REFERENCES "translation_reconciliations"("id") ON DELETE CASCADE,
	"doc_id" bigint NOT NULL REFERENCES "translation_docs"("id") ON DELETE CASCADE,
	"name" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "translation_experts_doc_key" UNIQUE ("doc_id")
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "translation_experts_review_idx" ON "translation_experts" ("reconciliation_id", "id");
--> statement-breakpoint
-- Повторная оценка — новая ссылка того же эксперта: у всех его ссылок общий person_id
-- (id первой ссылки). В статистике учитывается последняя оценка эксперта по пункту.
ALTER TABLE "translation_experts" ADD COLUMN IF NOT EXISTS "person_id" bigint;
--> statement-breakpoint
UPDATE "translation_experts" SET "person_id" = "id" WHERE "person_id" IS NULL;
--> statement-breakpoint
ALTER TABLE "translation_experts" ALTER COLUMN "person_id" SET NOT NULL;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "translation_experts_person_idx" ON "translation_experts" ("person_id", "id");
