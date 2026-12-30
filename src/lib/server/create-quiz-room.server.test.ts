import { it, vi, expect } from 'vitest';
vi.mock('@sveltejs/kit', () => ({
	fail: (status: number, data: unknown) => ({ status, data }),
	redirect: (status: number, location: string) => {
		throw { status, location };
	}
}));
vi.mock('./game-quizzes.server.js', () => ({
	getPublishedQuiz: async () => ({ title: 'T', questions: [], timeLimit: 10 }),
	listPublishedQuizzes: async () => []
}));
let auth: { code: string; token: string };
vi.mock('./game-cookie.server.js', () => ({
	writePlayerToken: (_: unknown, code: string, token: string) => (auth = { code, token })
}));
import { actions as tv } from '../../routes/play/tv/+page.server';
import { actions as normal } from '../../routes/play/+page.server';
import { getRoomPreview } from './game-rooms.server';
import type { RequestEvent } from '@sveltejs/kit';
function event(name = '') {
	return {
		request: new Request('https://localhost/play', {
			method: 'POST',
			body: new URLSearchParams({ quizId: '1', presentation: 'tv', name })
		}),
		url: new URL('https://localhost'),
		getClientAddress: () => 'local'
	} as unknown as RequestEvent;
}
it('tv without name', async () => {
	await expect(tv.create(event())).rejects.toMatchObject({ status: 303 });
	expect(getRoomPreview(auth.code, auth.token)?.presentation).toBe(true);
});
it('ordinary form ignores tv flag', async () => {
	await expect(normal.create(event('A'))).rejects.toMatchObject({ status: 303 });
	expect(getRoomPreview(auth.code, auth.token)?.presentation).toBe(false);
});
it('ordinary name required', async () => {
	expect((await normal.create(event())).status).toBe(400);
});
