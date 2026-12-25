import { getProtocol } from '#lib/server/interview.server.js';
import {
	alternatives,
	mandatory,
	probes,
	script,
	closingPrompts
} from '#lib/server/interview-prompts.server.js';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async (event) => {
	const form = await getProtocol(event);
	return {
		...form,
		probes: probes[form.form],
		alternatives,
		script,
		closing: closingPrompts(form.form),
		mandatory,
		order: form.number % 2 ? (['А', 'Б'] as const) : (['Б', 'А'] as const)
	};
};
