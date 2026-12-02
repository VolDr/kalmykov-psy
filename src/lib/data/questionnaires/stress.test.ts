import { describe, expect, it } from 'vitest';
import { scoreStressScale, stressScales, type StressScaleId } from './stress.js';

import { validateLicensedStressForm } from './stressItems.js';

const answers = (values: number[]) => Object.fromEntries(values.map((v, i) => ['q' + (i + 1), v]));

describe('Russian stress scale keys', () => {
	it('PSS-10 uses the correct selected Russian PSS-14 numbers and reversals', () => {
		expect(stressScales.pss10.numbers).toEqual([1,2,3,6,7,8,9,10,11,14]);
		expect(scoreStressScale('pss10', answers([4,4,4,0,0,4,0,0,4,4]))?.total).toBe(40);
		expect(scoreStressScale('pss10', answers([0,0,0,4,4,0,4,4,0,0]))?.total).toBe(0);
		expect(scoreStressScale('pss10', answers(Array(10).fill(0)))?.total).toBe(16);
	});
	it('BRS uses the published Russian sum', () => {
		expect(scoreStressScale('brs', answers([5,1,5,1,5,1]))?.total).toBe(30);
		expect(scoreStressScale('brs', answers([1,5,1,5,1,5]))?.total).toBe(6);
		expect(scoreStressScale('brs', answers([3,3,3,3,3,3]))?.total).toBe(18);
	});
	it('hardiness reverses 1–11 and uses three disjoint subscales', () => {
		const max = scoreStressScale('hardiness12', answers([...Array(11).fill(0),3]));
		expect(max?.total).toBe(36);
		expect(max?.subscales.map(s=>s.value)).toEqual([12,12,12]);
		expect(scoreStressScale('hardiness12', answers([...Array(11).fill(3),0]))?.total).toBe(0);
		const values = [0,1,2,0,1,2,0,1,2,0,1,3];
		expect(scoreStressScale('hardiness12', answers(values))?.subscales.map(s=>s.value)).toEqual([12,6,8]);
	});
	it('rejects missing, noninteger, out-of-range values for each scale', () => {
		for (const id of Object.keys(stressScales) as StressScaleId[]) {
			const s = stressScales[id];
			const valid = Array(s.numbers.length).fill(s.min);
			expect(scoreStressScale(id, answers(valid.slice(1)))).toBeNull();
			for (const v of [s.min-1,s.max+1,s.min+0.5,NaN]) {
				expect(scoreStressScale(id, answers([v,...valid.slice(1)]))).toBeNull();
			}
		}
	});
	it('hardiness screening boundaries are inclusive', () => {
		const at = (n: number) => scoreStressScale('hardiness12', answers(Array.from({length:12},(_,i)=>i===11? Math.max(0,Math.min(3,n-33)):3-Math.max(0,Math.min(3,n-i*3)))));
		expect(at(10)?.severity).toContain('Низкая');
		expect(at(11)?.severity).toContain('Сниженная');
		expect(at(17)?.severity).toContain('Сниженная');
		expect(at(18)?.severity).toContain('Выше порога');
	});
});


describe('licensed wording registry', () => {
	it('rejects missing permission, incomplete lists and wrong source ordering', () => {
		const valid = { permissionReference: 'test fixture only', instruction: 'Test instruction', items: stressScales.pss10.numbers.map(sourceNumber => ({ sourceNumber, text: 'Fixture ' + sourceNumber })) };
		expect(validateLicensedStressForm('pss10', valid)).toBe(valid);
		expect(validateLicensedStressForm('pss10', undefined)).toBeUndefined();
		expect(validateLicensedStressForm('pss10', { ...valid, permissionReference: '' })).toBeUndefined();
		expect(validateLicensedStressForm('pss10', { ...valid, items: valid.items.slice(1) })).toBeUndefined();
		expect(validateLicensedStressForm('pss10', { ...valid, items: [...valid.items].reverse() })).toBeUndefined();
	});
});
