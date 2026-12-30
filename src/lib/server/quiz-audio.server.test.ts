import { it, expect, vi } from 'vitest';
import { readFile, mkdtemp, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { loadAudio, saveAudio, validMp3 } from './quiz-audio.server';
it('проверяет MP3, повторно использует файл и не читает произвольные пути', async () => {
	const directory = await mkdtemp(join(tmpdir(), 'quiz-'));
	vi.stubEnv('QUIZ_AUDIO_DIR', directory);
	try {
		const clip = await readFile('static/quiz-tv/audio/start.mp3');
		expect(validMp3(Buffer.from('ID3not audio'))).toBe(false);
		expect(validMp3(clip.subarray(0, -10))).toBe(false);
		expect(await loadAudio('../package.json')).toBeNull();
		const url = await saveAudio(clip);
		expect(url).toMatch(/^\/quiz-audio\/[a-f0-9]{64}\.mp3$/);
		expect(await saveAudio(clip)).toBe(url);
		expect(await loadAudio(url!.split('/').pop()!)).toEqual(clip);
	} finally {
		vi.unstubAllEnvs();
		await rm(directory, { recursive: true, force: true });
	}
});
