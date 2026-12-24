ALTER TABLE "translation_experts" ADD COLUMN IF NOT EXISTS "admin_doc_id" bigint REFERENCES "translation_docs"("id") ON DELETE SET NULL;
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "translation_experts_admin_doc_key" ON "translation_experts" ("admin_doc_id");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "translation_expert_comments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"expert_id" bigint NOT NULL REFERENCES "translation_experts"("id") ON DELETE CASCADE,
	"slot" integer NOT NULL CHECK ("slot" IN (1, 2)),
	"item_key" text NOT NULL,
	"body" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "translation_expert_comments_thread_idx" ON "translation_expert_comments" ("expert_id", "item_key", "created_at");
--> statement-breakpoint
-- Preserve existing comments and proposed wording in the new discussion.
INSERT INTO "translation_expert_comments" ("expert_id", "slot", "item_key", "body", "created_at")
SELECT x."id", 2, e."item_key", e."comment", e."updated_at"
FROM "translation_experts" x JOIN "translation_entries" e ON e."doc_id" = x."doc_id"
WHERE btrim(e."comment") <> '' AND NOT EXISTS (
	SELECT 1 FROM "translation_expert_comments" c WHERE c."expert_id" = x."id" AND c."slot" = 2 AND c."item_key" = e."item_key" AND c."body" = e."comment"
);
--> statement-breakpoint
INSERT INTO "translation_expert_comments" ("expert_id", "slot", "item_key", "body", "created_at")
SELECT x."id", 2, regexp_replace(e."item_key", '/rewrite$', ''), 'Предложенная формулировка: ' || e."translation", e."updated_at"
FROM "translation_experts" x JOIN "translation_entries" e ON e."doc_id" = x."doc_id"
WHERE e."item_key" LIKE '%/rewrite' AND btrim(e."translation") <> '' AND NOT EXISTS (
	SELECT 1 FROM "translation_expert_comments" c WHERE c."expert_id" = x."id" AND c."slot" = 2 AND c."item_key" = regexp_replace(e."item_key", '/rewrite$', '') AND c."body" = 'Предложенная формулировка: ' || e."translation"
);
