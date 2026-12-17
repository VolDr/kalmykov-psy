import { describe, expect, it } from 'vitest';
import { scoreBarPosition } from './scoreBarPosition.js';

describe('scoreBarPosition', () => {
	it.each([
		[0, 40],
		[1, 5],
		[3, 18],
		[6, 30],
		[9, 45],
		[12, 48],
		[25, 125],
		[29, 145]
	])('draws the full attainable range %s–%s', (min, max) => {
		expect(scoreBarPosition(min, min, max)).toBe(0);
		expect(scoreBarPosition(max, min, max)).toBe(100);
		expect(scoreBarPosition((min + max) / 2, min, max)).toBe(50);
	});

	it('maps a threshold by the same range as the displayed score', () => {
		expect(scoreBarPosition(2.54, 1, 5)).toBeCloseTo(38.5);
		expect(scoreBarPosition(38, 9, 45)).toBeCloseTo(80.5555556);
		expect(scoreBarPosition(5, 0, 27)).toBeCloseTo(18.5185185);
	});

	it('clamps a drawing outside the range and avoids a zero-span division', () => {
		expect(scoreBarPosition(0, 1, 5)).toBe(0);
		expect(scoreBarPosition(6, 1, 5)).toBe(100);
		expect(scoreBarPosition(1, 1, 1)).toBe(0);
	});
});
