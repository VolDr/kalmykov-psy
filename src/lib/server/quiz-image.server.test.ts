import { it, expect, vi } from 'vitest';
import { mkdtemp, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { mediaPlan } from '../data/quiz-audio';
import { loadImage, saveImage, validImage } from './quiz-image.server';
const image = Buffer.from('UklGRiQAAABXRUJQVlA4IBgAAAAwAQCdASoDAAIAAUAmJaQAA3AA/vz0AAA=', 'base64');
it('привязка по номеру, пропуски и независимость от озвучки', () => {
	const questions = [
		{ text: 'A', image: '/old.webp' },
		{ text: 'B' },
		{ text: 'C', audio: 'voice' }
	];
	const files = ['03 — три.JPG', '1.webp', '4.png'].map((name) => ({ name, size: 123 }));
	const numbers = (replace: boolean) =>
		mediaPlan(files, questions, replace, 'image')
			.filter((row) => !row.issue)
			.map((row) => row.number);
	expect(numbers(false)).toEqual([3]);
	expect(numbers(true)).toEqual([1, 3]);
	files.push({ name: '3.png', size: 1 });
	expect(numbers(false)).toEqual([]);
});
it('отклоняет чужие форматы, слишком большие файлы и пустые файлы', () => {
	for (const file of [
		{ name: '1.svg', size: 12 },
		{ name: '1.jpeg', size: 0 },
		{ name: '1.png', size: 13 * 1024 * 1024 }
	]) {
		expect(mediaPlan([file], [{ text: 'A' }], true, 'image')[0].issue).toBeTruthy();
	}
});
it('принимает статический WebP с профилем браузера и без него', () => {
	const ext = Buffer.alloc(18 + 8 + 128);
	ext.write('VP8X');
	ext.writeUInt32LE(10, 4);
	ext[8] = 32;
	ext[12] = 2;
	ext[15] = 1;
	ext.write('ICCP', 18);
	ext.writeUInt32LE(128, 22);
	ext.write('acsp', 26 + 36);
	const profiled = Buffer.concat([image.subarray(0, 12), ext, image.subarray(12)]);
	profiled.writeUInt32LE(profiled.length - 8, 4);
	expect(validImage(profiled)).toBe(true);
	expect(validImage(image.subarray(0, -1))).toBe(false);
	expect(validImage(Buffer.from('<svg></svg>'))).toBe(false);
});
it('хранит один экземпляр и читает только локальные имена', async () => {
	const directory = await mkdtemp(join(tmpdir(), 'quiz-images-'));
	vi.stubEnv('QUIZ_IMAGE_DIR', directory);
	try {
		const path = await saveImage(image);
		expect(path).toMatch(/^\/quiz-images\/[a-f0-9]{64}\.webp$/);
		expect(await saveImage(image)).toBe(path);
		expect(await loadImage(path!.split('/').pop()!)).toEqual(image);
		expect(await loadImage('../package.json')).toBeNull();
	} finally {
		vi.unstubAllEnvs();
		await rm(directory, { recursive: true, force: true });
	}
});
it('пакет ответов не заменяет картинки вопросов', () => {
	const rows = mediaPlan(
		[
			{ name: '1.png', size: 5 },
			{ name: '02.jpg', size: 9 }
		],
		[
			{ text: 'A', image: '/q.webp' },
			{ text: 'B', answerImage: '/a.webp' }
		],
		false,
		'answerImage'
	);
	expect(rows.filter((r) => !r.issue).map((r) => r.number)).toEqual([1]);
});
