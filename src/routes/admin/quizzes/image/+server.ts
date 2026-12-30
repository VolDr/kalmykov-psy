import { requireAuth } from '#lib/server/protected.js';
import { saveImage, MAX_IMAGE_BYTES } from '#lib/server/quiz-image.server.js';
import type { RequestHandler } from './$types';
export const POST: RequestHandler = async (event) => {
	requireAuth(event);
	const { request, url } = event;
	if (request.headers.get('origin') !== url.origin) return new Response(null, { status: 403 });
	const size = Number(request.headers.get('content-length'));
	if (!size || size > MAX_IMAGE_BYTES)
		return Response.json({ error: 'Превышен размер файла после сжатия' }, { status: 413 });
	const image = await saveImage(Buffer.from(await request.arrayBuffer()));
	return image
		? Response.json({ image })
		: Response.json({ error: 'Не удалось прочитать изображение' }, { status: 400 });
};
