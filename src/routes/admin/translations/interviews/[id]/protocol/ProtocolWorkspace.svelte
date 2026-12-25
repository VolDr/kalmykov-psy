<script lang="ts">
	import { onMount, untrack } from 'svelte';
	import { beforeNavigate } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import { interviewSaver } from '#lib/client/interview-saver.svelte.js';
	import { emptyProtocol, type Participant, type Protocol } from '#lib/data/interview.js';
	import type { PageData } from './$types';

	let { data }: { data: PageData } = $props();
	let protocol = $state(untrack(() => data.value));
	let mounted = $state(false);
	// An interviewer returning to recorded comparisons should not see those notes disappear.
	let alternativesReady = $state(
		untrack(
			() =>
				!!(
					data.value.alternative7 ||
					data.value.alternative13 ||
					data.value.alternativeA ||
					data.value.alternativeB ||
					data.value.alternativePreference
				)
		)
	);
	const items = $derived(data.questionnaire.items);
	let answers = $state(untrack(() => data.answers));
	let answersStale = $state(false);
	const protocolPath = untrack(() => page.url.pathname.replace(/\/$/, ''));
	const codes = [
		['П', 'Долгая пауза'],
		['Н', 'Неуверенность'],
		['И', 'Изменение ответа'],
		['У', 'Просьба пояснить'],
		['З', 'Трудно ответить'],
		['Р', 'Расхождение']
	] as const;
	const saver = untrack(() =>
		interviewSaver<Protocol>(
			`${protocolPath}/save`,
			data.revision,
			(state, source) => {
				if (source === 'remote') protocol = state.value;
			},
			() => {
				protocol = emptyProtocol();
				alternativesReady = false;
				answers = {};
			}
		)
	);
	const disabled = $derived(!mounted || saver.stopped || !!saver.conflict);
	onMount(() => {
		mounted = true;
		// The same read checks existence, so there is no second availability poll.
		const unmountSaver = saver.mount({ pollAvailability: false });
		let active = true;
		let pending: AbortController | undefined;
		let etag = `"r${data.answerRevision}"`;
		async function refreshAnswers() {
			if (!active || saver.stopped || pending || document.hidden || !navigator.onLine) return;
			const controller = new AbortController();
			pending = controller;
			let timedOut = false;
			const timeout = setTimeout(() => {
				timedOut = true;
				controller.abort();
			}, 6500);
			try {
				const response = await fetch(`${protocolPath}/answers`, {
					cache: 'no-store',
					signal: controller.signal,
					headers: etag ? { 'If-None-Match': etag } : {}
				});
				if (!active || saver.stopped || controller.signal.aborted) return;
				if ([401, 403, 404, 410].includes(response.status)) return saver.stop();
				if (response.status !== 304) {
					if (!response.ok) throw new Error('answer snapshot unavailable');
					const snapshot: { answers: Participant['answers'] } = await response.json();
					if (!active || saver.stopped || controller.signal.aborted) return;
					answers = snapshot.answers;
					etag = response.headers.get('etag') ?? '';
				}
				answersStale = false;
			} catch {
				if (active && !saver.stopped && (!controller.signal.aborted || timedOut))
					answersStale = true;
			} finally {
				clearTimeout(timeout);
				pending = undefined;
			}
		}
		function offline() {
			answersStale = true;
			pending?.abort();
		}
		function onVisibility() {
			if (document.hidden) pending?.abort();
			else void refreshAnswers();
		}
		const interval = setInterval(() => void refreshAnswers(), 2000);
		window.addEventListener('online', refreshAnswers);
		window.addEventListener('offline', offline);
		document.addEventListener('visibilitychange', onVisibility);
		answersStale = !navigator.onLine;
		return () => {
			active = false;
			clearInterval(interval);
			pending?.abort();
			window.removeEventListener('online', refreshAnswers);
			window.removeEventListener('offline', offline);
			document.removeEventListener('visibilitychange', onVisibility);
			unmountSaver();
		};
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
	function toggleCode(key: string, code: (typeof codes)[number][0], checked: boolean) {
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
	</div>
	{#if saver.stopped}
		<h1 class="text-2xl font-semibold">Протокол интервьюера</h1>
		<p role="alert" class="rounded-xl border border-border p-3">{saver.status}</p>
	{:else}
		<h1 class="text-2xl font-semibold">Протокол интервьюера · № {data.number}</h1>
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
			<p>Обязательные зонды: 7, 13 и 23.</p>
			{#each items as item, i (i + 1)}
				{@const number = i + 1}
				{@const key = String(number)}
				{@const answer = answers[key]}
				{@const mandatoryKey =
					number === 7 ? '7' : number === 13 ? '13' : number === 23 ? '23' : null}
				<article
					class="min-w-0 rounded-xl border border-border bg-card p-3 sm:p-4"
					data-protocol-item={number}
				>
					<h3 class="font-semibold">{number}. {item}</h3>
					<p class="mt-1 text-sm text-muted-foreground" data-participant-answer>
						Ответ участника:
						<span class="font-medium text-foreground"
							>{answer === null
								? 'Пропущено'
								: answer === undefined
									? '—'
									: `${answer} — ${data.questionnaire.scale[answer - 1]}`}</span
						>
					</p>
					{#if data.issuedItemText[number] && typeof answer === 'number'}
						<details class="mt-1 text-xs text-muted-foreground" data-issued-wording>
							<summary class="w-fit cursor-pointer">Формулировка при выдаче ссылки</summary>
							<p class="mt-1">
								«{data.issuedItemText[number]}». Это исходный текст бланка, не запись того, что было
								предъявлено при ответе.
							</p>
						</details>
					{/if}
					<div class="mt-4 divide-y divide-border border-t border-border">
						<section class="grid min-w-0 gap-2 py-3 lg:grid-cols-[10rem_minmax(0,1fr)] lg:gap-4">
							<h4 class="font-semibold">При заполнении</h4>
							<div class="min-w-0 space-y-2">
								<div class="flex flex-wrap gap-x-3 gap-y-0.5" role="group" aria-label="Наблюдения">
									{#each codes as [code, label] (code)}
										<label
											class="inline-flex min-h-7 cursor-pointer items-center gap-1.5 text-[13px] leading-tight whitespace-nowrap sm:text-sm"
										>
											<input
												type="checkbox"
												class="shrink-0"
												checked={protocol.notes[key]?.codes.includes(code)}
												onchange={(event) => toggleCode(key, code, event.currentTarget.checked)}
											/>
											{label}
										</label>
									{/each}
								</div>
								{@render memo('Слова и действия', protocol.notes[key]?.during, (value) =>
									editNote(key, 'during', value)
								)}
							</div>
						</section>
						<section class="grid min-w-0 gap-2 pt-3 lg:grid-cols-[10rem_minmax(0,1fr)] lg:gap-4">
							<div>
								<h4 class="font-semibold">После заполнения</h4>
								{#if mandatoryKey}
									<span
										class="mt-1 inline-block rounded-md bg-muted px-2 py-0.5 text-xs font-medium"
										data-mandatory-probe>Обязательный зонд</span
									>
								{/if}
							</div>
							<div class="min-w-0 space-y-3">
								{#if mandatoryKey}
									{@render memo(
										'Самостоятельный пересказ исходного пункта',
										protocol.paraphrases[mandatoryKey],
										(value) => (protocol.paraphrases[mandatoryKey] = value)
									)}
								{/if}
								<div class="space-y-1">
									<p class="text-sm font-medium text-muted-foreground">Вопрос интервьюера</p>
									<p data-item-probe>{data.probes[i]}</p>
								</div>
								{@render memo('Ответ на уточнение', protocol.notes[key]?.after, (value) =>
									editNote(key, 'after', value)
								)}
							</div>
						</section>
					</div>
				</article>
			{/each}
			<section class="space-y-3 rounded-xl border border-border p-3 sm:p-4">
				<h2 class="text-xl font-semibold">Градации ответов</h2>
				<p>{data.closing.intro}</p>
				{#each ['scaleDiscussion', 'adjacentPositive', 'adjacentNegative', 'extremes'] as const as field (field)}
					<div class="space-y-2 border-t border-border pt-3" data-scale-prompt={field}>
						<p>{data.closing[field]}</p>
						{@render memo(
							field === 'scaleDiscussion'
								? 'Пункт, выбранный и другой вариант, ход выбора'
								: 'Ответ участника',
							protocol[field],
							(value) => (protocol[field] = value)
						)}
					</div>
				{/each}
			</section>
			<section class="space-y-3 rounded-xl border p-4">
				<h2 class="text-xl font-semibold">Сравнение формулировок</h2>
				<label class="flex items-center gap-2"
					><input type="checkbox" bind:checked={alternativesReady} />
					Исходные формулировки уже пересказаны, шкала обсуждена</label
				>
				{#if alternativesReady}
					<p>
						Предъявляйте альтернативы по одной и записывайте реакцию отдельно. Исходные ответы
						участника остаются без изменений.
					</p>
					<p data-alternative="7">№7. {data.alternatives[7]}</p>
					<p>{data.closing.alternatives}</p>
					{@render memo(
						'Реакция на альтернативу №7',
						protocol.alternative7,
						(value) => (protocol.alternative7 = value)
					)}
					<p data-alternative="13">№13. {data.alternatives[13]}</p>
					<p>{data.closing.alternatives}</p>
					{@render memo(
						'Реакция на альтернативу №13',
						protocol.alternative13,
						(value) => (protocol.alternative13 = value)
					)}
					<h3 class="font-semibold">№23 · {data.order.join(' → ')}. Предъявляйте по одному.</h3>
					{#each data.order as letter (letter)}
						{@const field = letter === 'А' ? 'alternativeA' : 'alternativeB'}
						<p data-alternative={letter}>{letter}. «{data.alternatives[letter]}»</p>
						<p>{data.closing.alternatives}</p>
						{@render memo(
							`Реакция на вариант ${letter}`,
							protocol[field],
							(value) => (protocol[field] = value)
						)}
					{/each}
					{@render memo(
						data.closing.preference,
						protocol.alternativePreference,
						(value) => (protocol.alternativePreference = value)
					)}
				{/if}
			</section>
			<section class="space-y-3 rounded-xl border border-border p-3 sm:p-4">
				<h2 class="text-xl font-semibold">Завершение</h2>
				{#each data.closing.closing as prompt (prompt)}<p data-closing-prompt>{prompt}</p>{/each}
				{@render memo(
					'Заключительные замечания',
					protocol.closing,
					(value) => (protocol.closing = value)
				)}
				<p>{data.closing.farewell}</p>
			</section>
		</fieldset>
		<aside
			class="rounded-lg border border-border bg-card p-3 text-foreground shadow-sm"
			class:sticky={!!saver.participantFeedback || !!saver.conflict || answersStale}
			class:bottom-2={!!saver.participantFeedback || !!saver.conflict || answersStale}
		>
			<p role="status">{saver.status || 'Заметки сохраняются автоматически при наличии связи.'}</p>
			{#if answersStale}<p role="status" class="mt-1 text-sm text-muted-foreground">
					Нет связи: показаны последние сохранённые ответы.
				</p>{/if}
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
