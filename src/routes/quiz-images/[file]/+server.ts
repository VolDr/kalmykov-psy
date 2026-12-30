import { loadImage } from '#lib/server/quiz-image.server.js';
import type { RequestHandler } from './$types';
export const GET: RequestHandler = async ({ params }) => {
	const bytes = await loadImage(params.file);
	if (!bytes) return new Response(null, { status: 404 });
	return new Response(new Uint8Array(bytes), {
		headers: {
			'Content-Type': 'image/webp',
			'X-Content-Type-Options': 'nosniff',
			'Content-Security-Policy': "default-src 'none'; sandbox"
		}
	});
};
