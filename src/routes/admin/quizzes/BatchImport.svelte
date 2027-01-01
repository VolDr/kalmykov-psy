<script lang="ts">
	import { invalidateAll } from '$app/navigation';
	import { uploadImage } from '#lib/data/quiz-image.js';
	import { openZip, readQuiz } from './archive.js';

	let { quizzes }: { quizzes: { title: string }[] } = $props();
	let selected = $state<FileList>();
	let publish = $state(false);
	let busy = $state(false);
	let status = $state('');
	let report = $state<string[]>([]);

	async function run() {
		if (!selected?.length || busy) return;
		const known = new Set(quizzes.map(q => q.title));
		let created = 0, skipped = 0, failed = 0;
		busy = true;
		report = [];
		function failure(name: string, error: unknown) {
			failed++;
			report.push(name + ' — ' + (error instanceof Error ? error.message : String(error)));
		}
		try {
			for (const file of Array.from(selected)) {
				try {
					if (file.size > 128 * 1024 ** 2) throw Error('Архив больше 128 МБ');
					const root = openZip(new Uint8Array(await file.arrayBuffer()));
					const single = root.has('quiz.json');
					const names = single ? [file.name] : [...root.keys()].filter(n => /\.zip$/i.test(n) && !n.startsWith('__MACOSX/'));
					if (!names.length) throw Error('Нет вложенных ZIP или quiz.json');
					for (const [i, name] of names.entries()) {
						status = (i + 1) + ' из ' + names.length + ' · ' + name;
						try {
							const files = single ? root : openZip(await root.get(name)!(32 * 1024 ** 2));
							const quiz = await readQuiz(files, single ? '' : name.split('/').at(-2) ?? '');
							if (known.has(quiz.title)) {
								skipped++;
								continue;
							}
							const payload = await quiz.prepare(uploadImage, publish);
							const response = await fetch('/admin/quizzes/batch', {
								method: 'POST',
								headers: { 'content-type': 'application/json' },
								body: JSON.stringify(payload)
							});
							const result = await response.json();
							if (!response.ok || typeof result.created !== 'boolean')
								throw Error(result.error || 'Не удалось сохранить');
							known.add(quiz.title);
							if (result.created) created++;
							else skipped++;
						} catch (error) {
							failure(name, error);
						}
					}
				} catch (error) {
					failure(file.name, error);
				}
			}
			if (created) await invalidateAll();
		} catch (error) {
			failure('Обновите страницу', error);
		} finally {
			status = 'Добавлено ' + created + ' · Пропущено ' + skipped + ' · Ошибок ' + failed;
			busy = false;
		}
	}
</script>

<details class="rounded-lg border bg-white p-4">
	<summary class="cursor-pointer font-medium">Пакетная загрузка ZIP</summary>
	<p class="my-3 text-sm">Выберите сборник до 128 МБ с папками разделов или несколько ZIP с quiz.json.
	Картинки идут из questions/01.webp и answers/01.webp. Совпадающие названия пропускаются.</p>
	<input type="file" multiple accept=".zip" aria-label="Архивы квизов" bind:files={selected} disabled={busy} />
	<label class="my-3 block"><input type="checkbox" bind:checked={publish} disabled={busy} />
		Опубликовать квизы с published=true. Остальные останутся черновиками.</label>
	<button type="button" class="rounded-md bg-primary px-3 py-2 text-primary-foreground disabled:opacity-50"
		disabled={busy || !selected?.length} onclick={run}>Загрузить</button>
	<p role="status" class="mt-2 break-all">{status}</p>
	{#each report as issue}<p class="break-words text-red-700">{issue}</p>{/each}
</details>
