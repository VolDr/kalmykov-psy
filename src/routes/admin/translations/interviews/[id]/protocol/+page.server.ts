import { getProtocol } from '#lib/server/interview.server.js';
import {
	alternatives,
	mandatory,
	probes,
	script,
	wrapup
} from '#lib/server/interview-prompts.server.js';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async (event) => {
	const form = await getProtocol(event);
	return {
		...form,
		probes: probes[form.participant.form],
		alternatives,
		script,
		wrapup,
		mandatory,
		order: form.participant.number % 2 ? (['А', 'Б'] as const) : (['Б', 'А'] as const)
	};
};
