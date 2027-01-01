import { normalizeCode, reportVoice, screenView } from '#lib/server/game-rooms.server.js';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = ({ params, request }) => {
	const auth = request.headers.get('authorization') ?? '';
	const view = screenView(
		normalizeCode(params.code),
		auth.startsWith('Bearer ') ? auth.slice(7) : null
	);
	return Response.json(view, {
		status: view ? 200 : 404,
		headers: {
			'Cache-Control': 'private, no-store',
			'Referrer-Policy': 'no-referrer',
			Vary: 'Authorization'
		}
	});
};

export const POST: RequestHandler = (event) => {
	const h = event.request.headers;
	const auth = h.get('authorization') ?? '';
	if (auth.startsWith('Bearer ')) {
		reportVoice(
			normalizeCode(event.params.code),
			auth.slice(7),
			h.get('x-tv-id') ?? '',
			h.get('x-voice') === 'on',
			h.get('x-voice-done')
		);
	}
	return GET(event);
};
