import { render } from 'svelte/server';
import { expect, it } from 'vitest';
import QuestionnaireAuthor from './QuestionnaireAuthor.svelte';

it.each(['bat4', 'bat12', 'bat23', 'ips', 'cpq', 'psi', 'gps9'] as const)(
	'links to relevant services for %s',
	(questionnaire) => {
		const { body } = render(QuestionnaireAuthor, { props: { questionnaire } });
		expect(body).toContain(
			questionnaire.startsWith('bat') ? 'href="/burnout"' : 'href="/procrastination"'
		);
		expect(body).toContain('href="/booking?acquaintance"');
		expect(body).toContain('href="/booking"');
	}
);
