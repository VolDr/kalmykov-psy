import { fail } from '@sveltejs/kit';
import {
	createInterview,
	deleteInterview,
	getAdminInterviews,
	replaceInterviewToken,
	revokeInterviewToken
} from '#lib/server/interview.server.js';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async (event) => ({
	interviews: await getAdminInterviews(event)
});
const bounded = (raw: FormDataEntryValue | null, max: number) => {
	const number = Number(raw);
	return Number.isInteger(number) && number >= 1 && number <= max ? number : null;
};
export const actions: Actions = {
	create: async (event) => {
		const data = await event.request.formData();
		const number = bounded(data.get('number'), 999999),
			days = bounded(data.get('days'), 30);
		const form = data.get('form');
		if (!number || !days || (form !== 'M' && form !== 'F'))
			return fail(400, { error: 'Укажите номер, версию бланка и срок ссылки от 1 до 30 дней.' });
		return {
			issued: await createInterview(event, {
				number,
				form,
				days,
				participationConfirmed: data.get('participationConfirmed') === 'yes'
			})
		};
	},
	rotate: async (event) => {
		const data = await event.request.formData();
		const days = bounded(data.get('days'), 30);
		if (!days) return fail(400, { error: 'Укажите срок ссылки от 1 до 30 дней.' });
		return { issued: await replaceInterviewToken(event, String(data.get('id') ?? ''), days) };
	},
	revoke: async (event) => {
		const data = await event.request.formData();
		await revokeInterviewToken(event, String(data.get('id') ?? ''));
		return { revoked: true };
	},
	delete: async (event) => {
		const data = await event.request.formData();
		if (data.get('confirmDelete') !== 'yes')
			return fail(400, { error: 'Подтвердите удаление интервью.' });
		await deleteInterview(event, String(data.get('id') ?? ''));
		return { deleted: true };
	}
};
