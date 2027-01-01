import { json } from '@sveltejs/kit';
import { requireAuth } from '#lib/server/protected.js';
import { importQuiz, parseQuizInput } from '#lib/server/game-quizzes.server.js';
import type { RequestHandler } from './$types';

export const POST: RequestHandler = async (event) => {
	requireAuth(event);
	if (event.request.headers.get('content-type') !== 'application/json')
		return json({ error: 'Ожидается JSON' }, { status: 415 });
	const parsed = parseQuizInput(await event.request.json().catch(() => null));
	if (!parsed.ok) return json({ error: parsed.error }, { status: 400 });
	return json({ created: await importQuiz(parsed.data) });
};
