<script lang="ts">
	import { getContext } from 'svelte';
	import {
		answerInteractionContext,
		moveAnswerFocus,
		type ChooseAnswer
	} from '#lib/utils/questionnaire/answerInteraction.js';

	export type AssessmentOption = {
		label: string;
		value: number;
	};

	type Props = {
		id: string;
		text: string;
		options: AssessmentOption[];
		value?: number;
		onchange: (value: number) => void;
		disabled?: boolean;
		error?: boolean;
		hint?: string;
	};

	let {
		id,
		text,
		options,
		value,
		onchange,
		disabled = false,
		error = false,
		hint
	}: Props = $props();

	const chooseAnswer = getContext<ChooseAnswer | undefined>(answerInteractionContext);

	function choose(event: MouseEvent, value: number) {
		if (chooseAnswer) chooseAnswer(event, () => onchange(value));
		else onchange(value);
	}
</script>

<fieldset
	id={`question-${id}`}
	class="scroll-mt-24"
	aria-describedby={error ? `${id}-error` : undefined}
>
	<legend
		tabindex="-1"
		data-question-prompt
		class="mb-3 w-full text-[16px] leading-[1.45] font-semibold text-navy outline-none md:mb-4 md:text-[18px]"
	>
		{text}
	</legend>

	{#if hint}
		<p class="mb-3 text-[13px] leading-relaxed text-muted-foreground md:text-[14px]">
			{hint}
		</p>
	{/if}

	<div class="grid gap-2">
		{#each options as option}
			<button
				type="button"
				aria-pressed={value === option.value}
				data-question-answer={option.value}
				{disabled}
				onclick={(event) => choose(event, option.value)}
				onkeydown={moveAnswerFocus}
				class={`flex min-h-11 cursor-pointer items-center gap-3 rounded-xl border px-3.5 py-2.5 text-left text-[14px] leading-snug transition-[border-color,background-color,color] duration-200 ease-out-quart focus-visible:ring-2 focus-visible:ring-primary/35 focus-visible:ring-offset-2 md:min-h-12 md:px-4 md:py-3 md:text-[15px] ${
					value === option.value
						? 'border-primary text-primary-foreground'
						: 'border-border bg-background text-foreground/80 hover:border-primary/60 hover:bg-card'
				} ${disabled ? 'cursor-default opacity-70' : ''}`}
				style:background-color={value === option.value ? 'var(--primary)' : undefined}
			>
				<span
					class={`inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2 transition-[border-color,box-shadow] duration-200 group-data-[final-question]/question:hidden ${
						value === option.value ? 'border-primary-foreground' : 'border-foreground/35'
					}`}
					aria-hidden="true"
				>
					{#if value === option.value}
						<span class="h-2.5 w-2.5 rounded-full bg-primary-foreground"></span>
					{/if}
				</span>
				<span>{option.label}</span>
			</button>
		{/each}
	</div>

	{#if error}
		<p id={`${id}-error`} class="mt-3 text-[14px] font-medium text-red-700">
			Ответьте на этот вопрос
		</p>
	{/if}
</fieldset>
