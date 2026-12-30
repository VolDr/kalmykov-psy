import { loadAudio } from '#lib/server/quiz-audio.server.js';
import type { RequestHandler } from './$types';
export const GET: RequestHandler = async ({ params, request }) => {
	const bytes = await loadAudio(params.file);
	if (!bytes) return new Response(null, { status: 404 });
	const headers = new Headers({
		'Content-Type': 'audio/mpeg',
		'X-Content-Type-Options': 'nosniff',
		'Cache-Control': 'public,max-age=31536000,immutable',
		'Accept-Ranges': 'bytes'
	});
	const range = request.headers.get('range');
	if (!range) return new Response(new Uint8Array(bytes), { headers });
	const m = /^bytes=(\d*)-(\d*)$/.exec(range);
	const start = m?.[1] ? Number(m[1]) : Math.max(0, bytes.length - Number(m?.[2]));
	const end = m?.[1] && m[2] ? Math.min(bytes.length - 1, Number(m[2])) : bytes.length - 1;
	if (!m || start > end)
		return new Response(null, {
			status: 416,
			headers: { 'Content-Range': 'bytes */' + bytes.length }
		});
	headers.set('Content-Range', `bytes ${start}-${end}/${bytes.length}`);
	return new Response(new Uint8Array(bytes.subarray(start, end + 1)), { status: 206, headers });
};
