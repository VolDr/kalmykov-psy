import { alternatives, closingPrompts, mandatory, probes } from './interview-prompts.server.js';
import { interviewCodes, alternativeOrder } from '#lib/data/interview.js';
import type { getInterviewExport } from './interview.server.js';

// Indented literal blocks preserve multiline notes and prevent Markdown/HTML interpretation.
const literal = (s?: string) =>
	s?.trim()
		? s
				.replace(/\r\n?/g, '\n')
				.split('\n')
				.map((line) => '    ' + line)
				.join('\n')
		: 'Не заполнено.';
const field = (name: string, value?: string) => `**${name}:**\n\n${literal(value)}`;
export function renderInterviewMarkdown(s: Awaited<ReturnType<typeof getInterviewExport>>) {
	const v = s.value,
		p = s.participant,
		q = s.questionnaire,
		closing = closingPrompts(s.form);
	const out = [
		`# Когнитивное интервью MEAQ-30 · № ${s.number}`,
		`Бланк: ${s.form === 'F' ? 'женский' : 'мужской'}. Версия бланка:`,
		literal(s.formVersion),
		'Экспорт сохранённых данных. Зонды и альтернативы ниже приведены по протоколу; их наличие в файле не означает, что их задавали.',
		'## Сведения об интервью',
		field('Дата', v.date),
		field('Формат', { online: 'Онлайн', 'in-person': 'Очно', '': '' }[v.mode]),
		field('Начало', v.started),
		field('Окончание', v.ended),
		field('Заполнение анкеты, мин', v.minutes),
		field(
			'Согласие на участие',
			v.participationConfirmed ? 'Отмечено интервьюером' : 'Не отмечено'
		),
		field(
			'Отдельное согласие на аудиозапись',
			{
				'': 'Не обсуждалось',
				'not-planned': 'Не планируется',
				agreed: 'Получено отдельно',
				'not-agreed': 'Не получено'
			}[v.audio]
		),
		'## Демографические данные участника',
		field('Возраст', p.age),
		field('Пол', p.gender),
		field('Образование', p.education),
		'## Инструкция и ответы',
		literal(q.instructions),
		field('Как участник понял инструкцию', v.instruction)
	];
	const answered = Object.values(s.answers).filter((a) => typeof a === 'number').length;
	out.push(
		`Отмечено ответов: ${answered} из ${q.items.length}. Подписи вариантов приведены в текущем отображении бланка; это не запись экрана участника.`
	);
	for (const [i, statement] of q.items.entries()) {
		const n = i + 1,
			k = String(n),
			answer = s.answers[k],
			note = v.notes[k];
		out.push(
			`### Пункт ${n}`,
			literal(statement),
			field(
				'Ответ участника',
				answer === null
					? 'Пропущено'
					: answer === undefined
						? 'Нет сохранённого ответа'
						: `${answer} — ${q.scale[answer - 1]}`
			)
		);
		if (typeof answer === 'number' && s.issuedItemText[n]) {
			out.push(
				field(
					'Формулировка при выдаче ссылки (не подтверждает текст в момент ответа)',
					s.issuedItemText[n]
				)
			);
		}
		if (note?.codes.length)
			out.push(
				field(
					'Отметки интервьюера',
					note.codes.map((c) => interviewCodes.find(([code]) => code === c)?.[1] ?? c).join('; ')
				)
			);
		if (note?.during) out.push(field('При заполнении · слова и действия', note.during));
		const must = mandatory.find((no) => no === n);
		if (must) out.push(field('Самостоятельный пересказ', v.paraphrases[must]));
		if (probes[s.form][i])
			out.push(
				field(must ? 'Обязательный зонд по протоколу' : 'Зонд по протоколу', probes[s.form][i])
			);
		out.push(field('После заполнения · ответ на уточнение', note?.after));
	}
	out.push('## Градации ответов');
	for (const key of [
		'scaleDiscussion',
		'adjacentPositive',
		'adjacentNegative',
		'extremes'
	] as const) {
		out.push(closing[key], field('Запись интервьюера', v[key]));
	}
	out.push('## Сравнение формулировок', closing.alternatives);
	for (const n of [7, 13] as const)
		out.push(
			`### Альтернатива №${n}`,
			literal(alternatives[n]),
			field('Реакция', v[n === 7 ? 'alternative7' : 'alternative13'])
		);
	const order = alternativeOrder(s.number);
	out.push(`### №23 · порядок по протоколу: ${order.join(' → ')}`);
	for (const letter of order)
		out.push(
			field(`Вариант ${letter}`, alternatives[letter]),
			field(`Реакция на вариант ${letter}`, v[letter === 'А' ? 'alternativeA' : 'alternativeB'])
		);
	out.push(
		closing.preference,
		field('Предпочтение и смысловые различия', v.alternativePreference),
		'## Завершение',
		...closing.closing,
		field('Заключительные замечания', v.closing)
	);
	return out.join('\n\n') + '\n';
}
