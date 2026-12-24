import type { TranslationEntry, TranslationItem } from './translation';
import { reconciliationText, type AdminReconciliation } from './translation-reconciliation';

const csvCell = (value: string) => {
	let beginning = value.trimStart();
	while (beginning && beginning.charCodeAt(0) < 32) beginning = beginning.slice(1).trimStart();
	const safe = /^[=+@-]/.test(beginning) ? `'${value}` : value;
	return /[";\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
};

export function encodeTranslationCsv(rows: string[][]) {
	return rows.map((row) => row.map(csvCell).join(';')).join('\r\n') + '\r\n';
}

export function translationResultsCsv(
	items: TranslationItem[],
	entries: Record<string, TranslationEntry>,
	direction: 'forward' | 'back'
) {
	const [source, target] =
		direction === 'forward' ? ['английский', 'русский'] : ['русский', 'английский'];
	return encodeTranslationCsv([
		[
			'Ключ пункта',
			'Пункт',
			`Исходный текст (${source})`,
			`Перевод (${target})`,
			'Комментарий переводчика'
		],
		...items.map((item) => [
			item.key,
			item.label,
			item.source,
			entries[item.key]?.translation ?? '',
			entries[item.key]?.comment ?? ''
		])
	]);
}

export function reconciliationResultsCsv(review: AdminReconciliation) {
	const [first, second] = review.participants;
	const firstEntries = first?.entries ?? {};
	const secondEntries = second?.entries ?? {};
	const names = new Map(review.participants.map(({ slot, profile }) => [slot, profile.name]));
	const selectedText = (key: string, entry?: TranslationEntry) => {
		if (entry?.translation === 'a') return review.variantA[key] ?? '';
		if (entry?.translation === 'b') return review.variantB[key] ?? '';
		return '';
	};
	return encodeTranslationCsv([
		[
			'Ключ пункта',
			'Пункт',
			'Оригинал (английский)',
			'Первый перевод',
			'Второй перевод',
			`Выбор участника 1 (${names.get(1) ?? 'Участник 1'})`,
			`Выбор участника 2 (${names.get(2) ?? 'Участник 2'})`,
			'Обсуждение',
			'Итоговая формулировка',
			'Комментарий к итогу'
		],
		...review.items.map(({ key, label, source }) => {
			const { text } = reconciliationText(
				key,
				review.variantA,
				review.variantB,
				firstEntries,
				secondEntries,
				review.finalEntries
			);
			const discussion = review.comments
				.filter((comment) => comment.itemKey === key)
				.map(({ slot, body }) => `${names.get(slot) ?? `Участник ${slot}`}: ${body}`)
				.join('\n');
			return [
				key,
				label,
				source,
				review.variantA[key] ?? '',
				review.variantB[key] ?? '',
				selectedText(key, firstEntries[key]),
				selectedText(key, secondEntries[key]),
				discussion,
				text,
				review.finalEntries[key]?.comment ?? ''
			];
		})
	]);
}
