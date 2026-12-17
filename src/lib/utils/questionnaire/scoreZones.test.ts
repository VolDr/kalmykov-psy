import { describe, expect, it } from 'vitest';
import { scoreZonesFromRanges, scoreZoneAppearance, type ScoreZone } from './scoreZones.js';

const bat = [
	{ from: 1, label: 'Зелёная зона', tone: 'green' },
	{ from: 2.59, label: 'Оранжевая зона', tone: 'orange' },
	{ from: 3.02, label: 'Красная зона', tone: 'red' }
] satisfies ScoreZone[];

describe('draw existing score zones', () => {
	it('keeps the real minimum, maximum, and exact upper track boundaries', () => {
		const minimum = scoreZoneAppearance(1, 5, bat, 'green');
		const middle = scoreZoneAppearance(3, 5, bat, 'orange');
		const maximum = scoreZoneAppearance(5, 5, bat, 'red');
		expect([minimum.width, middle.width, maximum.width]).toEqual([0, 50, 100]);
		expect(minimum.track).toBe(middle.track);
		expect(middle.track).toBe(maximum.track);
		expect(middle.track).toContain('#ddba97 39.75% 50.5%');
	});

	it.each([
		[2, 'green', '#547753'],
		[3, 'orange', '#b46827'],
		[4, 'red', '#a54d44']
	] as const)('uses one solid official colour at %s', (value, tone, expected) => {
		expect(scoreZoneAppearance(value, 5, bat, tone).fill).toBe(expected);
	});

	it('uses the classification supplied by the caller, including repeated red and neutral categories', () => {
		const zones = [
			{ from: 0, label: '1', tone: 'green' },
			{ from: 5, label: '2', tone: 'yellow' },
			{ from: 10, label: '3', tone: 'orange' },
			{ from: 15, label: '4', tone: 'red' },
			{ from: 20, label: '5', tone: 'red' }
		] satisfies ScoreZone[];
		expect(scoreZoneAppearance(19, 27, zones, 'red').fill).toBe('#a54d44');
		expect(scoreZoneAppearance(20, 27, zones, 'red').fill).toBe('#a54d44');
		const neutral = zones.slice(0, 3).map((band) => ({ ...band, tone: 'neutral' as const }));
		expect(scoreZoneAppearance(10, 36, neutral, 'neutral').fill).toBe('#776c5c');
	});

	it('honours the configured tone in either order, without deriving it from the filled width', () => {
		const reverse = [
			{ from: 6, label: '1', tone: 'red' },
			{ from: 13, label: '2', tone: 'yellow' },
			{ from: 24, label: '3', tone: 'green' }
		] satisfies ScoreZone[];
		expect(scoreZoneAppearance(7, 30, reverse, 'red').fill).toBe('#a54d44');
		expect(scoreZoneAppearance(13, 30, reverse, 'yellow').fill).toBe('#987225');
		expect(scoreZoneAppearance(24, 30, reverse, 'green').fill).toBe('#547753');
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
