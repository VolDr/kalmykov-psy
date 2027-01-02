import { openZip } from './archive';
import { z } from 'zod';

const MB = 1024 ** 2;
const manifest = z.object({
	title: z.string().trim().min(1),
	questions: z
		.array(z.object({ text: z.string().trim().min(1) }))
		.min(1)
		.max(50)
});
export type Target = { id: number; title: string; questions: { text: string; audio?: string }[] };
type Change = { index: number; text: string; previous: string | null; audio: string };
export type Patch = { id: number; title: string; changes: Change[] };

export function audioArchives(bytes: Uint8Array<ArrayBuffer>, filename: string) {
	const root = openZip(bytes, 384 * MB);
	if (root.has('quiz.json')) return [{ name: filename, read: async () => root }];
	const archives = [...root.entries()]
		.filter(([name]) => /\.zip$/i.test(name) && !name.startsWith('__MACOSX/'))
		.map(([name, extract]) => ({ name, read: async () => openZip(await extract(64 * MB)) }));
	if (!archives.length) throw Error('Нет вложенных ZIP или quiz.json');
	return archives;
}

export async function importVoices(
	files: ReturnType<typeof openZip>,
	quizzes: Target[],
	replace: boolean,
	upload: (file: File) => Promise<string>,
	save: (patch: Patch) => Promise<void>,
	progress: (label: string) => void
) {
	const read = files.get('quiz.json');
	if (!read) throw Error('Нет quiz.json');
	const { title, questions } = manifest.parse(
		JSON.parse(new TextDecoder().decode(await read(400 * 1024)))
	);
	const found = quizzes.filter((q) => q.title.trim() === title);
	if (found.length !== 1)
		throw Error(
			title + (found.length ? ' — несколько квизов с таким названием' : ' — квиз не найден')
		);
	const target = found[0];
	const tracks = new Map<number, string>();
	for (const name of files.keys()) {
		if (!/^audio\/.*\.mp3$/i.test(name)) continue;
		const match = /^audio\/(\d+)\.mp3$/i.exec(name);
		const i = Number(match?.[1]) - 1;
		if (!questions[i] || tracks.has(i)) throw Error('Проверьте номер записи ' + name);
		tracks.set(i, name);
	}
	if (!tracks.size) throw Error('Нет записей audio/01.mp3, audio/02.mp3…');
	const issues: string[] = [];
	const changes: Change[] = [];
	let skipped = 0;
	for (const [i, name] of tracks) {
		const { text } = questions[i];
		progress(title + ' · ' + name);
		try {
			const index = target.questions.findIndex((q) => q.text.trim() === text);
			if (index < 0) throw Error('Текст вопроса не совпадает');
			if (
				target.questions.filter((q) => q.text.trim() === text).length !== 1 ||
				questions.filter((q) => q.text === text).length !== 1
			)
				throw Error('Повтор текста вопроса');
			const current = target.questions[index];
			if (current.audio && !replace) {
				skipped++;
				continue;
			}
			const data = await files.get(name)!(480 * 1024);
			if (current.audio && globalThis.crypto?.subtle) {
				const hash = Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', data)), (b) =>
					b.toString(16).padStart(2, '0')
				).join('');
				if (current.audio === '/quiz-audio/' + hash + '.mp3') {
					skipped++;
					continue;
				}
			}
			const audio = await upload(new File([data], name, { type: 'audio/mpeg' }));
			if (current.audio === audio) {
				skipped++;
				continue;
			}
			changes.push({ index, text: current.text, previous: current.audio ?? null, audio });
		} catch (e) {
			issues.push(title + ' · ' + name + ' — ' + (e instanceof Error ? e.message : String(e)));
		}
	}
	if (changes.length) await save({ id: target.id, title: target.title, changes });
	return { updated: changes.length, skipped, issues };
}
