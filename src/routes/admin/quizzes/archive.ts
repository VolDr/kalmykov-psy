import { parseQuizJson } from '../../../lib/data/game-quiz-json';

const decoder = new TextDecoder('utf-8', { fatal: true });
const MB = 1024 ** 2;
const crcTable = Array.from({ length: 256 }, (_, n) => {
	for (let k = 0; k < 8; k++) n = (n >>> 1) ^ ((n & 1) ? 0xedb88320 : 0);
	return n;
});

// ZIP32 only. Read central directory sizes (also works with data descriptors).
export function openZip(bytes: Uint8Array<ArrayBuffer>, maxBytes = 150 * MB) {
	const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.length);
	const u16 = (i: number) => view.getUint16(i, true);
	const u32 = (i: number) => view.getUint32(i, true);
	let end = bytes.length - 22;
	while (end >= 0 && end >= bytes.length - 65557 && u32(end) !== 0x06054b50) end--;
	if (end < 0 || end < bytes.length - 65557 || u16(end + 10) > 1500 || u32(end + 16) + u32(end + 12) !== end)
		throw Error('Нужен обычный ZIP без шифрования и ZIP64');
	const files = new Map<string, (limit: number) => Promise<Uint8Array<ArrayBuffer>>>();
	let total = 0;
	let p = u32(end + 16);
	for (let i = 0; i < u16(end + 10); i++) {
		if (u32(p) !== 0x02014b50 || (u16(p + 8) & 1)) throw Error('Повреждённый или зашифрованный ZIP');
		const method = u16(p + 10), crc = u32(p + 16), packed = u32(p + 20), size = u32(p + 24);
		const local = u32(p + 42);
		const name = decoder.decode(bytes.subarray(p + 46, p + 46 + u16(p + 28)));
		p += 46 + u16(p + 28) + u16(p + 30) + u16(p + 32);
		total += size;
		if (total > maxBytes || files.has(name) || p > end) throw Error('Слишком большой ZIP или повтор имени');
		files.set(name, async limit => {
			const start = local + 30 + u16(local + 26) + u16(local + 28);
			if (size > limit || start + packed > u32(end + 16) || u32(local) !== 0x04034b50)
				throw Error('Размер или заголовок файла некорректен — ' + name);
			const source = bytes.subarray(start, start + packed);
			let data = source;
			if (method === 8) {
				data = new Uint8Array(size);
				const reader = new Blob([source]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader();
				let offset = 0;
				while (true) {
					const chunk = await reader.read();
					if (chunk.done) break;
					if (offset + chunk.value.length > size) {
						await reader.cancel();
						throw Error('Превышен размер файла');
					}
					data.set(chunk.value, offset);
					offset += chunk.value.length;
				}
				if (offset !== size) throw Error('Обрыв файла');
			} else if (method !== 0) throw Error('Неизвестный метод сжатия');
			let check = -1;
			for (const byte of data) check = (check >>> 8) ^ crcTable[(check ^ byte) & 255];
			if (data.length !== size || (~check >>> 0) !== crc) throw Error('Повреждён файл ' + name);
			return data;
		});
	}
	return files;
}

export async function readQuiz(files: ReturnType<typeof openZip>, folder: string) {
	const read = files.get('quiz.json');
	if (!read) throw Error('Нет quiz.json');
	const parsed = parseQuizJson(decoder.decode(await read(400 * 1024)));
	if (!parsed.ok) throw Error(parsed.error);
	const { meta, questions } = parsed;
	const section = meta.section || folder.replace(/^\d+\s+/, '').trim();
	const timeLimit = meta.timeLimit ?? 20;
	if (!meta.title || meta.title.length > 120 || section.length > 80 || (meta.description?.length ?? 0) > 300 ||
		!Number.isInteger(timeLimit) || timeLimit < 5 || timeLimit > 120) throw Error('Проверьте название, описание, раздел и таймер');
	const pictures = new Map<string, () => Promise<File>>();
	for (const [name, extract] of files) {
		if (name.endsWith('/') || !/^(questions|answers)\//.test(name)) continue;
		const match = /^(questions|answers)\/(\d+)\.(webp|png|jpe?g)$/i.exec(name);
		if (!match || !questions[Number(match[2]) - 1]) throw Error('Неверный номер или формат — ' + name);
		const key = match[1] + Number(match[2]);
		if (pictures.has(key)) throw Error('Две картинки для ' + key);
		pictures.set(key, async () => new File([await extract(12 * MB)], name));
	}
	return {
		title: meta.title,
		async prepare(upload: (file: File) => Promise<string>, publish: boolean) {
			for (const [i, question] of questions.entries()) {
				const before = pictures.get('questions' + (i + 1));
				const after = pictures.get('answers' + (i + 1));
				if (before) question.image = await upload(await before());
				if (after) question.answerImage = await upload(await after());
			}
			return { ...meta, section, timeLimit, published: publish && !!meta.published, questions };
		}
	};
}
