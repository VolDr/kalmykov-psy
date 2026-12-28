import type { ServicePrices } from '#lib/pricing.js';
import { educationGroups } from './education.js';

export const practicePages = {
	it: {
		title: 'Психолог для IT-специалистов и разработчиков — Андрей Калмыков',
		description: 'Онлайн-консультации психолога с опытом веб-разработки. Выгорание, страх ревью, переход в тимлиды и сомнения в выборе профессии. Формат и стоимость.',
		service: 'Психологические консультации для IT-специалистов'
	},
	procrastination: {
		title: 'Психолог при прокрастинации онлайн — Андрей Калмыков',
		description: 'Что можно сделать, если трудно начать задачу, закончить правки или отправить работу. Пример консультации, опросники, цены и запись онлайн.',
		service: 'Психологическое консультирование при прокрастинации'
	},
	home: {
		title: 'Андрей Калмыков — психолог онлайн | КПТ и ACT',
		description:
			'Онлайн-консультации психолога при выгорании, тревоге, прокрастинации и перфекционизме. Образование, подход к работе, стоимость и запись на встречу.',
		service: 'Индивидуальные консультации психолога онлайн'
	},
	burnout: {
		title: 'Психолог при выгорании на работе — Андрей Калмыков',
		description:
			'Помогаю IT-специалистам и руководителям справляться с профессиональным выгоранием. Как проходят онлайн-консультации, стоимость и запись на встречу.',
		service: 'Психологическое консультирование при профессиональном выгорании'
	}
};

export type PracticePage = keyof typeof practicePages;

export function practiceJsonLd(kind: PracticePage, url: string, prices: ServicePrices) {
	const home = new URL('/', url).href;
	const meta = practicePages[kind];
	const person = {
		'@type': 'Person',
		'@id': home + '#person',
		name: 'Андрей Калмыков',
		url: home,
		image: home + 'main.webp',
		jobTitle: 'Психолог-консультант',
		knowsLanguage: 'ru',
		knowsAbout: [
			'Профессиональное выгорание',
			'Прокрастинация',
			'Тревога',
			'Депрессия',
			'Перфекционизм',
			'Когнитивно-поведенческая терапия',
			'Терапия принятия и ответственности'
		],
		hasCredential: educationGroups
			.filter((group) =>
				['Основное образование', 'Подходы', 'Специализации'].includes(group.category)
			)
			.flatMap((group) =>
				group.items
					.filter((item) => item.completed && item.diploma)
					.map((item) => ({
						'@type': 'EducationalOccupationalCredential',
						name: item.title,
						description: item.details
					}))
			),
		sameAs: ['https://www.b17.ru/kalmykov_andrei/', 'https://t.me/kalmykov_psy']
	};
	const service = {
		'@type': 'Service',
		'@id': url + '#service',
		url,
		name: meta.service,
		serviceType: meta.service,
		description: meta.description,
		provider: { '@id': person['@id'] },
		areaServed: { '@type': 'Country', name: 'Россия' },
		offers: [
			{ name: 'Консультация психолога, 50 минут', price: prices.single, url: home + 'booking' },
			{
				name: 'Пакет из 4 консультаций',
				price: prices.package,
				url: home + 'booking?type=package'
			},
			{ name: 'Встреча-знакомство, 20–25 минут', price: 0, url: home + 'booking?acquaintance' }
		].map((offer) => ({ '@type': 'Offer', priceCurrency: 'RUB', ...offer }))
	};
	const page = {
		'@type': kind === 'home' ? 'ProfilePage' : 'WebPage',
		'@id': url + '#page',
		url,
		name: meta.title,
		description: meta.description,
		inLanguage: 'ru-RU',
		mainEntity: { '@id': kind === 'home' ? person['@id'] : service['@id'] },
		author: { '@id': person['@id'] }
	};
	return JSON.stringify({
		'@context': 'https://schema.org',
		'@graph': [page, person, service]
	}).replace(/</g, '\\u003c');
}
