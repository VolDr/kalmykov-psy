<script lang="ts">
	import { onMount, untrack } from 'svelte';
	import { page } from '$app/state';
	import { resolve } from '$app/paths';
	import { emptyParticipant } from '#lib/data/interview.js';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	let current = $state(untrack(() => data));
	let disconnected = $state(false);
	let denied = $state(false);
	const { items, scale } = $derived(current.questionnaire);
	const answers = $derived(
		Object.values(current.value.answers).filter((value) => value !== null).length
	);

	onMount(() => {
		let running = true;
		let pending: AbortController | undefined;
		let etag = '';
		const path = `${page.url.pathname.replace(/\/$/, '')}/state`;
		async function refresh() {
			if (!running || denied || pending || document.visibilityState === 'hidden') return;
			const controller = new AbortController();
			pending = controller;
			const timer = setTimeout(() => controller.abort(), 6500);
			try {
				const response = await fetch(path, {
					cache: 'no-store',
					signal: controller.signal,
					headers: etag ? { 'If-None-Match': etag } : {}
				});
				if (!running) return;
				if (response.status === 401 || response.status === 403 || response.status === 404) {
					denied = true;
					current.value = emptyParticipant();
					return;
				}
				if (response.status !== 304) {
					if (!response.ok) throw new Error('refresh');
					const snapshot: typeof data = await response.json();
					if (!running) return;
					current = snapshot;
					etag = response.headers.get('etag') ?? '';
				}
				disconnected = false;
			} catch {
				if (running) disconnected = true;
			} finally {
				clearTimeout(timer);
				pending = undefined;
			}
		}
		const offline = () => {
			disconnected = true;
		};
		const interval = setInterval(() => void refresh(), 2000);
		window.addEventListener('online', refresh);
		window.addEventListener('offline', offline);
		document.addEventListener('visibilitychange', refresh);
		void refresh();
		return () => {
			running = false;
			pending?.abort();
			clearInterval(interval);
			window.removeEventListener('online', refresh);
			window.removeEventListener('offline', offline);
			document.removeEventListener('visibilitychange', refresh);
		};
	});
</script>

<svelte:head><title>Наблюдение · MEAQ-30</title></svelte:head>
<section class="mx-auto max-w-3xl space-y-5 px-4 py-6">
	<a class="underline" href={resolve('/admin/translations/interviews')}>К списку интервью</a>
	{#if denied}
		<h1 class="text-2xl font-semibold">Ответы участника</h1>
		<p role="alert">Интервью недоступно: его удалили или доступ закрыт.</p>
	{:else}
		<h1 class="text-2xl font-semibold">Ответы участника № {current.number}</h1>
		<p role="status" class="rounded-md border p-3">
			{disconnected
				? 'Нет связи. Показаны последние полученные данные.'
				: 'Только просмотр. Обновляется автоматически.'}
		</p>
		{#if current.updatedAt}
			<p>
				Последнее сохранение: <time datetime={current.updatedAt}
					>{new Date(current.updatedAt).toLocaleTimeString('ru-RU', { timeZone: 'Europe/Moscow' })} МСК</time
				>
			</p>
		{/if}
		<p>Сохранено ответов: {answers} из 30.</p>
		<dl class="flex flex-wrap gap-5">
			<div>
				<dt class="font-semibold">Возраст</dt>
				<dd>{current.value.age || '—'}</dd>
			</div>
			<div>
				<dt class="font-semibold">Пол</dt>
				<dd>{current.value.gender || '—'}</dd>
			</div>
			<div>
				<dt class="font-semibold">Образование</dt>
				<dd>{current.value.education || '—'}</dd>
			</div>
		</dl>
		<ol class="divide-y border-y">
			{#each items as item, i (item)}
				{@const value = current.value.answers[String(i + 1)]}
				<li class="py-2" data-item={i + 1}>
					{i + 1}. {item}
					<strong class="block"
						>{value
							? `${value} — ${scale[value - 1]}`
							: value === null
								? 'Пропущено'
								: 'Нет ответа'}</strong
					>
				</li>
			{/each}
		</ol>
	{/if}
</section>
