import { fail, redirect } from '@sveltejs/kit';
import { getPublishedQuiz, listPublishedQuizzes } from '#lib/server/game-quizzes.server.js';
import {
	createRoom,
	isCreateLimited,
	normalizeCode,
	roomExists
} from '#lib/server/game-rooms.server.js';
import { writePlayerToken } from '#lib/server/game-cookie.server.js';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ url }) => {
	const raw = url.searchParams.get('code');
	if (raw !== null) {
		const code = normalizeCode(raw);
		if (/^[A-HJ-NP-Z2-9]{5}$/.test(code) && roomExists(code)) redirect(303, `/play/${code}`);
	}
	return {
		quizzes: await listPublishedQuizzes(),
		joinError: raw !== null ? 'Комната не найдена. Проверьте код.' : null
	};
};

export const actions: Actions = {
	create: async ({ request, cookies, url, getClientAddress }) => {
		const form = await request.formData();
		const quizId = Number(form.get('quizId'));
		const name = String(form.get('name') ?? '');

		const quiz = Number.isInteger(quizId) ? await getPublishedQuiz(quizId) : null;
		if (!quiz) return fail(404, { error: 'Викторина не найдена', quizId });
		if (isCreateLimited(getClientAddress())) {
			return fail(429, { error: 'Слишком много комнат подряд, попробуйте через час', quizId });
		}

		const room = createRoom(quiz, name, form.get('presentation') === 'tv');
		if (!room.ok) return fail(400, { error: room.error, quizId });

		writePlayerToken(cookies, room.code, room.token, url.protocol === 'https:');
		redirect(303, `/play/${room.code}`);
	}
};
