import { expect, it, vi } from 'vitest';
import { importVoices } from './audio-import';

function fixture() {
	const entries = new Map(
		['quiz.json', 'audio/01.mp3', 'audio/02.mp3', 'audio/01.txt', 'questions/01.webp'].map(
			(name) =>
				[
					name,
					async () =>
						new TextEncoder().encode(
							name === 'quiz.json'
								? JSON.stringify({ title: 'Тест', questions: [{ text: 'А' }, { text: 'Б' }] })
								: name
						)
				] as const
		)
	);
	const target = { title: 'Тест', id: 10, questions: [{ text: 'Б', audio: 'old' }, { text: 'А' }] };
	const upload = vi.fn(async (file: File) => file.name);
	const save = vi.fn(async () => {});
	return { entries, target, upload, save };
}
it('сопоставляет переставленные вопросы, пропускает существующее аудио и картинки', async () => {
	const { entries, target, upload, save } = fixture();
	const r = await importVoices(entries, [target], false, upload, save, () => {});
	expect(r).toEqual({ updated: 1, skipped: 1, issues: [] });
	expect(save).toHaveBeenCalledWith({
		title: 'Тест',
		id: 10,
		changes: [{ index: 1, text: 'А', previous: null, audio: 'audio/01.mp3' }]
	});
});
it('не создаёт квиз и не загружает файлы при неоднозначном названии', async () => {
	const { entries, target, upload, save } = fixture();
	for (const quizzes of [[], [target, target]])
		await expect(importVoices(entries, quizzes, true, upload, save, () => {})).rejects.toThrow();
	expect(upload).not.toHaveBeenCalled();
});
it('заменяет только совпавшие записи и сообщает об изменении текста', async () => {
	const { entries, target, upload, save } = fixture();
	target.questions[1].text = 'В';
	const r = await importVoices(entries, [target], true, upload, save, () => {});
	expect(r.issues).toHaveLength(1);
	expect(save).toHaveBeenCalledWith({
		title: 'Тест',
		id: 10,
		changes: [{ index: 0, text: 'Б', previous: 'old', audio: 'audio/02.mp3' }]
	});
});
