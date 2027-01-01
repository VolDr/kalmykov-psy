<script lang="ts">
	import { enhance } from '$app/forms';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	let name = $state('');
	let submitting = $state(false);

	function plural(n: number): string {
		const mod10 = n % 10;
		const mod100 = n % 100;
		if (mod10 === 1 && mod100 !== 11) return 'вопрос';
		if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return 'вопроса';
		return 'вопросов';
	}
	let section = $state('*');
	const sections = $derived([...new Set(data.quizzes.map(q => q.section ?? ''))].sort());
	const visible = $derived(data.quizzes.filter(q => section === '*' || (q.section ?? '') === section));
</script>

<svelte:head>
	<title>Викторины с друзьями</title>
	<meta name="robots" content="noindex, nofollow" />
	<meta name="referrer" content="no-referrer" />
</svelte:head>

<div class="mx-auto max-w-xl px-4 py-10">
	<h1 class="text-3xl font-semibold">Викторины с друзьями</h1>
	<p class="mt-2 text-muted-foreground">
		Выберите викторину, создайте комнату и отправьте друзьям ссылку. Отвечаете одновременно, чем
		быстрее верный ответ, тем больше очков.
	</p>

	<a class="mt-4 inline-flex font-medium text-primary underline underline-offset-4" href="/play/tv">
		Открыть режим ТВ →
	</a>
	<form class="mt-6 flex flex-wrap items-end gap-3" method="GET" action="/play">
		<label>
			<span class="mb-1 block text-sm font-medium">Код комнаты</span>
			<input
				name="code"
				required
				minlength="5"
				maxlength="5"
				pattern="[A-HJ-NP-Za-hj-np-z2-9]+"
				placeholder="5 знаков"
				autocapitalize="characters"
				spellcheck="false"
				class="rounded-lg border-border px-3 py-2"
			/>
		</label>
		<button class="rounded-lg border border-border px-3 py-2" type="submit">Войти по коду</button>
		{#if data.joinError}<p class="text-destructive" role="alert">{data.joinError}</p>{/if}
	</form>

	<form
		method="POST"
		action="?/create"
		class="mt-8 space-y-6"
		use:enhance={() => {
			submitting = true;
			return async ({ update }) => {
				await update({ reset: false });
				submitting = false;
			};
		}}
	>
		<label class="block">
			<span class="mb-1 block text-sm font-medium">Ваше имя</span>
			<input
				type="text"
				name="name"
				bind:value={name}
				maxlength="20"
				required
				autocomplete="nickname"
				placeholder="Как вас зовут друзья"
				class="w-full rounded-lg border-border bg-card px-4 py-3 focus:border-primary focus:ring-primary"
			/>
		</label>

		{#if form?.error}
			<p class="text-sm text-destructive" role="alert">{form.error}</p>
		{/if}

		{#if data.quizzes.length === 0}
			<p class="rounded-xl border border-border bg-card p-4 text-muted-foreground">
				Пока нет опубликованных викторин.
			</p>
		{:else}
			<label class="my-4 block">Раздел
		<select class="rounded-md bg-white px-3 py-2 text-black" bind:value={section}>
			<option value="*">Все разделы ({data.quizzes.length})</option>
			{#each sections as item}
				<option value={item}>{item || 'Без раздела'}</option>
			{/each}
		</select>
	</label>
	<ul class="space-y-3">
				{#each visible as quiz (quiz.id)}
					<li>
						<button
							type="submit"
							name="quizId"
							value={quiz.id}
							disabled={submitting || !name.trim()}
							class="w-full cursor-pointer rounded-xl border-2 border-border bg-card p-4 text-left transition-colors duration-150 hover:border-primary disabled:cursor-not-allowed disabled:opacity-60"
						>
							<span class="block text-lg font-semibold">{quiz.title}</span>
							{#if quiz.description}
								<span class="mt-1 block text-muted-foreground">{quiz.description}</span>
							{/if}
							<span class="mt-2 block text-sm text-muted-foreground">
								{quiz.questionCount}
								{plural(quiz.questionCount)} · {quiz.timeLimit} сек. на ответ
							</span>
						</button>
					</li>
				{/each}
			</ul>
			<p class="text-sm text-muted-foreground">
				Введите имя, затем нажмите на викторину — комната создастся сразу.
			</p>
		{/if}
	</form>
</div>
