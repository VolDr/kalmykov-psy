import { fail, redirect } from '@sveltejs/kit';
import { requireAuth } from '#lib/server/protected.js';
import {
	getEntries,
	listDocs,
	listEvents,
	regenerateToken
} from '#lib/server/translations.server.js';
import type { Actions, PageServerLoad } from './$types';
import {
	createReconciliation,
	getAdminReconciliation,
	listReconciliations,
	regenerateReviewerToken,
	updateReviewerProfile
} from '#lib/server/translation-reconciliation.server.js';
import preparedSecondTranslation from '#lib/data/translation-second.md?raw';
import {
	createBackTranslation,
	getBackTranslation,
	regenerateBackTranslationToken
} from '#lib/server/translation-back.server.js';
import {
	createExpertLink,
	createExpertRepeatLink,
	deleteExpertLink,
	createExpertAdminLink,
	listExperts,
	regenerateExpertToken,
	renameExpert
} from '#lib/server/translation-expert.server.js';

/** Ошибки проверки (обычный Error) показываем в форме, остальные пробрасываем. */
async function attempt<T>(run: () => Promise<T>) {
	try {
		return { ok: true as const, value: await run() };
	} catch (error) {
		if (error instanceof Error && error.constructor === Error)
			return { ok: false as const, failure: fail(400, { error: error.message }) };
		throw error;
	}
}

export const load: PageServerLoad = async (event) => {
	requireAuth(event);
	const docs = await listDocs();
	const requested = Number(event.url.searchParams.get('id'));
	const doc = docs.find((d) => d.id === requested) ?? docs[0];
	if (!doc) return { docs: [], doc: null };

	const [entries, reconciliations] = await Promise.all([
		getEntries(doc.id),
		listReconciliations(doc.id)
	]);
	const reviewId = Number(event.url.searchParams.get('review'));
	const selectedId =
		reconciliations.find((review) => review.id === reviewId)?.id ?? reconciliations[0]?.id;
	const [reconciliation, backTranslation, experts] = await Promise.all([
		selectedId ? getAdminReconciliation(doc.id, selectedId) : null,
		selectedId ? getBackTranslation(doc.id, selectedId) : null,
		selectedId ? listExperts(doc.id, selectedId) : []
	]);
	const logDocuments = [
		{ id: doc.id, title: 'Прямой перевод', items: doc.items },
		...(backTranslation ? [{ id: backTranslation.id, title: 'Обратный перевод', items: backTranslation.items }] : []),
		...experts.flatMap((expert) => {
			const title = `Экспертная оценка №${expert.id} · ${expert.name}`;
			return [
				{ id: expert.docId, title, items: expert.items, expert: true },
				...(expert.adminDocId ? [{
					id: expert.adminDocId, title: `${title} (админ)`, items: expert.items, expert: true
				}] : [])
			];
		})
	];
	return {
		reconciliations,
		reconciliation,
		backTranslation,
		experts,
		origin: event.url.origin,
		preparedSecondTranslation,
		docs: docs.map(({ id, title }) => ({ id, title })),
		doc: {
			id: doc.id,
			title: doc.title,
			items: doc.items,
			token: doc.token,
			link: `${event.url.origin}/translate/${doc.token}`
		},
		entries,
		logDocuments,
		events: await listEvents(logDocuments.map(({ id }) => id))
	};
};

