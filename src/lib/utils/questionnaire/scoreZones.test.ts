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

	it('keeps the active colour at the tip and never includes an unreached colour', () => {
		expect(zoneGradients(2.4, 5, bat).fill).toBe('#547753');
		const middle = zoneGradients(3, 5, bat);
		expect(middle.fill).toMatch(/#b46827 100%\)$/);
		expect(middle.fill).not.toContain('#a54d44');
		expect(zoneGradients(3.02, 5, bat).fill).toMatch(/#a54d44 100%\)$/);
	});

	it('anchors both ramps to the actual cutoffs instead of the length of the fill', () => {
		for (const value of [3.0, 3.02, 4.0, 5.0]) {
			const { width, fill } = zoneGradients(value, 5, bat);
			const stops = [...fill.matchAll(/([0-9.]+)%/g)].map(
				(match) => (Number(match[1]) * width) / 100
			);
			expect(stops.at(0)).toBe(0);
			expect(stops[1]).toBeCloseTo(36);
			expect(stops[2]).toBeCloseTo(38.5);
			if (value >= 3.02) {
				expect(stops[3]).toBeCloseTo(46.75);
				expect(stops[4]).toBeCloseTo(49.25);
			}
			expect(stops.at(-1)).toBeCloseTo(width);
		}
	});

	it('traverses a protective scale red → amber → green in threshold order', () => {
		const reverse = [
			{ from: 6, label: 'lower', tone: 'red' },
			{ from: 13, label: 'middle', tone: 'yellow' },
			{ from: 24, label: 'higher', tone: 'green' }
		] satisfies ScoreZone[];
		expect(zoneGradients(12, 30, reverse).fill).toBe('#a54d44');
		const middle = zoneGradients(20, 30, reverse).fill;
		expect(middle).toMatch(/#a54d44 0%.*#987225 100%/);
		expect(middle).not.toContain('#547753');
		const high = zoneGradients(24, 30, reverse).fill;
		expect(high).toMatch(/#a54d44 0%.*#987225.*#547753 100%/);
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
