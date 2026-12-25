import { getProtocolAnswers } from '#lib/server/interview.server.js';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = async (event) => {
	const state = await getProtocolAnswers(event);
	const etag = `"r${state.revision}"`;
	return event.request.headers.get('if-none-match') === etag
		? new Response(null, { status: 304, headers: { ETag: etag } })
		: Response.json(state, { headers: { ETag: etag } });
};
