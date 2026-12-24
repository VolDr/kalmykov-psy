import { and, asc, eq, inArray } from 'drizzle-orm';
import { db } from '../..';
import * as schema from '../../db/schema';
import { emptyTranslationEntry, type TranslationEntry } from '#lib/data/translation.js';
import { reconciliationText } from '#lib/data/translation-reconciliation.js';
import { getEntries, listEvents } from './translations.server';

const validId = (id: number) => Number.isSafeInteger(id) && id > 0;
export const backTranslationTitle = 'Обратный перевод';
export const backTranslationGuide = `Переведите на английский язык русскую инструкцию, утверждения и варианты ответа.

Переводите как можно точнее и ближе к русскому тексту, соблюдая нормы английского языка. Если русская формулировка кажется неточной, странной или неудачной, не улучшайте её, а переведите как есть и отметьте это в комментарии. Не ищите исходный английский опросник и не сверяйтесь с ним.

Если формулировка допускает несколько толкований или звучит неестественно, тоже укажите это в комментарии. Перевод и комментарии сохраняются автоматически; к пунктам можно возвращаться.`;

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];
type Review = typeof schema.translationReconciliations.$inferSelect;

/**
 * Итоговые русские формулировки раунда под блокировкой документов участников и итога:
 * пункт не может поменяться посреди снимка. Пустой итог — ошибка.
 */
export async function lockFinalItems(tx: Tx, sourceId: number, reviewId: number) {
	if (!validId(sourceId) || !validId(reviewId)) throw new Error('Согласование не найдено');
	const [review] = await tx.select().from(schema.translationReconciliations)
		.where(and(eq(schema.translationReconciliations.id, reviewId), eq(schema.translationReconciliations.sourceDocId, sourceId)))
		.for('update');
	if (!review) throw new Error('Согласование не найдено');
	const docIds = await finalDocumentIds(tx, review);
	// Shared with the versioned saver: an item cannot change halfway through the snapshot.
	await tx.select({ id: schema.translationDocs.id }).from(schema.translationDocs)
		.where(inArray(schema.translationDocs.id, docIds)).orderBy(asc(schema.translationDocs.id)).for('update');
	const items = await readFinalItems(tx, review, docIds);
	if (!items.length) throw new Error('В согласовании нет пунктов');
	for (const item of items) {
		if (!item.source.trim()) throw new Error(`Сначала заполните итоговую формулировку: ${item.label}`);
	}
	return { review, items };
}

async function finalDocumentIds(query: typeof db | Tx, review: Review) {
	const reviewers = await query.select({ docId: schema.translationReviewers.docId }).from(schema.translationReviewers)
		.where(eq(schema.translationReviewers.reconciliationId, review.id)).orderBy(asc(schema.translationReviewers.slot));
	return [review.finalDocId, ...reviewers.map((p) => p.docId)];
}

async function readFinalItems(query: typeof db | Tx, review: Review, docIds: number[]) {
	const rows = await query.select().from(schema.translationEntries).where(inArray(schema.translationEntries.docId, docIds));
	const entries = (docId?: number): Record<string, TranslationEntry> => Object.fromEntries(
		rows.filter((row) => row.docId === docId).map((row) => [row.itemKey, {
			...emptyTranslationEntry(), translation: row.translation, comment: row.comment,
			translationVersion: row.translationVersion, commentVersion: row.commentVersion
		}])
	);
	const [finalId, firstId, secondId] = docIds;
	const first = entries(firstId), second = entries(secondId), final = entries(finalId);
	return review.items.map((item) => {
		const { text } = reconciliationText(item.key, review.variantA, review.variantB, first, second, final);
		return { ...item, source: text };
	});
}

export async function getBackTranslationItems(docId: number) {
	const [row] = await db.select({ review: schema.translationReconciliations })
		.from(schema.translationBackTranslations)
		.innerJoin(schema.translationReconciliations, eq(schema.translationBackTranslations.reconciliationId, schema.translationReconciliations.id))
		.where(eq(schema.translationBackTranslations.docId, docId));
	if (!row) return null;
	return readFinalItems(db, row.review, await finalDocumentIds(db, row.review));
}

export async function createBackTranslation(sourceId: number, reviewId: number) {
	if (!validId(sourceId) || !validId(reviewId)) throw new Error('Согласование не найдено');
	return db.transaction(async (tx) => {
		const [locked] = await tx.select({ id: schema.translationReconciliations.id }).from(schema.translationReconciliations)
			.where(and(eq(schema.translationReconciliations.id, reviewId), eq(schema.translationReconciliations.sourceDocId, sourceId)))
			.for('update');
		if (!locked) throw new Error('Согласование не найдено');
		const [existing] = await tx.select().from(schema.translationBackTranslations)
			.where(eq(schema.translationBackTranslations.reconciliationId, reviewId));
		if (existing) return existing.docId;
		const { items } = await lockFinalItems(tx, sourceId, reviewId);
		const [doc] = await tx.insert(schema.translationDocs).values({
			token: Buffer.from(crypto.getRandomValues(new Uint8Array(16))).toString('hex'),
			kind: 'backtranslation', title: backTranslationTitle, items, guide: backTranslationGuide
		}).returning();
		await tx.insert(schema.translationBackTranslations).values({ reconciliationId: reviewId, docId: doc.id });
		return doc.id;
	});
}

export async function getBackTranslation(sourceId: number, reviewId: number) {
	if (!validId(sourceId) || !validId(reviewId)) return null;
	const [row] = await db.select({
		doc: { id: schema.translationDocs.id, token: schema.translationDocs.token, title: schema.translationDocs.title },
		review: schema.translationReconciliations
	}).from(schema.translationBackTranslations)
		.innerJoin(schema.translationReconciliations, eq(schema.translationBackTranslations.reconciliationId, schema.translationReconciliations.id))
		.innerJoin(schema.translationDocs, eq(schema.translationBackTranslations.docId, schema.translationDocs.id))
		.where(and(eq(schema.translationReconciliations.sourceDocId, sourceId), eq(schema.translationReconciliations.id, reviewId)));
	if (!row) return null;
	const { doc, review } = row;
	const [items, entries, events] = await Promise.all([
		finalDocumentIds(db, review).then((docIds) => readFinalItems(db, review, docIds)),
		getEntries(doc.id),
		listEvents(doc.id)
	]);
	return { ...doc, items, entries, events };
}

export async function regenerateBackTranslationToken(sourceId: number, reviewId: number) {
	const back = await getBackTranslation(sourceId, reviewId);
	if (!back) throw new Error('Обратный перевод не найден');
	const token = Buffer.from(crypto.getRandomValues(new Uint8Array(16))).toString('hex');
	await db.update(schema.translationDocs).set({ token }).where(eq(schema.translationDocs.id, back.id));
}
