import { describe, expect, it } from 'vitest';
import { createAnswerActivationGuard } from './answerInteraction.js';

const pointer = (timeStamp: number, x = 40, y = 90, detail = 1) => ({
	timeStamp,
	clientX: x,
	clientY: y,
	detail
});

describe('questionnaire answer activation', () => {
	it('does not answer or submit a second step from the same double click', () => {
		const guard = createAnswerActivationGuard();
		expect(guard.accept(pointer(10), 1)).toBe(true);
		expect(guard.accept(pointer(80, 40, 90, 2), 2)).toBe(false);
		expect(guard.accept(pointer(120, 45, 93), 2)).toBe(false);
		expect(guard.accept(pointer(380), 2)).toBe(true);
	});

	it('accepts a quick selection elsewhere and allows choosing the saved value after Back', () => {
		const guard = createAnswerActivationGuard();
		expect(guard.accept(pointer(10), 1)).toBe(true);
		expect(guard.accept(pointer(80, 40, 180), 2)).toBe(true);
		guard.reset();
		expect(guard.accept(pointer(90, 40, 180), 1)).toBe(true);
	});

	it('does not treat a prior click on progress or another control as an answer', () => {
		const guard = createAnswerActivationGuard();
		expect(guard.accept(pointer(10, 40, 90, 2), 1)).toBe(true);
		expect(guard.accept(pointer(20, 40, 160, 2), 2)).toBe(true);
	});

	it('does not delay native keyboard or assistive technology activation', () => {
		const guard = createAnswerActivationGuard();
		expect(guard.accept(pointer(10), 1)).toBe(true);
		expect(guard.accept(pointer(20, 40, 90, 0), 2)).toBe(true);
	});
});