export const actions: Actions = {
	expertAdminLink: async (event) => {
		requireAuth(event);
		const form = await event.request.formData();
		const result = await attempt(() =>
			createExpertAdminLink(
				Number(form.get('sourceId')),
				Number(form.get('reviewId')),
				Number(form.get('expertId'))
			)
		);
		return result.ok ? { expertAdminLinkCreated: true } : result.failure;
	},
	createExpert: async (event) => {
		requireAuth(event);
		const form = await event.request.formData();
		const result = await attempt(() =>
			createExpertLink(
				Number(form.get('sourceId')),
				Number(form.get('reviewId')),
				String(form.get('expertName') ?? '')
			)
		);
		return result.ok ? { expertCreated: result.value } : result.failure;
	},
	repeatExpert: async (event) => {
		requireAuth(event);
		const form = await event.request.formData();
		const result = await attempt(() =>
			createExpertRepeatLink(
				Number(form.get('sourceId')),
				Number(form.get('reviewId')),
				Number(form.get('personId'))
			)
		);
		return result.ok ? { expertCreated: result.value } : result.failure;
	},
	deleteExpert: async (event) => {
		requireAuth(event);
		const form = await event.request.formData();
		const result = await attempt(() =>
			deleteExpertLink(
				Number(form.get('sourceId')),
				Number(form.get('reviewId')),
				Number(form.get('expertId'))
			)
		);
		return result.ok ? { expertDeleted: true } : result.failure;
	},
	renameExpert: async (event) => {
		requireAuth(event);
		const form = await event.request.formData();
		const result = await attempt(() =>
			renameExpert(
				Number(form.get('sourceId')),
				Number(form.get('reviewId')),
				Number(form.get('expertId')),
				String(form.get('expertName') ?? '')
			)
		);
		return result.ok ? { expertRenamed: true } : result.failure;
	},
	regenerateExpert: async (event) => {
		requireAuth(event);
		const form = await event.request.formData();
		const result = await attempt(() =>
			regenerateExpertToken(
				Number(form.get('sourceId')),
				Number(form.get('reviewId')),
				Number(form.get('expertId'))
			)
		);
		return result.ok ? { expertLinkRegenerated: true } : result.failure;
	},
	createBackTranslation: async (event) => {
		requireAuth(event);
		const form = await event.request.formData();
		try {
			await createBackTranslation(Number(form.get('sourceId')), Number(form.get('reviewId')));
		} catch (error) {
			if (error instanceof Error && error.constructor === Error)
				return fail(400, { error: error.message });
			throw error;
		}
		return { backTranslationCreated: true };
	},
	regenerateBackTranslation: async (event) => {
		requireAuth(event);
		const form = await event.request.formData();
		try {
			await regenerateBackTranslationToken(
				Number(form.get('sourceId')),
				Number(form.get('reviewId'))
			);
		} catch (error) {
			if (error instanceof Error && error.constructor === Error)
				return fail(400, { error: error.message });
			throw error;
		}
		return { backTranslationLinkRegenerated: true };
	},
	createReconciliation: async (event) => {
		requireAuth(event);
		const form = await event.request.formData();
		const id = Number(form.get('sourceId'));
		if (!Number.isSafeInteger(id) || id < 1) return fail(400, { error: 'Документ не найден' });
		let reviewId: number;
		try {
			const file = form.get('secondFile');
			if (file instanceof File && file.size > 512_000)
				throw new Error('Файл перевода больше 500 КБ');
			const text =
				file instanceof File && file.size
					? await file.text()
					: String(form.get('secondText') ?? '');
			reviewId = await createReconciliation(
				id,
				text,
				String(form.get('title') ?? 'Согласование перевода')
			);
		} catch (error) {
			if (error instanceof Error && error.constructor === Error)
				return fail(400, { error: error.message });
			throw error;
		}
		redirect(303, `/admin/translations?id=${id}&review=${reviewId}`);
	},
	profile: async (event) => {
		requireAuth(event);
		const form = await event.request.formData();
		try {
			await updateReviewerProfile(
				Number(form.get('sourceId')),
				Number(form.get('reviewId')),
				Number(form.get('slot')),
				{ name: String(form.get('profileName') ?? ''), avatar: String(form.get('avatar') ?? '') }
			);
		} catch (error) {
			if (error instanceof Error && error.constructor === Error)
				return fail(400, { error: error.message });
			throw error;
		}
		return { profileSaved: true };
	},
	regenerateReviewer: async (event) => {
		requireAuth(event);
		const form = await event.request.formData();
		try {
			await regenerateReviewerToken(
				Number(form.get('sourceId')),
				Number(form.get('reviewId')),
				Number(form.get('slot'))
			);
		} catch (error) {
			if (error instanceof Error && error.constructor === Error)
				return fail(400, { error: error.message });
			throw error;
		}
		return { linkRegenerated: true };
	},
	regenerate: async (event) => {
		requireAuth(event);
		const id = Number((await event.request.formData()).get('id'));
		if (!Number.isInteger(id)) return fail(400, { error: 'Документ не найден' });
		await regenerateToken(id);
		redirect(303, `/admin/translations?id=${id}`);
	}
};
