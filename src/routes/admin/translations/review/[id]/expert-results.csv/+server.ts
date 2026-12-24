import { error } from '@sveltejs/kit';
import { buildExpertItems, expertResultsCsv } from '#lib/data/translation-expert.js';
import { reconciliationText } from '#lib/data/translation-reconciliation.js';
import { requireAuth } from '#lib/server/protected.js';
import { listExperts } from '#lib/server/translation-expert.server.js';
import { getAdminReconciliation } from '#lib/server/translation-reconciliation.server.js';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = async (event) => {
	requireAuth(event);
	const reviewId = Number(event.params.id);
	const sourceId = Number(event.url.searchParams.get('sourceId'));
	const [review, experts] = await Promise.all([
		getAdminReconciliation(sourceId, reviewId),
		listExperts(sourceId, reviewId)
	]);
	if (!review || !experts.length) error(404, 'Экспертная оценка не найдена');

	const [first, second] = review.participants;
	const currentItems = buildExpertItems(
		review.items,
		(key) =>
			reconciliationText(
				key,
				review.variantA,
				review.variantB,
				first?.entries ?? {},
				second?.entries ?? {},
				review.finalEntries
			).text
	);
	const adminName = review.participants.find(({ slot }) => slot === 1)?.profile.name;
	return new Response(`\uFEFF${expertResultsCsv(experts, currentItems, adminName)}`, {
		headers: {
			'Content-Type': 'text/csv; charset=utf-8',
			'Content-Disposition': `attachment; filename="ekspertnaya-otsenka-${reviewId}.csv"`,
			'Cache-Control': 'private, no-store'
		}
	});
};
