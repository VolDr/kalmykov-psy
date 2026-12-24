<script lang="ts">
	import { enhance } from '$app/forms';
	import { resolve } from '$app/paths';
	import { refreshAll } from '$app/navigation';
	import { cn } from '#lib/utils.js';
	import TranslationLog from './TranslationLog.svelte';
	import TranslationTable from './TranslationTable.svelte';
	import TranslationCsvDownload from './TranslationCsvDownload.svelte';
	import ReconciliationSetup from './ReconciliationSetup.svelte';
	import ReviewerProfileForm from './ReviewerProfileForm.svelte';
	import ReconciliationResults from './ReconciliationResults.svelte';
	import ReviewerAvatar from '#lib/components/translate/ReviewerAvatar.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	let copied = $state('');
	let copyError = $state('');

	const doneCount = $derived(
		data.doc ? data.doc.items.filter((it) => data.entries?.[it.key]?.translation.trim()).length : 0
	);

	async function copyLink(link: string) {
		copyError = '';
		try {
			await navigator.clipboard.writeText(link);
			copied = link;
			setTimeout(() => (copied = ''), 1500);
		} catch {
			copyError = 'Не удалось скопировать автоматически. Скопируйте ссылку из поля.';
		}
	}
</script>

<svelte:head><title>Переводы опросников</title></svelte:head>

