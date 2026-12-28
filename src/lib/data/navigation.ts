export const navigationLinks: { label: string; link: string; external?: boolean }[] = [
	{
		label: 'Терапия выгорания',
		link: '/burnout'
	},
	{
		label: 'Процесс консультирования',
		link: '/online-therapy'
	},
	// {
	// 	label: 'Тест на уровень выгорания',
	// 	link: 'https://t.me/kalmykov_psy_bot',
	// 	external: true
	// },
	{
		label: 'Опросники',
		link: '/questionnaires'
	}
	// {
	// 	label: 'Экстренная помощь',
	// 	link: '/sos'
	// },
	// {
	// 	label: 'Врачам',
	// 	link: '/for-doctors'
	// }
];

export const anchorLinks = [
	{ label: 'запросы', link: '/burnout#requests' },
	{ label: 'причины', link: '/burnout#reasons' },
	{ label: 'подход', link: '/burnout#approach' },
	{ label: 'обо мне', link: '/burnout#about' },
	{ label: 'стоимость', link: '/burnout#pricing' },
	{ label: 'вопрос-ответ', link: '/burnout#faq' }
];

export const socialLinks = [
	// {
	// 	label: 'WhatsApp',
	// 	link: 'https://api.whatsapp.com/send?phone=79065378241',
	// 	ariaLabel: 'Написать в WhatsApp'
	// },
	{
		label: 'Telegram',
		link: 'https://t.me/m/VigSFNAqZGIy',
		ariaLabel: 'Написать в Telegram'
	}
];

export const footerInfo = {
	name: 'Калмыков Андрей Викторович',
	inn: 'ИНН 710710030502'
};

export const telegramChannel = {
	text: 'Мой тг-канал со всяким полезным —',
	link: 'https://t.me/kalmykov_psy'
};

export const footerLinks: typeof navigationLinks = [
	...navigationLinks,
	{ link: '/psychologist-for-it', label: 'Психолог для IT-специалистов' },
	{ link: '/procrastination', label: 'Прокрастинация' }
];
