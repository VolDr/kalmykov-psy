import { describe, expect, it } from 'vitest';
import { scoreZonesFromRanges, zoneGradients, type ScoreZone } from './scoreZones.js';

const bat = [
	{ from: 1, label: 'Зелёная зона', tone: 'green' },
	{ from: 2.59, label: 'Оранжевая зона', tone: 'orange' },
	{ from: 3.02, label: 'Красная зона', tone: 'red' }
] satisfies ScoreZone[];

describe('draw existing score zones', () => {
	it('uses the real minimum and starts the next zone at its existing cutoff', () => {
		expect(zoneGradients(1, 5, bat).width).toBe(0);
		expect(zoneGradients(5, 5, bat).width).toBe(100);
		expect(zoneGradients(2.58, 5, bat).active).toBe(0);
		expect(zoneGradients(2.59, 5, bat).active).toBe(1);
		expect(zoneGradients(3.0, 5, bat).width).toBe(50);
		expect(zoneGradients(3.02, 5, bat).active).toBe(2);
		expect(zoneGradients(3.0, 5, bat).track).toContain('50.5%');
	});

	it('ends at the attained colour, not at unvisited colours', () => {
		expect(zoneGradients(2.4, 5, bat).fill).toBe('#547753');
		expect(zoneGradients(3, 5, bat).fill).toBe(
			'linear-gradient(to right, #547753 0%, #a65e41 100%)'
		);
		expect(zoneGradients(3.02, 5, bat).fill).toMatch(/#a54d44 100%/);
	});

	it('does not force a new hue for additional levels or a green-to-red gradient on a neutral scale', () => {
		const phq = [
			{ from: 0, label: '1', tone: 'green' },
			{ from: 5, label: '2', tone: 'yellow' },
			{ from: 10, label: '3', tone: 'orange' },
			{ from: 15, label: '4', tone: 'red' },
			{ from: 20, label: '5', tone: 'red' }
		] satisfies ScoreZone[];
		expect(zoneGradients(19, 27, phq).active).toBe(3);
		expect(zoneGradients(20, 27, phq).active).toBe(4);
		expect(zoneGradients(20, 27, phq).fill).toMatch(/#a54d44.*#94433f 100%/);
		const neutral = phq.slice(0, 3).map((band) => ({ ...band, tone: 'neutral' as const }));
		expect(zoneGradients(18, 36, neutral).fill).toBe('#776c5c');
	});

	it('keeps the meaning and ordering of ranges passed from legacy config', () => {
		expect(
			scoreZonesFromRanges([
				{ min: 1, severity: 'First', color: 'red' },
				{ min: 3.81, severity: 'Last', color: 'green' }
			])
		).toEqual([
			{ from: 1, label: 'First', tone: 'red' },
			{ from: 3.81, label: 'Last', tone: 'green' }
		]);
	});
});
