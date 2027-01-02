<script lang="ts">
	import { enhance } from '$app/forms';
	import type { PageProps } from './$types';
	let { data, form }: PageProps = $props();
	let pending = $state<number | null>(null);
	let section = $state('*');
	const sections = $derived([...new Set(data.quizzes.map(q => q.section ?? ''))].sort());
	const groups = $derived(
		sections
			.filter(name => section === '*' || section === name)
			.map(name => ({
				name,
				quizzes: data.quizzes.filter(q => (q.section ?? '') === name)
			}))
	);
</script>

<svelte:head>
	<title>Викторины на ТВ</title><meta name="robots" content="noindex,nofollow" />
</svelte:head>
<div class="tv">
	<section>
		<a href="/play">← Обычная игра</a>
		<h1>Выберите викторину</h1>
		<p>
			На этом экране появится QR-код. Игроки подключатся с телефонов и сами будут переключать
			вопросы.
		</p>
		{#if form?.error}<p role="alert">{form.error}</p>{/if}
		<label class="my-4 block">Раздел
		<select class="rounded-md bg-white px-3 py-2 text-black" bind:value={section}>
			<option value="*">Все разделы ({data.quizzes.length})</option>
			{#each sections as item}
				<option value={item}>{item || 'Без раздела'}</option>
			{/each}
		</select>
	</label>
	<form
			method="POST"
			action="?/create"
			use:enhance={({ formData }) => {
				pending = Number(formData.get('quizId'));
				return async ({ update }) => {
					try {
						await update();
					} finally {
						pending = null;
					}
				};
			}}
		>
			{#each groups as group (group.name)}
				<h2>{group.name || 'Без раздела'}</h2>
				{#each group.quizzes as quiz (quiz.id)}
					<button name="quizId" value={quiz.id} disabled={pending !== null}>
						<strong>{quiz.title}</strong>
						{#if quiz.description}<span>{quiz.description}</span>{/if}
						<small>
							{pending === quiz.id
								? 'Открываем комнату…'
								: `Вопросов — ${quiz.questionCount} · ${quiz.timeLimit} сек. на ответ`}
						</small>
					</button>
				{/each}
			{:else}<p>Пока нет опубликованных викторин.</p>{/each}
		</form>
	</section>
</div>

<style>
	.tv {
		position: fixed;
		inset: 0;
		z-index: 9999;
		overflow: auto;
		background: black;
		color: white;
		padding: 6vh 6vw;
		font: clamp(18px, 1.6vw, 36px)/1.4 system-ui;
	}
	section {
		max-width: 60em;
		margin: auto;
	}
	a,
	small {
		color: #ffce67;
	}
	h1 {
		font-size: clamp(2rem, 4vw, 5rem);
		font-weight: 700;
		margin: 0.6em 0 0.25em;
	}
	p,
	span {
		color: #c3c3cc;
		max-width: 48em;
	}
	form {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(min(100%, 19em), 1fr));
		gap: 1em;
		margin-top: 2em;
	}
	h2 {
		grid-column: 1 / -1;
		font-size: 1.4em;
		font-weight: 700;
	}
	h2:not(:first-child) {
		margin-top: 0.65em;
	}
	button {
		display: flex;
		flex-direction: column;
		gap: 0.45em;
		align-items: flex-start;
		text-align: left;
		background: #141417;
		border: 2px solid #33333b;
		border-radius: 0.9em;
		padding: 1.2em;
		cursor: pointer;
		overflow-wrap: anywhere;
	}
	button:hover,
	button:focus,
	a:focus {
		outline: 3px solid #ffce67;
		outline-offset: 3px;
	}
	strong {
		font-size: 1.25em;
	}
	small {
		margin-top: auto;
		padding-top: 0.7em;
	}
</style>
