<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { TranslationItem } from '#lib/data/translation.js';
	import {
		isRatedItem,
		relevanceOptions,
		type ExpertAnswer,
		type ExpertField
	} from '#lib/data/translation-expert.js';

	let {
		item,
		scaleTitle,
		position,
		total,
		answer,
		heading = 'h2',
		discussion,
		readOnly = false,
		onchange
	}: {
		item: TranslationItem;
		/** Компонент, к которому относится пункт; null у инструкции и формата ответов */
		scaleTitle: string | null;
		position: number;
		total: number;
		answer: ExpertAnswer;
		heading?: 'h2' | 'h3';
		discussion?: Snippet;
		readOnly?: boolean;
		onchange: (field: ExpertField, value: string) => void;
	} = $props();

	const id = $derived(`expert-${item.key}`);
	const rated = $derived(isRatedItem(item));
	const choiceClass =
		'flex min-h-11 cursor-pointer items-center gap-2 rounded-xl bg-card p-5 text-sm text-foreground transition-colors duration-150 hover:bg-muted/70 has-[:checked]:bg-primary/10 has-[:checked]:ring-2 has-[:checked]:ring-primary has-[:checked]:ring-inset has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-primary';
	const radioClass =
		'size-4 shrink-0 appearance-none rounded-full border border-foreground/40 bg-card checked:border-[5px] checked:border-primary focus-visible:shadow-none! forced-colors:appearance-auto';
	const clarityOptions = [
		{ value: 'clear', label: 'Понятна' },
		{ value: 'unclear', label: 'Неясна' }
	] as const;
</script>

<article aria-labelledby={`${id}-heading`} class="space-y-6">
	<div>
		<div class="mb-3 flex items-baseline justify-between gap-4 text-sm text-muted-foreground">
			<svelte:element
				this={heading}
				id={`${id}-heading`}
				tabindex="-1"
				class="text-base font-semibold text-navy focus:outline-none"
			>
				{item.label}
			</svelte:element>
			<span class="tabular-nums">{position} из {total}</span>
		</div>
		{#if scaleTitle}
			<p class="mb-2 text-sm text-muted-foreground">Компонент: {scaleTitle}</p>
		{/if}
		<p
			lang="ru"
			class="rounded-xl bg-muted/50 px-5 py-4 leading-relaxed whitespace-pre-line text-foreground select-text"
		>
			{item.source}
		</p>
	</div>

	<fieldset class="space-y-3">
		<legend class="mb-2 text-sm font-medium text-foreground">Ясность формулировки</legend>
		<div class="grid gap-3 sm:grid-cols-2">
			{#each clarityOptions as option (option.value)}
				<label class={choiceClass}>
					<input
						type="radio"
						name={`${id}-clarity`}
						value={option.value}
						checked={answer.clarity === option.value}
						disabled={readOnly}
						onchange={() => onchange('clarity', option.value)}
						class={radioClass}
					/>
					{option.label}
				</label>
			{/each}
		</div>
	</fieldset>

	{#if rated}
		<fieldset class="space-y-3">
			<legend class="mb-2 text-sm font-medium text-foreground">
				Релевантность{scaleTitle ? ` компоненту «${scaleTitle}»` : ''}
			</legend>
			<div class="grid gap-3">
				{#each relevanceOptions as option (option.value)}
					<label class={choiceClass}>
						<input
							type="radio"
							name={`${id}-relevance`}
							value={option.value}
							checked={answer.relevance === option.value}
							disabled={readOnly}
							onchange={() => onchange('relevance', option.value)}
							class={radioClass}
						/>
						<span class="w-4 tabular-nums">{option.value}</span>
						<span>{option.label}</span>
					</label>
				{/each}
			</div>
		</fieldset>
	{/if}

	{#if discussion}<div><p class="mb-2 text-xs font-medium tracking-wide text-muted-foreground">комментарий</p>{@render discussion()}</div>{/if}
</article>
