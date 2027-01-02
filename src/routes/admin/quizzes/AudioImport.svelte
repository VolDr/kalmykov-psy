<script lang="ts">
	import { invalidateAll } from '$app/navigation';
	import { uploadVoice } from '#lib/data/quiz-audio.js';
	import { audioArchives, importVoices, type Target, type Patch } from './audio-import';

	let { quizzes }: { quizzes: Target[] } = $props();
	let selected = $state<FileList>();
	let busy = $state(false),
		replace = $state(false),
		status = $state('');
	let report = $state<string[]>([]);
	async function save(patch: Patch) {
		const r = await fetch('/admin/quizzes/audio/batch', {
			method: 'POST',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify(patch)
		});
		const result = await r.json();
		if (!r.ok || !result.ok) throw Error(result.error || 'Не удалось сохранить озвучку');
	}
	async function run() {
		const file = selected?.[0];
		if (!file || busy) return;
		busy = true;
		report = [];
		status = 'Читаем архив…';
		let updated = 0,
			skipped = 0,
			count = 0;
		try {
			if (file.size > 256 * 1024 ** 2) throw Error('Размер ZIP превышает 256 МБ');
			const archives = audioArchives(new Uint8Array(await file.arrayBuffer()), file.name);
			for (const [i, archive] of archives.entries()) {
				try {
					const result = await importVoices(
						await archive.read(),
						quizzes,
						replace,
						uploadVoice,
						save,
						(label) => {
							status = i + 1 + ' из ' + archives.length + ' · ' + label;
						}
					);
					updated += result.updated;
					skipped += result.skipped;
					if (result.updated) count++;
					report.push(...result.issues);
				} catch (e) {
					report.push(archive.name + ' — ' + (e instanceof Error ? e.message : String(e)));
				}
			}
			if (updated) await invalidateAll();
		} catch (e) {
			report.push(e instanceof Error ? e.message : String(e));
		} finally {
			busy = false;
			status =
				'Обновлено квизов: ' +
				count +
				' · Записей: ' +
				updated +
				' · Пропущено записей: ' +
				skipped +
				' · Ошибок: ' +
				report.length;
		}
	}
</script>

<details class="rounded-lg border bg-white p-4">
	<summary class="cursor-pointer font-medium">Загрузить только озвучку из ZIP</summary>
	<p class="my-3 text-sm">
		Выберите общий архив до 256 МБ или ZIP одного квиза. Внутри каждого квиза нужны quiz.json и
		записи audio/01.mp3, audio/02.mp3 до 480 КБ каждая. Квизы ищем по названию, вопросы — по тексту.
		Изменения сохраняются автоматически.
	</p>
	<input
		type="file"
		accept=".zip"
		aria-label="Архив с озвучкой"
		bind:files={selected}
		disabled={busy}
	/>
	<label class="my-3 block"
		><input type="checkbox" bind:checked={replace} disabled={busy} /> Заменить существующие записи, если
		звук отличается</label
	>
	<button
		type="button"
		class="rounded-md bg-primary px-3 py-2 text-primary-foreground disabled:opacity-50"
		disabled={busy || !selected?.length}
		onclick={run}>Загрузить озвучку</button
	>
	<p role="status" class="mt-2 break-words">{status}</p>
	{#each report as issue}<p class="break-words text-red-700">{issue}</p>{/each}
</details>
