import { error } from '@sveltejs/kit';
import { reconciliationResultsCsv, translationResultsCsv } from '#lib/data/translation-csv.js';
import { requireAuth } from '#lib/server/protected.js';
import { getBackTranslation } from '#lib/server/translation-back.server.js';
import { getAdminReconciliation } from '#lib/server/translation-reconciliation.server.js';
import { getEntries, listDocs } from '#lib/server/translations.server.js';
import type { RequestHandler } from './$types';

function downloadCsv(filename: string, csv: string) {
	return new Response(`\uFEFF${csv}`, {
		headers: {
			'Content-Type': 'text/csv; charset=utf-8',
			'Content-Disposition': `attachment; filename="${filename}"`,
			'Cache-Control': 'private, no-store'
		}
	});
}

export const GET: RequestHandler = async (event) => {
	requireAuth(event);
	const params = event.url.searchParams;
	const sourceId = Number(params.get('sourceId'));
	if (!Number.isSafeInteger(sourceId) || sourceId < 1) error(404, 'Перевод не найден');
	const stage = params.get('stage');
	if (stage === 'forward') {
		const [doc] = await listDocs(sourceId);
		if (!doc) error(404, 'Прямой перевод не найден');
		const entries = await getEntries(doc.id);
		return downloadCsv(
			`pryamoy-perevod-${doc.id}.csv`,
			translationResultsCsv(doc.items, entries, stage)
		);
	}

	const reviewId = Number(params.get('reviewId'));
	if (stage === 'back') {
		const back = await getBackTranslation(sourceId, reviewId);
		if (!back) error(404, 'Обратный перевод не найден');
		return downloadCsv(
			`obratnyj-perevod-${reviewId}.csv`,
			translationResultsCsv(back.items, back.entries, stage)
		);
	}
	if (stage === 'review') {
		const review = await getAdminReconciliation(sourceId, reviewId);
		if (!review) error(404, 'Согласование не найдено');
		return downloadCsv(`soglasovanie-${review.id}.csv`, reconciliationResultsCsv(review));
	}
	error(404, 'Этап перевода не найден');
};
