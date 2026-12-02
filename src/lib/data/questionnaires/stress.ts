// Published Russian adaptations. Item numbers refer to the linked authorized source forms.
export const stressScales = {
	"pss10": {
		"title": "Шкала воспринимаемого стресса (PSS-10)",
		"description": "Оценка воспринимаемого стресса за последний месяц.",
		"time": "3–5 минут",
		"numbers": [
			1,
			2,
			3,
			6,
			7,
			8,
			9,
			10,
			11,
			14
		],
		"min": 0,
		"max": 4,
		"reverse": [
			4,
			5,
			7,
			8
		],
		"labels": [
			"Никогда",
			"Почти никогда",
			"Иногда",
			"Часто",
			"Очень часто"
		],
		"source": "https://psyjournals.ru/journals/cpse/archive/2023_n1/Zolotareva",
		"citation": "Золотарева А. А. (2023). Психометрические свойства русскоязычной версии Шкалы воспринимаемого стресса (версии PSS-4, 10, 14).",
		"location": "Приложение к статье; используйте номера пунктов из PSS-14, указанные в форме ниже.",
		"recommendation": "Чем выше балл, тем больше воспринимаемый стресс за прошедший месяц. Результат отражает субъективную оценку нагрузки, а не объективную тяжесть событий.",
		"note": "Диапазон 0–40. Универсальных клинических порогов нет."
	},
	"brs": {
		"title": "Краткая шкала резилентности (BRS)",
		"description": "Оценка воспринимаемой способности восстанавливаться после трудностей.",
		"time": "2–3 минуты",
		"numbers": [
			1,
			2,
			3,
			4,
			5,
			6
		],
		"min": 1,
		"max": 5,
		"reverse": [
			2,
			4,
			6
		],
		"labels": [
			"Категорически не согласен",
			"Не согласен",
			"Отношусь нейтрально",
			"Согласен",
			"Полностью согласен"
		],
		"source": "https://npsyj.ru/upload/iblock/986/sx8k0kt90zxhw2peoopd89n3737giyap/05_Markova_1_2022_65_75.pdf#page=11",
		"citation": "Маркова В. И., Александрова Л. А., Золотарева А. А. (2022). Русскоязычная версия краткой шкалы резилентности. DOI: 10.11621/npj.2022.0106.",
		"location": "Приложение на с. 75 статьи, все шесть пунктов.",
		"recommendation": "Более высокий балл отражает более выраженную воспринимаемую способность восстанавливаться после трудностей. Самооценка не позволяет предсказать поведение в конкретном кризисе.",
		"note": "Диапазон 6–30. В русской адаптации рассчитывается сумма, а не среднее. Клинические пороги не применяются."
	},
	"hardiness12": {
		"title": "Скрининговый тест жизнестойкости (12 пунктов)",
		"description": "Оценка вовлечённости, контроля и принятия риска.",
		"time": "3–5 минут",
		"numbers": [
			1,
			2,
			3,
			4,
			5,
			6,
			7,
			8,
			9,
			10,
			11,
			12
		],
		"min": 0,
		"max": 3,
		"reverse": [
			1,
			2,
			3,
			4,
			5,
			6,
			7,
			8,
			9,
			10,
			11
		],
		"labels": [
			"Нет",
			"Скорее нет",
			"Скорее да",
			"Да"
		],
		"source": "https://orgpsyjournal.hse.ru/ru/article/view/36106",
		"citation": "Осин Е. Н. (2013). Факторная структура краткой версии Теста жизнестойкости. Организационная психология, 3(3), 42–60.",
		"location": "Приложение 1 на с. 57 PDF статьи (12 пунктов). Не используйте бланк из 24 пунктов.",
		"recommendation": "Более высокий балл отражает более выраженную жизнестойкость. Вовлечённость, контроль и принятие риска описывают разные стороны этого конструкта. Короткие субшкалы имеют ограниченную точность для индивидуальной оценки.",
		"note": "Диапазон 0–36. Авторские ориентиры скрининга: 17 и ниже — сниженная, 10 и ниже — низкая жизнестойкость. Это не диагностические пороги."
	}
} as const;

export type StressScaleId = keyof typeof stressScales;

export function scoreStressScale(id: StressScaleId, answers: Record<string, number>) {
	const scale = stressScales[id];
	const values = scale.numbers.map((_, i) => answers['q' + (i + 1)]);
	if (values.some((v) => !Number.isInteger(v) || v < scale.min || v > scale.max)) return null;
	const reversed: readonly number[] = scale.reverse;
	const scored = values.map((v, i) => reversed.includes(i + 1) ? scale.min + scale.max - v : v);
	const total = scored.reduce((sum, value) => sum + value, 0);
	const groups = [
		{ name: 'Вовлечённость', items: [1, 4, 7, 10] },
		{ name: 'Контроль', items: [3, 6, 9, 12] },
		{ name: 'Принятие риска', items: [2, 5, 8, 11] }
	];
	return {
		total,
		max: scale.numbers.length * scale.max,
		subscales: id === 'hardiness12' ? groups.map(({ name, items }) => ({
			name,
			value: items.reduce((sum, n) => sum + scored[n - 1], 0),
			max: 12,
			tone: 'neutral' as const
		})) : [],
		severity: id === 'hardiness12'
			? total <= 10 ? 'Низкая жизнестойкость (скрининг)' : total <= 17 ? 'Сниженная жизнестойкость (скрининг)' : 'Выше порога сниженной жизнестойкости'
			: id === 'pss10' ? 'Суммарный балл воспринимаемого стресса' : 'Суммарный балл резилентности'
	};
}
