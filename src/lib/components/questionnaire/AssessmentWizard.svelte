<script lang="ts">
	import { setContext, tick, type Snippet } from 'svelte';
	import {
		answerInteractionContext,
		createAnswerActivationGuard,
		preventRepeatedActivation,
		type ChooseAnswer
	} from '#lib/utils/questionnaire/answerInteraction.js';
	import Button from '#lib/components/ui/Button.svelte';

	type Props = {
		step: number;
		total: number;
		children: Snippet;
		instruction?: string;
		stepLabel?: string;
		canGoBack?: boolean;
		canGoNext?: boolean;
		onback?: () => void;
		onnext: () => void;
		nextLabel?: string;
		canSkipFinalAnswer?: boolean;
		onskipfinal?: () => void;
		notice?: Snippet;
	};

	let {
		step,
		total,
		children,
		instruction,
		stepLabel = 'Вопрос',
		canGoBack = false,
		canGoNext = false,
		onback,
		onnext,
		nextLabel = 'Показать результат',
		canSkipFinalAnswer = false,
		onskipfinal,
		notice
	}: Props = $props();

	const progress = $derived(Math.min(100, Math.max(0, (step / Math.max(total, 1)) * 100)));
	let section = $state<HTMLElement>();
	let previousStep: number | undefined;
	let answerPending = false;
	let reviewStep = $state<number | null>(null);
	const reviewing = $derived(reviewStep === step && step >= total && canGoNext);
	const activation = createAnswerActivationGuard();

	function showReview() {
		reviewStep = step;
		void tick().then(() => {
			if (reviewing) {
				section?.querySelector<HTMLButtonElement>('[data-questionnaire-submit] button')
					?.focus();
			}
		});
	}

	const chooseAnswer: ChooseAnswer = (event, saveAnswer) => {
		const answeredStep = step;
		if (answerPending || reviewing || !activation.accept(event, answeredStep)) return;

		answerPending = true;
		saveAnswer();
		// PHQ-9 can add or remove its optional follow-up after the answer.
		void tick().then(() => {
			answerPending = false;
			if (!section?.isConnected || step !== answeredStep || !canGoNext) return;
			if (step < total) onnext();
			else showReview();
		});
	};
	setContext(answerInteractionContext, chooseAnswer);

	function goBack() {
		activation.reset();
		if (reviewing) {
			reviewStep = null;
			void tick().then(() =>
				section?.querySelector<HTMLElement>('[data-question-prompt]')?.focus({ preventScroll: true })
			);
		} else {
			onback?.();
		}
	}

	function skipLastAnswer(event: MouseEvent) {
		if (answerPending || reviewing || !canSkipFinalAnswer || !activation.accept(event, step)) return;
		onskipfinal?.();
		showReview();
	}

	function submitResult(event: MouseEvent) {
		// Treat review as a different activation target even when it replaces an answer under a tap.
		if (!answerPending && reviewing && activation.accept(event, step + 1)) onnext();
	}

	$effect(() => {
		const activeStep = step;
		const fromStep = previousStep;
		previousStep = activeStep;
		if (fromStep === undefined || activeStep === fromStep) return;

		void tick().then(() => {
			if (!section?.isConnected || activeStep !== step) return;
			section.querySelector<HTMLElement>('[data-question-prompt]')?.focus({ preventScroll: true });
			// Keep Back under the pointer while the user is stepping backwards.
			if (activeStep > fromStep) section.scrollIntoView({
				behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches
					? 'instant'
					: 'smooth',
				block: 'start'
			});
		});
	});
</script>

<section
	bind:this={section}
	class="group/question flex scroll-mt-[72px] flex-col pt-0 pb-4 md:scroll-mt-[96px] md:pt-0 md:pb-6"
	data-final-question={step >= total ? '' : undefined}
	aria-label={`${stepLabel} ${step} из ${total}`}
>
	<div class="mb-3 md:mb-5">
		<div
			class="mb-1.5 grid min-h-11 grid-cols-[1fr_auto_1fr] items-center gap-2 text-[12px] font-semibold text-foreground/55 md:text-[13px]"
		>
			{#if canGoBack || reviewing}
				<button
					type="button"
					onclick={goBack}
					class="col-start-1 row-start-1 inline-flex min-h-11 min-w-11 items-center gap-1.5 justify-self-start rounded-lg px-2 text-foreground/75 hover:bg-card focus-visible:ring-2 focus-visible:ring-primary/45"
				>
					<span class="icon-[lucide--arrow-left] size-4" aria-hidden="true"></span>
					Назад
				</button>
			{/if}
			<span class="col-start-2 row-start-1">{stepLabel} {step} из {total}</span>
			<span class="col-start-3 row-start-1 justify-self-end">{Math.round(progress)}%</span>
		</div>
		<div
			class="h-1.5 w-full overflow-hidden rounded-full bg-border"
			role="progressbar"
			aria-valuemin="0"
			aria-valuemax="100"
			aria-valuenow={Math.round(progress)}
		>
			<div
				class="h-full rounded-full bg-primary transition-[width] duration-300 ease-out-quart"
				style={`width: ${progress}%`}
			></div>
		</div>
	</div>

	{#if instruction && !reviewing}
		<p class="mb-3 text-[13px] leading-snug font-medium text-foreground/60 md:mb-4 md:text-[14px]">
			{instruction}
		</p>
	{/if}

	<div
		class="rounded-2xl border border-border bg-[#fdfcf9] p-4 shadow-[0_10px_30px_rgba(43,42,78,0.05)] md:p-7"
	>
		{#if !reviewing}
			{@render children()}
			{#if step >= total && canSkipFinalAnswer}
				<button
					type="button"
					onclick={skipLastAnswer}
					class="mt-3 min-h-11 rounded-lg px-3 text-sm font-medium text-navy underline underline-offset-2 hover:bg-card focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-navy"
				>
					Пропустить
				</button>
			{/if}
		{/if}

		{@render notice?.()}

		{#if reviewing}
			<div
				class="sticky bottom-0 z-10 -mx-4 mt-4 -mb-4 flex rounded-b-2xl border-t border-border bg-[#fdfcf9] px-4 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))] md:static md:mx-0 md:mt-6 md:mb-0 md:rounded-none md:border-0 md:bg-transparent md:p-0"
				data-questionnaire-submit
			>
				<Button
					type="button"
					onclick={submitResult}
					onkeydown={preventRepeatedActivation}
					class="flex-1 justify-center"
				>
					{nextLabel}
				</Button>
			</div>
		{/if}
	</div>
</section>
