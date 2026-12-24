<script lang="ts">
	import { onMount, untrack } from 'svelte';
	import { beforeNavigate } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import { interviewSaver } from '#lib/client/interview-saver.svelte.js';
	import { emptyProtocol, type Protocol } from '#lib/data/interview.js';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	let protocol = $state(untrack(() => data.value));
	let mounted = $state(false);
	let alternativesReady = $state(false);
	const items = $derived(data.participant.questionnaire.items);
	const codes = ['П', 'Н', 'И', 'У', 'З', 'Р'] as const;
	const saver = untrack(() =>
		interviewSaver<Protocol>(
			`${page.url.pathname.replace(/\/$/, '')}/save`,
			data.revision,
			(state) => {
				if (!saver.dirty) protocol = state.value;
			},
			() => {
				protocol = emptyProtocol();
				alternativesReady = false;
			}
		)
	);
	const disabled = $derived(!mounted || saver.stopped || !!saver.conflict);
	onMount(() => {
		mounted = true;
		return saver.mount();
	});
	beforeNavigate(({ willUnload, cancel }) => {
		if (
			saver.dirty &&
			!willUnload &&
			!confirm('Последние заметки ещё не сохранены. Уйти со страницы?')
		)
			cancel();
	});
	const save = () => saver.queue($state.snapshot(protocol));
	function editNote(key: string, field: 'during' | 'after', value: string) {
		protocol.notes[key] ??= { codes: [], during: '', after: '' };
		protocol.notes[key][field] = value;
	}
	function toggleCode(key: string, code: (typeof codes)[number], checked: boolean) {
		protocol.notes[key] ??= { codes: [], during: '', after: '' };
		const previous = protocol.notes[key].codes;
		protocol.notes[key].codes = checked
			? [...new Set([...previous, code])]
			: previous.filter((item) => item !== code);
		save();
	}
</script>

<svelte:head><title>Протокол интервьюера · MEAQ-30</title></svelte:head>

