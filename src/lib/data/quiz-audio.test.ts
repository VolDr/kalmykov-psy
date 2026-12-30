import { it, expect } from 'vitest';
import { audioPlan } from './quiz-audio';
import { parseQuizJson } from './game-quiz-json';
const audio = '/quiz-audio/' + 'a'.repeat(64) + '.mp3';
const questions = [{ text: 'A', audio }, { text: 'B' }, { text: 'C' }];
const file = (name: string) => ({ name, size: 1000 });
it('привязка по номеру, пропуски и защита существующих записей', () => {
	const files = ['03 — три.mp3', '01.MP3'].map(file);
	const plan = audioPlan(files, questions, false);
	expect(plan.filter((r) => !r.issue).map((r) => r.number)).toEqual([3]);
	expect(
		audioPlan(files, questions, true)
			.filter((r) => !r.issue)
			.map((r) => r.number)
	).toEqual([1, 3]);
});
it('неоднозначные имена, дубли, неизвестные номера, пустые и слишком большие файлы', () => {
	const bad = ['abc.mp3', '02.mp3', '2-второй.mp3', '0.mp3', '04.mp3', '1abc.mp3', '3.wav'].map(
		file
	);
	expect(
		audioPlan(
			[...bad, { name: '1.mp3', size: 0 }, { name: '3.mp3', size: 500000 }],
			questions,
			true
		).every((r) => r.issue)
	).toBe(true);
});
it('озвучка сохраняется, ссылки на сторонние файлы отклоняются', () => {
	const parse = (path: string) =>
		parseQuizJson(JSON.stringify([{ text: 'A', type: 'text', answers: ['B'], audio: path }]));
	expect(parse(audio)).toMatchObject({ ok: true, questions: [{ audio }] });
	for (const path of [
		'https://example.com/a.mp3',
		'/quiz-audio/../file.mp3',
		'data:audio/mp3;base64,a'
	])
		expect(parse(path).ok).toBe(false);
});
