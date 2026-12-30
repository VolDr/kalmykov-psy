<script lang="ts">
	import { audioPlan, uploadVoice } from '#lib/data/quiz-audio.js';
	import type { GameQuestion } from '../../../db/schema';
	let {
		questions,
		locked,
		onbusy,
		onattach
	}: {
		questions: GameQuestion[];
		locked: boolean;
		onbusy: (delta: number) => void;
		onattach: (index: number, audio: string) => void;
	} = $props();
	let files = $state<File[]>([]),
		replace = $state(false),
		busy = $state(false),
		progress = $state('');
	let failures = $state<Record<string, string>>({});
	const rows = $derived(audioPlan(files, questions, replace));
	const pending = $derived(rows.filter((r) => !r.issue));
	async function upload() {
		if (locked || busy || !pending.length) return;
		const batch = pending.slice();
		busy = true;
		onbusy(1);
		failures = {};
		const done = new Set<File>();
		try {
			for (const [index, row] of batch.entries()) {
				progress = 'Загружаем ' + (index + 1) + ' из ' + batch.length;
				try {
					const path = await uploadVoice(row.file);
					onattach(row.number - 1, path);
					done.add(row.file);
				} catch (e) {
					failures[row.file.name] = e instanceof Error ? e.message : 'Ошибка загрузки';
				}
			}
			files = files.filter((f) => !done.has(f));
			progress =
				'Загружено ' +
				done.size +
				' из ' +
				batch.length +
				'. ' +
				(done.size ? 'Сохраните викторину.' : 'Проверьте файлы.');
			replace = false;
		} finally {
			busy = false;
			onbusy(-1);
		}
	}
</script>

<details class="mb-6 rounded-xl border p-4">
	<summary class="cursor-pointer font-semibold">Загрузить озвучку пакетом</summary>
	<p class="my-3 text-sm">
		Выберите MP3 до 480 КБ каждый. Номер в начале имени соответствует порядку вопросов. Например,
		01.mp3 и 03 — Столица.mp3. Пропуски допустимы.
	</p>
	<input
		aria-label="Выбрать записи вопросов"
		type="file"
		multiple
		accept=".mp3,audio/mpeg"
		disabled={locked}
		onchange={(e) => {
			files = Array.from(e.currentTarget.files || []);
			e.currentTarget.value = '';
			failures = {};
			progress = '';
			replace = false;
		}}
	/>
	{#if files.length}
		<label class="my-3 block">
			<input type="checkbox" bind:checked={replace} disabled={locked} /> Заменить существующие записи
			для выбранных номеров
		</label>
		<div class="max-h-80 overflow-auto">
			<table class="w-full text-left text-sm">
				<thead><tr><th>Файл</th><th>Вопрос</th><th>Действие</th></tr></thead>
				<tbody>
					{#each rows as row}
						<tr class="border-t">
							<td class="py-2">{row.file.name}</td><td>
								{row.number ? row.number + '. ' : ''}{row.text}
							</td>
							<td>
								{row.issue || failures[row.file.name] || (row.replace ? 'Заменить' : 'Добавить')}
							</td>
						</tr>
					{/each}
				</tbody>
			</table>
		</div>
		<button
			type="button"
			disabled={locked || !pending.length}
			class="mt-3 rounded bg-primary px-4 py-2 text-primary-foreground disabled:opacity-50"
			onclick={upload}
		>
			Загрузить ({pending.length})
		</button>
		<button
			type="button"
			class="ml-3 underline"
			disabled={locked}
			onclick={() => {
				files = [];
				progress = '';
				replace = false;
			}}
		>
			Очистить список
		</button>
	{/if}
	<p role="status">{progress}</p>
</details>
