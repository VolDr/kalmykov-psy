<script lang="ts">
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	let copy = $state('');
	const shareUrl = $derived(
		form?.issued
			? new URL(
					resolve('/translate/interview/[token]', { token: form.issued.token }),
					page.url.origin
				).href
			: ''
	);
	async function copyLink(link: string) {
		try {
			await navigator.clipboard.writeText(link);
			copy = 'Скопировано.';
		} catch {
			copy = 'Скопируйте адрес вручную.';
		}
	}
	const timestamp = (value: string) =>
		new Date(value).toLocaleString('ru-RU', { timeZone: 'Europe/Moscow' }) + ' МСК';
</script>

<svelte:head><title>Когнитивные интервью · MEAQ-30</title></svelte:head>

<section class="mx-auto max-w-5xl space-y-6 p-5">
	<a class="underline" href={resolve('/admin/translations')}>Переводы опросников</a>
	<h1 class="text-2xl font-semibold">Когнитивные интервью · MEAQ-30</h1>
	<p>
		Передавайте участнику только первую ссылку. Две другие открываются после входа в аккаунт,
		который создал интервью.
	</p>
	<form
		method="POST"
		action="?/create"
		class="flex flex-wrap items-end gap-3 rounded-xl border p-4"
	>
		<label class="grid gap-1"
			>Номер участника <input
				class="w-36 rounded-md"
				type="number"
				name="number"
				min="1"
				max="999999"
				required
			/></label
		>
		<label class="grid gap-1"
			>Бланк v4
			<select class="rounded-md" name="form"
				><option value="M">Мужской</option><option value="F">Женский</option></select
			>
		</label>
		<label class="grid gap-1"
			>Срок ссылки, дней <input
				class="w-28 rounded-md"
				type="number"
				name="days"
				min="1"
				max="30"
				value="7"
				required
			/></label
		>
		<button class="rounded-md bg-stone-900 px-4 py-2 text-white">Создать интервью</button>
	</form>
	{#if form?.error}<p role="alert">{form.error}</p>{/if}
	{#if form?.revoked}<p role="status">Ссылка участника отозвана.</p>{/if}
	{#if form?.issued}
		{@const id = form.issued.id}
		<section class="space-y-2 rounded-xl border p-4">
			<h2 class="text-lg font-semibold">Три ссылки</h2>
			<label class="block"
				>1. Анкета участника <input
					class="block w-full rounded-md font-mono text-sm"
					readonly
					value={shareUrl}
				/></label
			>
			<button type="button" class="rounded-md border px-3 py-1" onclick={() => copyLink(shareUrl)}
				>Скопировать ссылку участника</button
			>
			<a
				class="underline"
				href={resolve('/translate/interview/[token]', { token: form.issued.token })}
				data-sveltekit-reload
				target="_blank"
				rel="noreferrer">Открыть анкету</a
			>
			<p class="text-sm">
				Скопируйте сейчас. После ухода со страницы старый адрес больше не показывается. При
				необходимости можно выпустить новую ссылку, не теряя ответы.
			</p>
			<p role="status">{copy}</p>
			<p>
				<a class="underline" href={resolve('/admin/translations/interviews/[id]/protocol', { id })}
					>2. Заполнять протокол интервьюера</a
				>
			</p>
			<p>
				<a class="underline" href={resolve('/admin/translations/interviews/[id]/live', { id })}
					>3. Смотреть ответы в реальном времени</a
				>
			</p>
		</section>
	{/if}
	<h2 class="text-xl font-semibold">Мои интервью</h2>
	{#each data.interviews as interview (interview.id)}
		<article class="space-y-2 rounded-xl border p-4">
			<h3 class="font-medium">
				№ {interview.number} · {interview.form === 'M' ? 'мужской' : 'женский'} бланк
			</h3>
			<p class="text-sm">
				{interview.finishedAt ? 'Анкета отправлена.' : 'Анкета ещё не отправлена.'}
				{interview.revokedAt
					? 'Ссылка отозвана.'
					: `Ссылка действует до ${timestamp(interview.expiresAt)}.`}
			</p>
			<div class="flex flex-wrap gap-3">
				<a
					class="underline"
					href={resolve('/admin/translations/interviews/[id]/protocol', { id: interview.id })}
					>Протокол</a
				>
				<a
					class="underline"
					href={resolve('/admin/translations/interviews/[id]/live', { id: interview.id })}
					>Смотреть ответы</a
				>
				{#if !interview.finishedAt}
					<form method="POST" action="?/rotate" class="flex items-center gap-2">
						<input type="hidden" name="id" value={interview.id} />
						<label class="text-sm"
							>Дней <input
								class="w-20 rounded-md"
								type="number"
								name="days"
								min="1"
								max="30"
								value="7"
								required
							/></label
						>
						<button
							type="submit"
							class="underline"
							onclick={(event) => {
								if (!confirm('Старый адрес перестанет действовать. Выпустить новый?'))
									event.preventDefault();
							}}>Выпустить новую ссылку</button
						>
					</form>
				{/if}
				{#if !interview.revokedAt}
					<form method="POST" action="?/revoke">
						<input type="hidden" name="id" value={interview.id} />
						<button
							type="submit"
							class="underline"
							onclick={(event) => {
								if (!confirm('Отозвать ссылку участника?')) event.preventDefault();
							}}>Отозвать ссылку</button
						>
					</form>
				{/if}
			</div>
		</article>
	{:else}
		<p>Интервью ещё не создано.</p>
	{/each}
</section>
