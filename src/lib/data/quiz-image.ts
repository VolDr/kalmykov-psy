export function imageIssue(file: Pick<File, 'name' | 'size'>) {
	return !file.size || file.size > 12 * 1024 * 1024 || !/\.(jpe?g|png|webp)$/i.test(file.name)
		? 'Нужен JPG, PNG или WebP до 12 МБ'
		: '';
}

// Уменьшаем до отправки, чтобы уложиться в лимит тела запроса adapter-node.
export async function uploadImage(file: File): Promise<string> {
	const issue = imageIssue(file);
	if (issue) throw Error(issue);
	const bitmap = await createImageBitmap(file).catch(() => {
		throw Error('Не удалось открыть изображение');
	});
	const canvas = document.createElement('canvas');
	let blob: Blob | null = null;
	try {
		const ctx = canvas.getContext('2d');
		if (!ctx) throw Error('Не удалось обработать картинку');
		let scale = Math.min(1, 1920 / Math.max(bitmap.width, bitmap.height));
		for (let step = 0; step < 6; step++) {
			canvas.width = Math.max(1, Math.round(bitmap.width * scale));
			canvas.height = Math.max(1, Math.round(bitmap.height * scale));
			ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
			blob = await new Promise<Blob | null>((resolve) =>
				canvas.toBlob(resolve, 'image/webp', step === 0 ? 0.89 : 0.82)
			);
			if (blob && blob.size <= 480 * 1024) break;
			scale *= 0.8;
		}
	} finally {
		bitmap.close();
	}
	if (!blob || blob.type !== 'image/webp' || blob.size > 480 * 1024)
		throw Error(
			'Не удалось сжать до WebP. Попробуйте уменьшить картинку или открыть редактор в Chrome.'
		);
	const response = await fetch('/admin/quizzes/image', { method: 'POST', body: blob });
	const result = await response.json();
	if (!response.ok || !result.image) throw Error(result.error || 'Ошибка загрузки');
	return result.image;
}
