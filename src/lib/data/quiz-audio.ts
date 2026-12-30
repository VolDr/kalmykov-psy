export function audioIssue(file: Pick<File, 'name' | 'size'>) {
	if (!file.size || file.size > 480 * 1024 || !file.name.toLowerCase().endsWith('.mp3'))
		return 'Нужен MP3 до 480 КБ';
	return '';
}
export function audioPlan<T extends Pick<File, 'name' | 'size'>>(
	files: T[],
	questions: { text: string; audio?: string }[],
	replace: boolean
) {
	const rows = files.map((file) => {
		const match = /^(\d+)(?=$|[\s_.–—-])/.exec(file.name.replace(/\.mp3$/i, '').trim());
		return { file, number: match ? Number(match[1]) : 0 };
	});
	return rows
		.map(({ file, number }) => {
			const q = questions[number - 1];
			const issue =
				audioIssue(file) ||
				(!number
					? 'Нет номера вопроса'
					: !q
						? 'Такого вопроса нет'
						: rows.some((other) => other.file !== file && other.number === number)
							? 'Повтор номера'
							: q.audio && !replace
								? 'Уже есть запись'
								: '');
			return { file, number, text: q?.text || '', issue, replace: !!q?.audio };
		})
		.sort((a, b) => a.number - b.number);
}
export async function uploadVoice(file: File): Promise<string> {
	const response = await fetch('/admin/quizzes/audio', {
		method: 'POST',
		body: file,
		headers: { 'Content-Type': 'audio/mpeg' }
	});
	const result = await response.json();
	if (!response.ok || !result.audio) throw Error(result.error || 'Ошибка загрузки');
	return result.audio;
}
