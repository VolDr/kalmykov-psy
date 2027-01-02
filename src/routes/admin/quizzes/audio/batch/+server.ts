import { json } from '@sveltejs/kit';
import { z } from 'zod';
import { requireAuth } from '#lib/server/protected.js';
import { attachQuizAudio } from '#lib/server/game-quizzes.server.js';
import { loadAudio } from '#lib/server/quiz-audio.server.js';
import type { RequestHandler } from './$types';

const path = z.string().regex(/^\/quiz-audio\/[a-f0-9]{64}\.mp3$/);
const schema = z.object({
	id: z.number().int().positive(),
	title: z.string().min(1).max(120),
	changes: z
		.array(
			z.object({
				index: z.number().int().min(0).max(49),
				text: z.string().min(1),
				previous: z.string().nullable(),
				audio: path
			})
		)
		.min(1)
		.max(50)
});
export const POST: RequestHandler = async (event) => {
	requireAuth(event);
	const { request, url } = event;
	if (request.headers.get('origin') !== url.origin) return new Response(null, { status: 403 });
	if (request.headers.get('content-type') !== 'application/json')
		return new Response(null, { status: 415 });
	const parsed = schema.safeParse(await request.json().catch(() => null));
	if (!parsed.success) return json({ error: 'Некорректные данные озвучки' }, { status: 400 });
	for (const change of parsed.data.changes) {
		if (!(await loadAudio(change.audio.slice('/quiz-audio/'.length))))
			return json({ error: 'Запись не найдена на сервере' }, { status: 400 });
	}
	const saved = await attachQuizAudio(parsed.data);
	return saved
		? json({ ok: true })
		: json({ error: 'Квиз изменился. Обновите страницу и повторите импорт.' }, { status: 409 });
};
