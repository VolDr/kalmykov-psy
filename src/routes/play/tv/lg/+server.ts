import { listPublishedQuizzes } from '#lib/server/game-quizzes.server.js';
import type { RequestHandler } from './$types';

// Для старых телевизоров без поддержки современного JS основного сайта.
export const GET: RequestHandler = async () => {
	const items = (await listPublishedQuizzes())
		.map((q) => {
			const title = q.title
				.replaceAll('&', '&amp;')
				.replaceAll('<', '&lt;')
				.replaceAll('>', '&gt;');
			return `<button data-id="${Number(q.id)}">${title}<small>Вопросов — ${Number(q.questionCount)} · ${Number(q.timeLimit)} сек. на ответ</small></button>`;
		})
		.join('');
	return new Response(
		`<!doctype html><html lang="ru"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Квизы</title>
 <link rel="stylesheet" href="/quiz-tv/lg.css"><script defer src="/quiz-tv/lg.js"></script></head>
 <body><main><h1>Выберите викторину</h1><p>Откройте квиз кнопкой OK. Игроки подключатся по QR-коду.</p>
 ${items || '<p>Пока нет опубликованных викторин.</p>'}</main>
 <iframe title="Экран игры" allow="autoplay" hidden></iframe>
 <footer hidden><button id="action" disabled>Начать игру</button><button id="sound">Эффекты вкл.</button><button id="voice">Голос вкл.</button><button id="back">К выбору квиза</button></footer>
 <aside role="status"></aside></body></html>`,
		{
			headers: {
				'Content-Type': 'text/html; charset=utf-8',
				'Cache-Control': 'no-store',
				'X-Robots-Tag': 'noindex',
				'Content-Security-Policy':
					"default-src 'self'; frame-ancestors 'none'; base-uri 'none'; object-src 'none'"
			}
		}
	);
};
