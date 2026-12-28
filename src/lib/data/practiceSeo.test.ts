import { describe, expect, it } from 'vitest';
import { practiceJsonLd } from './practiceSeo.js';
import { navigationLinks, anchorLinks } from './navigation.js';

const home = 'https://kalmykov-psy.ru/';

describe('practice pages', () => {
	it.each(['home', 'burnout', 'it', 'procrastination'] as const)(
		'links %s to the same person and current prices',
		(kind) => {
			const url =
				home +
				{
					home: '',
					burnout: 'burnout',
					it: 'psychologist-for-it',
					procrastination: 'procrastination'
				}[kind];
			const graph = JSON.parse(practiceJsonLd(kind, url, { single: 4750, package: 15600 }))[
				'@graph'
			];
			const [page, person, service] = graph;
			expect(page.url).toBe(url);
			expect(person['@id']).toBe(home + '#person');
			expect(service.provider['@id']).toBe(person['@id']);
			expect(page.mainEntity['@id']).toBe(kind === 'home' ? person['@id'] : service['@id']);
			expect(service.offers).toMatchObject([
				{ price: 4750, priceCurrency: 'RUB', url: home + 'booking' },
				{ price: 15600, priceCurrency: 'RUB', url: home + 'booking?type=package' },
				{ price: 0, priceCurrency: 'RUB', url: home + 'booking?acquaintance' }
			]);
		}
	);

	it('keeps the burnout menu and its anchors on the same route', () => {
		expect(navigationLinks).toContainEqual({ label: 'Терапия выгорания', link: '/burnout' });
		for (const { link } of anchorLinks) expect(link).toMatch(/^\/burnout#\w+$/);
	});
});
