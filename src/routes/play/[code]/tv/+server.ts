import html from './screen.html?raw';
import type { RequestHandler } from './$types';

/** Специально без общего layout, аналитики, навигации и cookie игрока. */
export const GET: RequestHandler = () =>
	new Response(html, {
		headers: {
			'Content-Type': 'text/html; charset=utf-8',
			'Cache-Control': 'no-store',
			'Referrer-Policy': 'no-referrer',
			'X-Robots-Tag': 'noindex, nofollow',
			'Content-Security-Policy':
				"default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; img-src 'self' https:; base-uri 'none'; form-action 'none'; frame-ancestors 'self'"
		}
	});
