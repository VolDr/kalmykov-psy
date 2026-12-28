import { expect, it } from 'vitest';
import { consultations } from './consultations.js';
import { sessionFaq, sessionFaqJsonLd } from './sessionFaq.js';

it('keeps the consultation topics and their FAQ markup distinct', () => {
	const questions = new Set(sessionFaq.map(({ q }) => q));
	for (const topic of Object.values(consultations)) {
		expect(topic.situations).toHaveLength(3);
		expect(topic.problems).toHaveLength(4);
		expect(topic.faq).toHaveLength(6);
		const schema = JSON.parse(sessionFaqJsonLd(topic.faq));
		expect(schema.mainEntity).toEqual(
			topic.faq.map(({ q, a }) => ({
				'@type': 'Question',
				name: q,
				acceptedAnswer: { '@type': 'Answer', text: a }
			}))
		);
		for (const { q } of topic.faq) {
			expect(questions.has(q)).toBe(false);
			questions.add(q);
		}
	}
});
