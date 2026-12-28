import { render } from 'svelte/server';
import { expect, it } from 'vitest';
import QuestionnaireAuthor from './QuestionnaireAuthor.svelte';

it.each(['bat4', 'bat12', 'bat23', 'ips'])('links to relevant services for %s', (questionnaire) => {
	const { body } = render(QuestionnaireAuthor, { props: { questionnaire } });
	expect(body.includes('href="/burnout"')).toBe(questionnaire.startsWith('bat'));
	expect(body).toContain('href="/booking?acquaintance"');
	expect(body).toContain('href="/booking"');
});