{#snippet memo(name: string, value: string | undefined, edit: (value: string) => void)}
	<label class="block min-w-0 space-y-1">
		<span class="font-medium">{name}</span>
		<textarea
			rows="3"
			maxlength="2000"
			class="block min-h-24 w-full min-w-0 resize-y rounded-lg border border-foreground/30 bg-background px-3 py-2 text-base text-foreground focus:border-primary focus:ring-2 focus:ring-primary/25"
			value={value ?? ''}
			oninput={(event) => {
				edit(event.currentTarget.value);
				save();
			}}
		></textarea>
	</label>
{/snippet}

<section class="mx-auto max-w-5xl space-y-5 px-4 py-6">
	<div class="flex flex-wrap gap-4">
		<a class="underline" href={resolve('/admin/translations/interviews')}>К списку интервью</a>
		{#if page.params.id}
			<a
				class="underline"
				target="_blank"
				rel="noreferrer"
				href={resolve('/admin/translations/interviews/[id]/live', { id: page.params.id })}
				>Открыть наблюдение отдельно</a
			>
		{/if}
	</div>
	{#if saver.stopped}
		<h1 class="text-2xl font-semibold">Протокол интервьюера</h1>
		<p role="alert" class="rounded-xl border border-border p-3">{saver.status}</p>
	{:else}
		<h1 class="text-2xl font-semibold">Протокол интервьюера · № {data.participant.number}</h1>
		<p>
			Только для интервьюера. Заметки не видны участнику и не меняют его ответы. Не записывайте
			имена, контакты и лишние личные подробности.
		</p>
		<fieldset {disabled} class="min-w-0 space-y-5">
			<div
				class="grid min-w-0 gap-3 rounded-xl border border-border p-3 sm:grid-cols-2 sm:p-4 lg:grid-cols-3"
			>
				<label class="grid min-w-0 gap-1"
					>Дата
					<input
						type="date"
						class="w-full min-w-0 rounded-lg border border-foreground/30 bg-background px-2.5 py-2 text-base text-foreground focus:border-primary focus:ring-2 focus:ring-primary/25"
						value={protocol.date}
						oninput={(event) => {
							protocol.date = event.currentTarget.value;
							save();
						}}
					/>
				</label>
				<label class="grid min-w-0 gap-1"
					>Формат
					<select
						class="w-full min-w-0 rounded-lg border border-foreground/30 bg-background px-2.5 py-2 text-base text-foreground focus:border-primary focus:ring-2 focus:ring-primary/25"
						value={protocol.mode}
						onchange={(event) => {
							protocol.mode = event.currentTarget.value as Protocol['mode'];
							save();
						}}
					>
						<option value="">Не отмечено</option><option value="online">Онлайн</option><option
							value="in-person">Очно</option
						>
					</select>
				</label>
				<label class="grid min-w-0 gap-1"
					>Заполнение анкеты, мин
					<input
						inputmode="numeric"
						maxlength="3"
						class="w-full min-w-0 rounded-lg border border-foreground/30 bg-background px-2.5 py-2 text-base text-foreground focus:border-primary focus:ring-2 focus:ring-primary/25"
						value={protocol.minutes}
						oninput={(event) => {
							protocol.minutes = event.currentTarget.value;
							save();
						}}
					/>
				</label>
				<label class="grid min-w-0 gap-1"
					>Начало
					<input
						type="time"
						class="w-full min-w-0 rounded-lg border border-foreground/30 bg-background px-2.5 py-2 text-base text-foreground focus:border-primary focus:ring-2 focus:ring-primary/25"
						value={protocol.started}
						oninput={(event) => {
							protocol.started = event.currentTarget.value;
							save();
						}}
					/>
				</label>
				<label class="grid min-w-0 gap-1"
					>Окончание
					<input
						type="time"
						class="w-full min-w-0 rounded-lg border border-foreground/30 bg-background px-2.5 py-2 text-base text-foreground focus:border-primary focus:ring-2 focus:ring-primary/25"
						value={protocol.ended}
						oninput={(event) => {
							protocol.ended = event.currentTarget.value;
							save();
						}}
					/>
				</label>
				<label class="grid min-w-0 gap-1"
					>Отдельное согласие на аудиозапись
					<select
						class="w-full min-w-0 rounded-lg border border-foreground/30 bg-background px-2.5 py-2 text-base text-foreground focus:border-primary focus:ring-2 focus:ring-primary/25"
						value={protocol.audio}
						onchange={(event) => {
							protocol.audio = event.currentTarget.value as Protocol['audio'];
							save();
						}}
					>
						<option value="">Не обсуждалось</option><option value="not-planned"
							>Не планируется</option
						>
						<option value="agreed">Получено отдельно</option><option value="not-agreed"
							>Не получено</option
						>
					</select>
				</label>
				<label class="flex items-center gap-2 sm:col-span-2 lg:col-span-3">
					<input
						type="checkbox"
						checked={protocol.participationConfirmed}
						onchange={(event) => {
							protocol.participationConfirmed = event.currentTarget.checked;
							save();
						}}
					/>
					Информированное согласие на участие получено
				</label>
			</div>
			<details class="rounded-xl border p-4">
				<summary class="cursor-pointer font-semibold">Сценарий интервью и наблюдение (v4)</summary>
				<p class="mt-3 whitespace-pre-line">{data.script}</p>
			</details>
			{@render memo(
				'Как участник понял инструкцию',
				protocol.instruction,
				(value) => (protocol.instruction = value)
			)}
			<h2 class="text-xl font-semibold">Наблюдения и уточнения по пунктам</h2>
			<p>
				Обязательные зонды: 7, 13 и 23. П — пауза, Н — неуверенность, И — изменение, У — просьба
				пояснить, З — трудно ответить, Р — расхождение.
			</p>
			{#each items as item, i (item)}
				{@const number = i + 1}
				{@const key = String(number)}
				{@const mandatoryKey =
					number === 7 ? '7' : number === 13 ? '13' : number === 23 ? '23' : null}
				<article
					class="min-w-0 rounded-xl border border-border bg-card p-3 sm:p-4"
					data-protocol-item={number}
				>
					<h3 class="font-semibold">
						{number}. {item}
						{mandatoryKey ? '· обязательный зонд' : ''}
					</h3>
					<div class="mt-3 space-y-3">
						<div class="flex flex-wrap gap-3">
							{#each codes as code (code)}
								<label class="flex items-center gap-1">
									<input
										type="checkbox"
										checked={protocol.notes[key]?.codes.includes(code)}
										onchange={(event) => toggleCode(key, code, event.currentTarget.checked)}
									/>
									{code}
								</label>
							{/each}
						</div>
						<div class="grid min-w-0 gap-4 lg:grid-cols-2">
							{@render memo(
								'При заполнении · слова и действия',
								protocol.notes[key]?.during,
								(value) => editNote(key, 'during', value)
							)}
							<div class="min-w-0 space-y-2">
								{#if mandatoryKey}
									{@render memo(
										'Самостоятельный пересказ исходного пункта',
										protocol.paraphrases[mandatoryKey],
										(value) => (protocol.paraphrases[mandatoryKey] = value)
									)}
								{/if}
								<p>{data.probes[i]}</p>
								{@render memo(
									'После заполнения · ответ на уточнение',
									protocol.notes[key]?.after,
									(value) => editNote(key, 'after', value)
								)}
							</div>
						</div>
					</div>
				</article>
			{/each}
			<details class="rounded-xl border p-4">
				<summary class="cursor-pointer font-semibold">Градации ответов и завершение</summary>
				<p class="my-3 whitespace-pre-line">{data.wrapup}</p>
				<div class="grid gap-3">
					{@render memo(
						'Конкретный пункт, выбранный и другой вариант, ход выбора',
						protocol.scaleDiscussion,
						(value) => (protocol.scaleDiscussion = value)
					)}
					{@render memo(
						'Немного согласен / Скорее согласен',
						protocol.adjacentPositive,
						(value) => (protocol.adjacentPositive = value)
					)}
					{@render memo(
						'Немного не согласен / Скорее не согласен',
						protocol.adjacentNegative,
						(value) => (protocol.adjacentNegative = value)
					)}
					{@render memo(
						'Крайние градации и трудности выбора',
						protocol.extremes,
						(value) => (protocol.extremes = value)
					)}
					{@render memo(
						'Заключительные замечания',
						protocol.closing,
						(value) => (protocol.closing = value)
					)}
				</div>
			</details>
			<section class="space-y-3 rounded-xl border p-4">
				<h2 class="text-xl font-semibold">Сравнение формулировок</h2>
				<label class="flex items-center gap-2"
					><input type="checkbox" bind:checked={alternativesReady} />
					Исходные формулировки уже пересказаны, шкала обсуждена</label
				>
				{#if alternativesReady}
					<p>Как вы понимаете эту фразу? Изменились ли смысл или ваш ответ?</p>
					<p>№7. {data.alternatives[7]}</p>
					{@render memo(
						'Реакция на альтернативу №7',
						protocol.alternative7,
						(value) => (protocol.alternative7 = value)
					)}
					<p>№13. {data.alternatives[13]}</p>
					{@render memo(
						'Реакция на альтернативу №13',
						protocol.alternative13,
						(value) => (protocol.alternative13 = value)
					)}
					<h3 class="font-semibold">№23 · {data.order.join(' → ')}. Предъявляйте по одному.</h3>
					{#each data.order as letter (letter)}
						{@const field = letter === 'А' ? 'alternativeA' : 'alternativeB'}
						<p>{letter}. «{data.alternatives[letter]}»</p>
						{@render memo(
							`Реакция на вариант ${letter}`,
							protocol[field],
							(value) => (protocol[field] = value)
						)}
					{/each}
					{@render memo(
						'Что понятнее и почему? Есть ли смысловые различия?',
						protocol.alternativePreference,
						(value) => (protocol.alternativePreference = value)
					)}
				{/if}
			</section>
		</fieldset>
		<aside
			class="sticky bottom-2 rounded-lg border border-border bg-card p-3 text-foreground shadow-sm"
		>
			<p role="status">{saver.status || 'Заметки сохраняются автоматически при наличии связи.'}</p>
			{#if saver.conflict}
				<button type="button" class="mr-3 underline" onclick={() => saver.resolveConflict(false)}
					>Показать сохранённую версию</button
				>
				<button type="button" class="underline" onclick={() => saver.resolveConflict(true)}
					>Сохранить мою версию</button
				>
			{/if}
		</aside>
	{/if}
</section>
