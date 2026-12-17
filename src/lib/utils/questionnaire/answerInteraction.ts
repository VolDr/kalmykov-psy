export const answerInteractionContext = Symbol('questionnaire-answer-interaction');

export type ChooseAnswer = (event: MouseEvent, saveAnswer: () => void) => void;

type Activation = Pick<MouseEvent, 'detail' | 'timeStamp' | 'clientX' | 'clientY'>;

export function createAnswerActivationGuard() {
	let previous: { step: number; time: number; x: number; y: number } | undefined;

	return {
		accept(event: Activation, step: number): boolean {
			// A keyboard or assistive-technology activation has no pointer click count.
			if (event.detail === 0) {
				previous = undefined;
				return true;
			}

			const elapsed = previous ? event.timeStamp - previous.time : Infinity;
			// A new question can occupy the same position while a double tap is in flight.
			if (
				previous &&
				(previous.step !== step || event.detail > 1) &&
				elapsed >= 0 &&
				elapsed < 350 &&
				Math.hypot(event.clientX - previous.x, event.clientY - previous.y) <= 10
			)
				return false;

			previous = { step, time: event.timeStamp, x: event.clientX, y: event.clientY };
			return true;
		},
		reset() {
			previous = undefined;
		}
	};
}

export function preventRepeatedActivation(event: KeyboardEvent): boolean {
	if (!event.repeat || (event.key !== 'Enter' && event.key !== ' ')) return false;
	event.preventDefault();
	return true;
}

export function moveAnswerFocus(event: KeyboardEvent) {
	if (preventRepeatedActivation(event)) return;

	const { key } = event;
	if (!['ArrowDown', 'ArrowUp', 'ArrowRight', 'ArrowLeft', 'Home', 'End'].includes(key)) return;
	const button = event.currentTarget as HTMLButtonElement;
	const options = Array.from(
		button.parentElement?.querySelectorAll<HTMLButtonElement>(
			'button[data-question-answer]:enabled'
		) ?? []
	);
	const index = options.indexOf(button);
	if (index < 0) return;

	event.preventDefault();
	const delta = key === 'ArrowDown' || key === 'ArrowRight' ? 1 : -1;
	const next =
		key === 'Home'
			? 0
			: key === 'End'
				? options.length - 1
				: (index + delta + options.length) % options.length;
	options[next]?.focus();
}

/** Keep only committed answers to questions before a backward navigation target. */
export function answersBefore(
	answers: Readonly<Record<string, number>>,
	questionOrder: readonly string[],
	targetStep: number
): Record<string, number> {
	const retained: Record<string, number> = {};
	for (const id of questionOrder.slice(0, Math.max(0, targetStep))) {
		if (answers[id] !== undefined) retained[id] = answers[id];
	}
	return retained;
}
