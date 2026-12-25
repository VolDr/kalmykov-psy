import { resolve } from '$app/paths';
import { redirect } from '@sveltejs/kit';
import { checkProtocol } from '#lib/server/interview.server.js';
import type { RequestHandler } from './$types';

// An old bookmark is useful only to the same owner. No separate page or snapshot here.
export const GET: RequestHandler = async (event) => {
	await checkProtocol(event);
	redirect(307, resolve('/admin/translations/interviews/[id]/protocol', { id: event.params.id }));
};
