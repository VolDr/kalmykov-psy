import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

export const MAX_IMAGE_BYTES = 480 * 1024;
const directory = () => process.env.QUIZ_IMAGE_DIR || join(process.cwd(), 'uploads', 'quiz-images');

// Допускаем только один статический кадр WebP с возможной прозрачностью.
export function validImage(b: Buffer) {
	if (
		b.length < 24 ||
		b.length > MAX_IMAGE_BYTES ||
		b.toString('latin1', 0, 4) !== 'RIFF' ||
		b.readUInt32LE(4) !== b.length - 8 ||
		b.toString('latin1', 8, 12) !== 'WEBP'
	)
		return false;
	let extended = false,
		alpha = false,
		profile = false;
	for (let offset = 12; offset + 8 <= b.length;) {
		const kind = b.toString('latin1', offset, offset + 4),
			size = b.readUInt32LE(offset + 4),
			p = offset + 8;
		offset = p + size + (size % 2);
		if (!size || offset > b.length) return false;
		if (kind === 'VP8X' && p === 20 && size === 10 && (b[p] & 0xcf) === 0) {
			if (b.readUIntLE(p + 4, 3) >= 1920 || b.readUIntLE(p + 7, 3) >= 1920) return false;
			extended = true;
			continue;
		}
		if (
			kind === 'ICCP' &&
			extended &&
			!profile &&
			!alpha &&
			size >= 128 &&
			b.toString('latin1', p + 36, p + 40) === 'acsp'
		) {
			profile = true;
			continue;
		}
		if (kind === 'ALPH' && extended && !alpha) {
			alpha = true;
			continue;
		}
		if (offset !== b.length) return false;
		if (kind === 'VP8L' && size > 5 && b[p] === 47) {
			const dims = b.readUInt32LE(p + 1);
			return (dims & 16383) < 1920 && ((dims >>> 14) & 16383) < 1920;
		}
		if (kind === 'VP8 ' && size > 10 && b.readUIntBE(p + 3, 3) === 0x9d012a) {
			const width = b.readUInt16LE(p + 6),
				height = b.readUInt16LE(p + 8);
			return width > 0 && height > 0 && width <= 1920 && height <= 1920;
		}
		return false;
	}
	return false;
}
export async function saveImage(data: Buffer) {
	if (!validImage(data)) return null;
	const file = createHash('sha256').update(data).digest('hex') + '.webp';
	await mkdir(directory(), { recursive: true });
	try {
		await writeFile(join(directory(), file), data, { flag: 'wx' });
	} catch (e) {
		if ((e as NodeJS.ErrnoException).code !== 'EEXIST') throw e;
	}
	return '/quiz-images/' + file;
}
export async function loadImage(file: string) {
	if (!/^[a-f0-9]{64}\.webp$/.test(file)) return null;
	try {
		return await readFile(join(directory(), file));
	} catch (e) {
		if ((e as NodeJS.ErrnoException).code === 'ENOENT') return null;
		throw e;
	}
}
