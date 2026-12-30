import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

export const MAX_AUDIO_BYTES = 480 * 1024;
const directory = () => process.env.QUIZ_AUDIO_DIR || join(process.cwd(), 'uploads', 'quiz-audio');

// Проверяем цепочку кадров MPEG Layer III, включая VBR. Один ID3 не делает файл MP3.
export function validMp3(data: Buffer) {
	let i = 0,
		frames = 0;
	if (data.toString('ascii', 0, 3) === 'ID3') {
		if (data.length < 10 || data.subarray(6, 10).some((n) => n > 127)) return false;
		i = 10 + data.subarray(6, 10).reduce((n, b) => n * 128 + b, 0);
	}
	while (i + 4 <= data.length) {
		if (data.length - i === 128 && data.toString('ascii', i, i + 3) === 'TAG') break;
		const version = (data[i + 1] >> 3) & 3;
		if (data[i] !== 255 || (data[i + 1] & 0xe6) !== 0xe2 || version === 1) return false;
		const header = data[i + 2];
		const rate =
			[44100, 48000, 32000][(header >> 2) & 3] / (version === 3 ? 1 : version === 2 ? 2 : 4);
		const kbps = (
			version === 3
				? [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320]
				: [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160]
		)[header >> 4];
		if (!rate || !kbps) return false;
		i += Math.floor(((version === 3 ? 144000 : 72000) * kbps) / rate) + ((header >> 1) & 1);
		if (i > data.length) return false;
		frames++;
	}
	return frames >= 2 && (i === data.length || data.length - i === 128);
}
export async function saveAudio(data: Buffer) {
	if (data.length > MAX_AUDIO_BYTES || !validMp3(data)) return null;
	const file = createHash('sha256').update(data).digest('hex') + '.mp3';
	await mkdir(directory(), { recursive: true });
	try {
		await writeFile(join(directory(), file), data, { flag: 'wx' });
	} catch (e) {
		if ((e as NodeJS.ErrnoException).code !== 'EEXIST') throw e;
	}
	return '/quiz-audio/' + file;
}
export async function loadAudio(file: string) {
	if (!/^[a-f0-9]{64}\.mp3$/.test(file)) return null;
	try {
		return await readFile(join(directory(), file));
	} catch (e) {
		if ((e as NodeJS.ErrnoException).code === 'ENOENT') return null;
		throw e;
	}
}
