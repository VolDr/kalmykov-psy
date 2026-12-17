import { describe, expect, it } from 'vitest';
import { answersBefore, createAnswerActivationGuard } from './answerInteraction.js';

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

describe('answersBefore', () => {
	it('clears the target and everything after it, retaining ordered prior answers including zero', () => {
		const answers = { q4: 2, q3: 1, q2: 2, q1: 0, impact: 3 };
		expect(answersBefore(answers, ['q1', 'q2', 'q3', 'q4'], 2)).toEqual({ q1: 0, q2: 2 });
		expect(answers).toEqual({ q4: 2, q3: 1, q2: 2, q1: 0, impact: 3 });
	});

	it('preserves no answers when returning to the first question or optional intro', () => {
		for (const target of [0, -1]) {
			expect(answersBefore({ q1: 1, q2: 3 }, ['q1', 'q2'], target)).toEqual({});
		}
	});

	it('does not make up earlier answers for skipped questions or preserve an inactive branch', () => {
		const answers = { first: 1, third: 2, staleImpact: 3 };
		expect(answersBefore(answers, ['first', 'second', 'third'], 2)).toEqual({ first: 1 });
	});
});
