import { requireAuth } from '#lib/server/protected.js';
import { saveAudio, MAX_AUDIO_BYTES } from '#lib/server/quiz-audio.server.js';
import type { RequestHandler } from './$types';
export const POST: RequestHandler = async (event) => {
	requireAuth(event);
	const { request, url } = event;
	if (request.headers.get('origin') !== url.origin) return new Response(null, { status: 403 });
	const size = Number(request.headers.get('content-length'));
	if (!size || size > MAX_AUDIO_BYTES)
		return Response.json({ error: 'Выберите MP3 до 480 КБ' }, { status: 413 });
	const audio = await saveAudio(Buffer.from(await request.arrayBuffer()));
	return audio
		? Response.json({ audio })
		: Response.json(
				{ error: 'Не удалось прочитать MP3. Проверьте формат записи.' },
				{ status: 400 }
			);
};
