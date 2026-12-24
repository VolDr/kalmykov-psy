<script lang="ts">
	import { onMount, untrack } from 'svelte';
	import { page } from '$app/state';
	import { beforeNavigate } from '$app/navigation';
	import { interviewSaver } from '#lib/client/interview-saver.svelte.js';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	let participant = $state(untrack(() => data.value));
	let finished = $state(untrack(() => !!data.finishedAt));
	let mounted = $state(false);
	let appliedConsent = $state(untrack(() => data.value.consent));
	const saver = untrack(() =>
		interviewSaver<typeof participant>(
			`${page.url.pathname.replace(/\/$/, '')}/save`,
			data.revision,
			(state) => {
				if (!saver.dirty) participant = state.value;
				if (state.value.consent) appliedConsent = true;
				if (state.finishedAt) finished = true;
			}
		)
	);
	const { items, scale, instructions } = $derived(data.questionnaire);
	const disabled = $derived(
		!mounted || finished || saver.finishing || saver.stopped || !!saver.conflict
	);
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

	function save(final = false) {
		if (participant.consent) saver.queue($state.snapshot(participant), final);
	}
	function select(index: number, answer: number | null) {
		participant.answers[String(index)] = answer;
		save();
	}
</script>

<svelte:head><title>Когнитивное интервью · MEAQ-30</title></svelte:head>

<section class="mx-auto max-w-3xl space-y-5 px-4 py-8">
	<h1 class="text-3xl font-semibold">Когнитивное интервью · MEAQ-30</h1>
	<p>Участник № {data.number}</p>
	{#if finished}
		<p role="status" class="rounded-xl border p-5">Анкета отправлена. Спасибо за участие.</p>
	{:else}
		<p>
			Интервьюер видит сохранённые ответы во время заполнения. Любой вопрос можно пропустить. Личные
			подробности можно оставить при себе.
		</p>
		<label class="flex items-start gap-3 rounded-xl border p-4">
			<input
				type="checkbox"
				class="mt-1"
				checked={participant.consent}
				disabled={disabled || appliedConsent}
				onchange={(event) => {
					participant.consent = event.currentTarget.checked;
					if (participant.consent) appliedConsent = true;
					save();
				}}
			/>
			<span
				>Интервьюер объяснил, как будут использованы данные. Я согласен или согласна участвовать.</span
			>
		</label>
		{#if participant.consent}
			<fieldset {disabled} class="grid gap-3 rounded-xl border p-4 sm:grid-cols-3">
				<legend class="px-2 font-semibold">О вас (необязательно)</legend>
				<label class="grid gap-1"
					>Возраст
					<input
						type="text"
						inputmode="numeric"
						maxlength="3"
						value={participant.age}
						oninput={(event) => {
							participant.age = event.currentTarget.value;
							save();
						}}
						class="w-full rounded-md"
					/>
				</label>
				<label class="grid gap-1"
					>Пол
					<input
						type="text"
						maxlength="120"
						value={participant.gender}
						oninput={(event) => {
							participant.gender = event.currentTarget.value;
							save();
						}}
						class="w-full rounded-md"
					/>
				</label>
				<label class="grid gap-1"
					>Образование
					<input
						type="text"
						maxlength="120"
						value={participant.education}
						oninput={(event) => {
							participant.education = event.currentTarget.value;
							save();
						}}
						class="w-full rounded-md"
					/>
				</label>
			</fieldset>
			<p class="font-medium">{instructions} Выберите один ответ в каждой строке.</p>
			{#each [0, 10, 20] as offset (offset)}
				<section class="space-y-4 rounded-xl border p-4">
					<h2 class="text-xl font-semibold">Утверждения {offset + 1}–{offset + 10}</h2>
					<dl
						class="grid grid-cols-2 gap-2 rounded-lg bg-stone-100 p-3 text-sm text-stone-900 sm:grid-cols-3"
						aria-label="Шкала ответов"
					>
						{#each scale as label, i (label)}
							<div>
								<dt class="inline font-bold">{i + 1}</dt>
								<dd class="ml-1 inline">{label}</dd>
							</div>
						{/each}
					</dl>
					{#each items.slice(offset, offset + 10) as item, i (item)}
						{@const number = offset + i + 1}
						<fieldset {disabled} class="space-y-2 border-t pt-3">
							<legend class="pt-2">{number}. {item}</legend>
							<div class="flex flex-wrap gap-2">
								{#each scale as label, n (label)}
									<label
										class="inline-flex cursor-pointer items-center gap-1 rounded-md border px-2 py-2 has-checked:bg-stone-200 has-checked:text-stone-900"
									>
										<input
											type="radio"
											name={`item-${number}`}
											value={n + 1}
											aria-label={`${n + 1} — ${label}`}
											checked={participant.answers[String(number)] === n + 1}
											onchange={() => select(number, n + 1)}
										/>
										{n + 1}
									</label>
								{/each}
								<button
									type="button"
									class="rounded-md px-2 py-2 underline"
									onclick={() => select(number, null)}>Пропустить</button
								>
							</div>
							{#if participant.answers[String(number)] === null}<p class="text-sm">
									Пропущено
								</p>{/if}
						</fieldset>
					{/each}
				</section>
			{/each}
			<button
				type="button"
				class="rounded-lg bg-stone-900 px-4 py-3 text-white disabled:opacity-50"
				{disabled}
				onclick={() => save(true)}>Завершить и отправить</button
			>
		{/if}
	{/if}
	{#if !finished}
		<aside class="sticky bottom-2 rounded-lg border bg-white p-3 text-stone-900 shadow-sm">
			<p role="status">{saver.status || 'Ответы сохраняются автоматически при наличии связи.'}</p>
			{#if saver.conflict}
				<button type="button" class="mr-3 underline" onclick={() => saver.resolveConflict(false)}
					>Показать сохранённую версию</button
				>
				{#if !saver.conflict.finishedAt}
					<button type="button" class="underline" onclick={() => saver.resolveConflict(true)}
						>Сохранить мою версию</button
					>
				{/if}
			{/if}
		</aside>
	{/if}
</section>
