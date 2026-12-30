import { redirect } from '@sveltejs/kit';
import { listPublishedQuizzes } from '#lib/server/game-quizzes.server.js';
import { normalizeCode, roomExists } from '#lib/server/game-rooms.server.js';
import { createQuizRoom } from '#lib/server/create-quiz-room.server.js';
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

export const actions = { create: createQuizRoom(false) } satisfies Actions;