<div class="space-y-8 p-6">
	<h1 class="text-2xl font-semibold">Переводы опросников</h1>
	{#if form && 'error' in form}<p
			class="rounded-lg border border-destructive/30 px-4 py-3 text-sm text-destructive"
			role="alert"
		>
			{form.error}
		</p>{/if}
	{#if copyError}<p role="alert" class="text-sm text-destructive">{copyError}</p>{/if}
	<a class="underline" data-sveltekit-reload href={resolve('/admin/translations/interviews')}
		>Когнитивные интервью · MEAQ-30</a
	>

	{#if !data.doc}
		<p class="text-gray-500">
			Документов нет. Примените миграцию <code>drizzle/0024_translation_docs.sql</code>.
		</p>
	{:else}
		{#if data.docs.length > 1}
			<nav class="flex flex-wrap gap-2" aria-label="Документы">
				{#each data.docs as doc (doc.id)}
					<!-- Только ?id= на этой же странице -->
					<!-- eslint-disable svelte/no-navigation-without-resolve -->
					<a
						href={`?id=${doc.id}`}
						aria-current={doc.id === data.doc.id ? 'page' : undefined}
						class={cn(
							'rounded-md border px-3 py-1.5 text-sm',
							doc.id === data.doc.id ? 'border-gray-900 bg-gray-900 text-white' : 'hover:bg-gray-50'
						)}>{doc.title}</a
					>
					<!-- eslint-enable svelte/no-navigation-without-resolve -->
				{/each}
			</nav>
		{/if}

		<section class="space-y-3">
			<h2 class="text-lg font-medium">
				{data.doc.title}
				<span class="ml-2 text-sm font-normal text-gray-500">
					переведено {doneCount} из {data.doc.items.length}
				</span>
			</h2>
			<div class="flex flex-wrap items-center gap-2">
				<code class="rounded bg-gray-100 px-2 py-1 text-sm break-all">{data.doc.link}</code>
				<button
					type="button"
					class="rounded-md border px-3 py-1 text-sm hover:bg-gray-50"
					onclick={() => data.doc && copyLink(data.doc.link)}
				>
					{copied === data.doc.link ? 'Скопировано' : 'Копировать'}
				</button>
				<a
					href={resolve('/translate/[token]', { token: data.doc.token })}
					target="_blank"
					rel="noreferrer"
					class="rounded-md border px-3 py-1 text-sm hover:bg-gray-50">Открыть</a
				>
				<form
					method="POST"
					action="?/regenerate"
					use:enhance={({ cancel }) => {
						if (!confirm('Старая ссылка перестанет работать. Сменить?')) cancel();
					}}
				>
					<input type="hidden" name="id" value={data.doc.id} />
					<button class="rounded-md border px-3 py-1 text-sm text-red-700 hover:bg-red-50">
						Сменить ссылку
					</button>
				</form>
			</div>
			<p class="text-xs text-gray-500">
				Открытие этой ссылки из админки тоже попадёт в журнал заходов.
			</p>
		</section>

		{#key data.doc.id}
			<ReconciliationSetup
				sourceId={data.doc.id}
				items={data.doc.items}
				prepared={data.preparedSecondTranslation ?? ''}
				initialOpen={!data.reconciliation}
				firstReady={doneCount === data.doc.items.length && doneCount > 0}
			/>
		{/key}

		{#if data.reconciliation}
			{@const review = data.reconciliation}
			{#key review.id}
				<ReconciliationResults
					{review}
					sourceId={data.doc.id}
					backTranslation={data.backTranslation}
					origin={data.origin ?? ''}
					experts={data.experts ?? []}
				>
					{#snippet overview()}
						<div class="flex flex-wrap items-center justify-between gap-3">
							<p class="text-sm text-muted-foreground">
								Участники выбирают независимо. Здесь видны оба набора ответов, комментарии и общий
								итог.
							</p>
							<button
								type="button"
								onclick={() => refreshAll()}
								class="min-h-11 rounded-lg border border-border px-4 py-2 text-sm"
								>Обновить ответы</button
							>
						</div>
						{#if data.reconciliations && data.reconciliations.length > 1}
							<nav class="flex flex-wrap gap-2" aria-label="Согласования">
								{#each data.reconciliations as reconciliation (reconciliation.id)}
									<!-- Только параметры этой же страницы. -->
									<!-- eslint-disable svelte/no-navigation-without-resolve -->
									<a
										href={`${resolve('/admin/translations')}?id=${data.doc.id}&review=${reconciliation.id}`}
										aria-current={review.id === reconciliation.id ? 'page' : undefined}
										class="min-h-11 rounded-lg border border-border px-3 py-2 text-sm"
										>#{reconciliation.id} {reconciliation.title}</a
									>
									<!-- eslint-enable svelte/no-navigation-without-resolve -->
								{/each}
							</nav>
						{/if}
						<div class="grid gap-6 lg:grid-cols-2">
							{#each review.participants as participant (participant.docId)}
								{@const reviewId = review.id}
								{@const sourceId = data.doc.id}
								{@const link = `${data.doc.link.split('/translate/')[0]}/translate/${participant.token}`}
								<div class="min-w-0 space-y-4">
									<div class="flex items-center gap-3">
										<ReviewerAvatar profile={participant.profile} />
										<div>
											<h3 class="font-medium">Ссылка участника: {participant.profile.name}</h3>
											<p class="text-xs text-muted-foreground">
												Выбрано {review.items.filter(
													(item) => participant.entries[item.key]?.translation
												).length} из {review.items.length}
											</p>
										</div>
									</div>
									<input
										aria-label={`Закрытая ссылка участника ${participant.slot}`}
										value={link}
										readonly
										class="block min-h-11 w-full rounded-lg border border-border bg-background px-3 py-2 text-xs"
									/>
									<div class="flex flex-wrap items-center gap-3">
										<button
											type="button"
											onclick={() => copyLink(link)}
											class="min-h-11 rounded-lg border border-border px-3 py-2 text-sm"
											>{copied === link ? 'Скопировано' : 'Копировать ссылку'}</button
										><a
											href={resolve('/translate/[token]', { token: participant.token })}
											target="_blank"
											rel="noreferrer"
											class="inline-flex min-h-11 items-center px-2 text-sm underline">Открыть</a
										>
										<form
											method="POST"
											action={`?id=${sourceId}&review=${reviewId}&/regenerateReviewer`}
											use:enhance={({ cancel }) => {
												if (!confirm('Сменить ссылку этого участника? Старая перестанет работать.'))
													cancel();
											}}
										>
											<input type="hidden" name="sourceId" value={sourceId} /><input
												type="hidden"
												name="reviewId"
												value={reviewId}
											/><input type="hidden" name="slot" value={participant.slot} /><button
												class="min-h-11 px-2 text-sm text-destructive">Сменить ссылку</button
											>
										</form>
									</div>
									<ReviewerProfileForm
										{sourceId}
										{reviewId}
										slot={participant.slot}
										profile={participant.profile}
									/>
								</div>
							{/each}
						</div>
					{/snippet}
				</ReconciliationResults>
			{/key}
		{/if}

		<section class="space-y-3">
			<div class="flex flex-wrap items-center justify-between gap-3">
				<h2 class="text-lg font-medium">Прямой перевод</h2>
				<TranslationCsvDownload stage="forward" sourceId={data.doc.id} />
			</div>
			<TranslationTable items={data.doc.items} entries={data.entries ?? {}} />
		</section>

		<section class="space-y-3">
			<h2 class="text-lg font-medium">Журнал заходов и правок</h2>
			<p class="text-xs text-gray-500">
				Здесь видны события прямого перевода и события обратного перевода и экспертных оценок
				выбранного согласования.
				Правки одного поля подряд с одного IP склеиваются в одну строку: «Было» — до начала серии,
				«Стало» — последнее значение. Наведите на IP, чтобы увидеть браузер. Последние 300 событий.
			</p>
			<TranslationLog events={data.events ?? []} items={data.doc.items} documents={data.logDocuments} />
		</section>
	{/if}
</div>
