import { fail, redirect, type RequestEvent } from '@sveltejs/kit';
import { getPublishedQuiz } from './game-quizzes.server.js';
import { createRoom, isCreateLimited } from './game-rooms.server.js';
import { writePlayerToken } from './game-cookie.server.js';

export function createQuizRoom(presentation: boolean) {
	return async ({ request, cookies, url, getClientAddress }: RequestEvent) => {
		const form = await request.formData();
		const quizId = Number(form.get('quizId'));
		const name = presentation ? 'ТВ-экран' : String(form.get('name') ?? '');

		const quiz = Number.isInteger(quizId) ? await getPublishedQuiz(quizId) : null;
		if (!quiz) return fail(404, { error: 'Викторина не найдена', quizId });
		if (isCreateLimited(getClientAddress())) {
			return fail(429, { error: 'Слишком много комнат подряд, попробуйте через час', quizId });
		}

		const room = createRoom(quiz, name, presentation);
		if (!room.ok) return fail(400, { error: room.error, quizId });

		writePlayerToken(cookies, room.code, room.token, url.protocol === 'https:');
		redirect(303, `/play/${room.code}`);
	};
}
