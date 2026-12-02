import { stressScales, type StressScaleId } from './stress.js';

export type StressForm = {
	source: string;
	instruction: string;
	stem?: string;
	items: readonly { sourceNumber: number; text: string }[];
};

// Exact Russian wording transcribed from the three PDFs supplied by the site owner.
// Source attribution is not a claim that separate reproduction permission was obtained.
export const stressForms: Record<StressScaleId, StressForm> = {
	pss10: {
		source: 'Золотарева, 2023, с. 41–42, DOI 10.17759/cpse.2023120102',
		instruction: 'Оцените, пожалуйста, как часто в течение прошедшего месяца Вы испытывали те или иные мысли и чувства, используя следующую шкалу ответов: 0 — «никогда», 1 — «почти никогда», 2 — «иногда», 3 — «часто», 4 — «очень часто».',
		stem: 'В течение прошедшего месяца как часто Вы…',
		items: [
			{ sourceNumber: 1, text: '… расстраивались из-за того, что происходило неожиданно?' },
			{ sourceNumber: 2, text: '… чувствовали, что не способны контролировать важные моменты своей жизни?' },
			{ sourceNumber: 3, text: '… нервничали и испытывали стресс?' },
			{ sourceNumber: 6, text: '… чувствовали уверенность в своей способности справляться с личными проблемами?' },
			{ sourceNumber: 7, text: '… чувствовали, что все идет так, как это нужно Вам?' },
			{ sourceNumber: 8, text: '… обнаруживали, что не можете справиться со всем, что Вам приходилось делать?' },
			{ sourceNumber: 9, text: '… могли контролировать свою раздражительность?' },
			{ sourceNumber: 10, text: '… чувствовали, что находитесь на вершине успеха?' },
			{ sourceNumber: 11, text: '… злились из-за того, что происходило без контроля с Вашей стороны?' },
			{ sourceNumber: 14, text: '… чувствовали, что Вам не преодолеть всех скопившихся трудностей?' }
		]
	},
	brs: {
		source: 'Маркова, Александрова, Золотарева, 2022, с. 75, DOI 10.11621/npj.2022.0106',
		instruction: 'Пожалуйста, укажите, в какой степени Вы согласны с каждым из предложенных утверждений, используя следующую шкалу ответов: 1 = «категорически не согласен», 2 = «не согласен», 3 = «отношусь нейтрально», 4 = «согласен», 5 = «полностью согласен».',
		items: [
			{ sourceNumber: 1, text: 'Я довольно быстро прихожу в себя после неудач и жизненных трудностей.' },
			{ sourceNumber: 2, text: 'Я тяжело переживаю стрессовые ситуации.' },
			{ sourceNumber: 3, text: 'Мне не нужно много времени, чтобы оправиться после стрессовой ситуации.' },
			{ sourceNumber: 4, text: 'Я с трудом восстанавливаюсь, после того как случается что-то плохое.' },
			{ sourceNumber: 5, text: 'Обычно я справляюсь с проблемными ситуациями без лишних переживаний.' },
			{ sourceNumber: 6, text: 'Мне нужно много времени, чтобы вернуться в форму после серьезных жизненных неудач.' }
		]
	},
	hardiness12: {
		source: 'Осин, 2013, с. 57, приложения 1–2',
		instruction: 'Ответьте, пожалуйста, на следующие вопросы, отмечая галочкой тот ответ, который наилучшим образом отражает Ваше мнение.',
		items: [
			{ sourceNumber: 1, text: 'Иногда мне кажется, что никому нет до меня дела.' },
			{ sourceNumber: 2, text: 'Мои мечты редко сбываются.' },
			{ sourceNumber: 3, text: 'Порой мне кажется, что все мои усилия тщетны.' },
			{ sourceNumber: 4, text: 'Иногда я чувствую себя лишним даже в кругу друзей.' },
			{ sourceNumber: 5, text: 'Я часто сожалею о том, что уже сделано.' },
			{ sourceNumber: 6, text: 'Возникающие проблемы часто кажутся мне неразрешимыми.' },
			{ sourceNumber: 7, text: 'Мне кажется, я не живу полной жизнью, а только играю роль.' },
			{ sourceNumber: 8, text: 'Иногда меня пугают мысли о будущем.' },
			{ sourceNumber: 9, text: 'Бывает, на меня наваливается столько проблем, что просто руки опускаются.' },
			{ sourceNumber: 10, text: 'Мне кажется, жизнь проходит мимо меня.' },
			{ sourceNumber: 11, text: 'Мне кажется, если бы в прошлом у меня было меньше разочарований и невзгод, мне было бы сейчас легче жить на свете.' },
			{ sourceNumber: 12, text: 'Я всегда уверен, что смогу воплотить в жизнь то, что задумал.' }
		]
	}
};

export function validateStressForm(id: StressScaleId, form: StressForm): boolean {
	const numbers = stressScales[id].numbers;
	return Boolean(form.source.trim() && form.instruction.trim()) &&
		form.items.length === numbers.length &&
		form.items.every((item, index) => item.sourceNumber === numbers[index] && item.text.trim()) &&
		new Set(form.items.map((item) => item.text.trim())).size === numbers.length;
}
