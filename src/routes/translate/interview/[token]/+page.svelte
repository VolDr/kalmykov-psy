<script lang="ts">
	import { onMount, untrack } from 'svelte';
	import { page } from '$app/state';
	import { beforeNavigate } from '$app/navigation';
	import { interviewSaver } from '#lib/client/interview-saver.svelte.js';
	import { emptyParticipant, type Participant } from '#lib/data/interview.js';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	let participant = $state(untrack(() => data.value));
	let finished = $state(untrack(() => !!data.finishedAt));
	let mounted = $state(false);
	const saver = untrack(() =>
		interviewSaver<Participant>(
			`${page.url.pathname.replace(/\/$/, '')}/save`,
			data.revision,
			(state) => {
				if (!saver.dirty) participant = state.value;
				if (state.finishedAt) finished = true;
			},
			() => {
				participant = emptyParticipant();
			}
		)
	);
	const { items, scale, instructions } = $derived(data.questionnaire);
	const disabled = $derived(!mounted || finished || saver.stopped || !!saver.conflict);
	onMount(() => {
		mounted = true;
		return saver.mount();
	});
	beforeNavigate(({ willUnload, cancel }) => {
		if (
			saver.dirty &&
			!willUnload &&
			!confirm('Последние изменения ещё не сохранены. Уйти со страницы?')
		)
			cancel();
	});
	function setField(field: 'age' | 'gender' | 'education', value: string) {
		participant[field] = field === 'age' ? value.replace(/[^0-9]/g, '') : value;
		saver.queue($state.snapshot(participant));
	}
	function select(number: number, answer: number) {
		participant.answers[String(number)] = answer;
		saver.queue($state.snapshot(participant));
	}
</script>

<svelte:head><title>Когнитивное интервью · MEAQ-30</title></svelte:head>

<section
	lang="ru"
	class="mx-auto w-full max-w-3xl space-y-4 px-2 py-5 sm:space-y-6 sm:px-5 sm:py-8"
>
	<h1 class="text-2xl font-semibold sm:text-3xl">Когнитивное интервью · MEAQ-30</h1>
	{#if saver.stopped}
		<p role="alert" class="rounded-xl border border-border p-4">{saver.status}</p>
	{:else}
		<fieldset
			{disabled}
			class="grid min-w-0 gap-3 rounded-xl border border-border p-3 sm:grid-cols-3"
		>
			<legend class="px-2 font-semibold">О вас (необязательно)</legend>
			{#each [['age', 'Возраст'], ['gender', 'Пол'], ['education', 'Образование']] as [key, label] (key)}
				<label class="grid min-w-0 gap-1">
					{label}
					<input
						type="text"
						inputmode={key === 'age' ? 'numeric' : 'text'}
						maxlength={key === 'age' ? 3 : 120}
						value={participant[key as 'age' | 'gender' | 'education']}
						oninput={(event) => {
							const field = key as 'age' | 'gender' | 'education';
							setField(field, event.currentTarget.value);
							event.currentTarget.value = participant[field];
						}}
						class="w-full min-w-0 rounded-lg border border-border bg-background px-2.5 py-2 text-base text-foreground focus:border-primary focus:ring-2 focus:ring-primary/25"
					/>
				</label>
			{/each}
		</fieldset>
		{#if finished}<p class="text-sm text-muted-foreground">
				Ответы этой анкеты сохранены ранее.
			</p>{/if}
		<p class="font-medium">{instructions} Выберите один ответ в каждой строке.</p>
		{#each items as item, i (item)}
			{@const number = i + 1}
			<fieldset {disabled} class="min-w-0 space-y-2 border-b border-border pb-4">
				<legend class="pt-1 text-[15px] sm:text-base">{number}. {item}</legend>
				<div data-answer-row class="grid grid-cols-6 items-stretch gap-px sm:gap-1.5">
					{#each scale as label, n (label)}
						<label
							class="flex min-h-14 min-w-0 cursor-pointer items-center justify-center rounded-md border border-border bg-card px-px py-1.5 text-center text-[11px] leading-[1.15] text-foreground has-checked:border-primary has-checked:bg-primary/15 has-focus-visible:outline-2 has-focus-visible:outline-offset-1 has-focus-visible:outline-primary sm:px-1 sm:text-[13px]"
						>
							<input
								type="radio"
								name={`item-${number}`}
								value={n + 1}
								aria-label={`${n + 1} — ${label}`}
								class="sr-only"
								checked={participant.answers[String(number)] === n + 1}
								onchange={() => select(number, n + 1)}
							/>
							<span class="min-w-0 [overflow-wrap:anywhere] hyphens-auto"
								>{label
									.replace('Совершенно', 'Совер\u00adшенно')
									.replace('Полностью', 'Полно\u00adстью')}</span
							>
						</label>
					{/each}
				</div>
			</fieldset>
		{/each}
		<div
			aria-live="polite"
			class="sticky bottom-1 z-10 rounded-md bg-background/95 text-sm text-muted-foreground"
			class:p-2={!!saver.participantFeedback}
		>
			{saver.participantFeedback}
			{#if saver.conflict}
				<button type="button" class="mr-3 underline" onclick={() => saver.resolveConflict(false)}
					>Показать сохранённую версию</button
				>
				{#if !saver.conflict.finishedAt}
					<button type="button" class="underline" onclick={() => saver.resolveConflict(true)}
						>Оставить мою версию</button
					>
				{/if}
			{/if}
		</div>
	{/if}
</section>
