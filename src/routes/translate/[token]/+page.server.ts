import { error } from '@sveltejs/kit';
import { getDocByToken, getEntries, logVisit } from '#lib/server/translations.server.js';
import {
	backTranslationGuide,
	backTranslationTitle,
	getBackTranslationItems
} from '#lib/server/translation-back.server.js';
import { getReviewerReconciliation } from '#lib/server/translation-reconciliation.server.js';
import { publicReviewerReview } from '#lib/server/translation-review-public.server.js';
import {
	getExpertDiscussionContext,
	publicExpertDiscussion
} from '#lib/server/translation-expert-discussion.server.js';
import type { PageServerLoad } from './$types';
import { expertBriefing, expertPublicEntries, expertRepeatBriefing } from '#lib/data/translation-expert.js';

export const load: PageServerLoad = async ({ params, getClientAddress, request, setHeaders }) => {
	const doc = await getDocByToken(params.token);
	if (!doc || doc.kind === 'consensus') error(404, 'Страница не найдена');
	const backTranslation = doc.kind === 'backtranslation';
	const items = backTranslation ? await getBackTranslationItems(doc.id) : doc.items;
	if (!items) error(404, 'Страница не найдена');
	const reconciliation = doc.kind === 'review' ? await getReviewerReconciliation(doc.id) : null;
	if (doc.kind === 'review' && !reconciliation) error(404, 'Страница не найдена');
	const expert =
		doc.kind === 'expert' || doc.kind === 'expert-admin'
			? await getExpertDiscussionContext(doc.id)
			: null;
	if ((doc.kind === 'expert' || doc.kind === 'expert-admin') && !expert)
		error(404, 'Страница не найдена');

	setHeaders({ 'Cache-Control': 'private, no-store', 'X-Robots-Tag': 'noindex, nofollow' });
	await logVisit(doc.id, {
		ip: getClientAddress(),
		userAgent: request.headers.get('user-agent')?.slice(0, 300) ?? null
	});

	return {
		token: params.token,
		kind: doc.kind,
		discussion: expert ? await publicExpertDiscussion(expert, params.token) : null,
		reconciliation: reconciliation ? publicReviewerReview(reconciliation, params.token) : null,
		title: backTranslation ? backTranslationTitle : doc.kind === 'expert-admin' ? 'Экспертная оценка' : doc.title,
		items,
		guide: expert
			? (expert.repeat ? expertRepeatBriefing : expertBriefing)
			: backTranslation ? backTranslationGuide : doc.guide,
		entries: expert
			? expertPublicEntries(await getEntries(expert.expertDocId))
			: (reconciliation?.participants.find((p) => p.slot === reconciliation.slot)?.entries ??
				(await getEntries(doc.id)))
	};
};
