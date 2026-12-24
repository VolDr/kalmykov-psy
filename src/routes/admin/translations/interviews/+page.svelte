<script lang="ts">
	import { tick } from 'svelte';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	let copy = $state('');
	let deletion = $state<{ id: string; number: number }>();
	let dialog: HTMLDialogElement | undefined = $state();
	async function confirmDeletion(item: { id: string; number: number }) {
		deletion = item;
		await tick();
		dialog?.showModal();
		dialog?.querySelector<HTMLButtonElement>('[data-cancel-delete]')?.focus();
	}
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
		<label class="flex w-full items-start gap-2 text-sm">
			<input type="checkbox" class="mt-1" name="participationConfirmed" value="yes" />
			Информированное согласие на участие уже получено. Если нет, отметьте его позже в протоколе.
		</label>
		<button class="rounded-md bg-stone-900 px-4 py-2 text-white">Создать интервью</button>
	</form>
	{#if form?.error}<p role="alert">{form.error}</p>{/if}
	{#if form?.revoked}<p role="status">Ссылка участника отозвана.</p>{/if}
	{#if form?.deleted}<p role="status">Интервью и его данные удалены.</p>{/if}
	{#if form?.issued}
		{@const id = form.issued.id}
		<section class="space-y-2 rounded-xl border p-4">
			<h2 class="text-lg font-semibold">Три ссылки</h2>
			<label class="block"
				>1. Анкета участника <input
					class="block w-full min-w-0 rounded-md border border-border bg-background px-2.5 py-2 font-mono text-sm"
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
				{interview.participationConfirmed
					? 'Согласие отмечено.'
					: 'Согласие не отмечено. Отметьте его в протоколе перед заполнением.'}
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
				<button
					type="button"
					class="font-medium text-destructive underline"
					onclick={() => confirmDeletion(interview)}>Удалить ссылку и данные</button
				>
			</div>
		</article>
	{:else}
		<p>Интервью ещё не создано.</p>
	{/each}
	<dialog
		bind:this={dialog}
		class="m-auto w-[calc(100%-2rem)] max-w-md rounded-xl border border-border bg-card p-5 text-foreground shadow-xl backdrop:bg-black/50"
		aria-labelledby="delete-interview-title"
		aria-describedby="delete-interview-description"
		onclose={() => {
			deletion = undefined;
		}}
	>
		{#if deletion}
			<h2 id="delete-interview-title" class="text-lg font-semibold">
				Удалить интервью № {deletion.number}?
			</h2>
			<p id="delete-interview-description" class="mt-2">
				Все ссылки этой сессии, ответы, демографические данные и заметки интервьюера будут удалены
				без возможности восстановления. Другие интервью останутся.
			</p>
			<div class="mt-4 flex flex-wrap justify-end gap-2">
				<button
					type="button"
					data-cancel-delete
					class="rounded-lg border border-border px-3 py-2"
					onclick={() => dialog?.close()}>Отмена</button
				>
				<form method="POST" action="?/delete">
					<input type="hidden" name="id" value={deletion.id} />
					<button
						type="submit"
						name="confirmDelete"
						value="yes"
						class="rounded-lg bg-destructive px-3 py-2 font-semibold text-white"
						>Удалить безвозвратно</button
					>
				</form>
			</div>
		{/if}
	</dialog>
</section>
