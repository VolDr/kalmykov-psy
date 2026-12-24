CREATE TABLE IF NOT EXISTS "translation_review_comments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"reconciliation_id" bigint NOT NULL REFERENCES "translation_reconciliations"("id") ON DELETE CASCADE,
	"slot" integer NOT NULL CHECK ("slot" IN (1, 2)),
	"item_key" text NOT NULL,
	"body" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "translation_review_comments_thread_idx" ON "translation_review_comments" ("reconciliation_id", "item_key", "created_at");
--> statement-breakpoint
-- Перенос единственного комментария участника. Время добавления раньше не хранилось,
-- поэтому им становится время миграции (участник 1 на миллисекунду раньше участника 2,
-- чтобы порядок был устойчивым). Исходные поля translation_entries не меняются,
-- повторный запуск не создаёт дублей.
INSERT INTO "translation_review_comments" ("reconciliation_id", "slot", "item_key", "body", "created_at")
SELECT r."reconciliation_id", r."slot", e."item_key", e."comment",
	now() + r."slot" * interval '1 millisecond'
FROM "translation_reviewers" r
JOIN "translation_entries" e ON e."doc_id" = r."doc_id"
WHERE btrim(e."comment") <> ''
	AND NOT EXISTS (
		SELECT 1 FROM "translation_review_comments" c
		WHERE c."reconciliation_id" = r."reconciliation_id"
			AND c."slot" = r."slot"
			AND c."item_key" = e."item_key"
			AND c."body" = e."comment"
	)
ORDER BY r."reconciliation_id", r."slot", e."item_key";
