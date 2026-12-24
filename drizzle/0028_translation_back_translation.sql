CREATE TABLE IF NOT EXISTS "translation_back_translations" (
	"reconciliation_id" bigint PRIMARY KEY REFERENCES "translation_reconciliations"("id") ON DELETE CASCADE,
	"doc_id" bigint NOT NULL REFERENCES "translation_docs"("id") ON DELETE CASCADE,
	CONSTRAINT "translation_back_translations_doc_key" UNIQUE ("doc_id")
);
