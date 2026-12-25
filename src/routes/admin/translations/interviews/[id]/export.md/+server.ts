import type { RequestHandler } from './$types';
import { getInterviewExport } from '#lib/server/interview.server.js';
import { renderInterviewMarkdown } from '#lib/server/interview-markdown.server.js';

export const GET: RequestHandler = async (event) => {
	const saved = await getInterviewExport(event);
	return new Response(renderInterviewMarkdown(saved), {
		headers: {
			'Content-Type': 'text/markdown; charset=utf-8',
			'Content-Disposition': `attachment; filename="MEAQ-30-interview-${saved.number}.md"`,
			'Cache-Control': 'private, no-store',
			'X-Content-Type-Options': 'nosniff'
		}
	});
};
