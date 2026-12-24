import { parseTranslationChanges } from '#lib/data/translation.js';
import { getDocByToken, saveChanges } from '#lib/server/translations.server.js';
import type { RequestHandler } from './$types';
import { isReviewChoice } from '#lib/data/translation-reconciliation.js';
import { expertChangeError, expertStorageKeys } from '#lib/data/translation-expert.js';

const noStore = { 'Cache-Control': 'no-store' };

// Тело читаем как текст: при закрытии вкладки клиент шлёт keepalive-запрос.
export const POST: RequestHandler = async ({ params, request, getClientAddress }) => {
	const doc = await getDocByToken(params.token);
	if (!doc || doc.kind === 'consensus' || doc.kind === 'expert-admin')
		return Response.json({ ok: false, error: 'Не найдено' }, { status: 404, headers: noStore });

	let raw: unknown;
	try {
		raw = JSON.parse(await request.text());
	} catch {
		return Response.json(
			{ ok: false, error: 'Некорректный запрос' },
			{ status: 400, headers: noStore }
		);
	}

	const keys =
		doc.kind === 'expert'
			? expertStorageKeys(doc.items)
			: new Set(doc.items.map((item) => item.key));
	const parsed = parseTranslationChanges(raw, keys);
	if (!parsed.ok) return Response.json(parsed, { status: 400, headers: noStore });
	if (doc.kind === 'expert') {
		if (
			parsed.changes.some((change) => change.field === 'comment' || change.key.endsWith('/rewrite'))
		)
			return Response.json(
				{
					ok: false,
					error:
						'Страница устарела. Обновите её: замечания и новые формулировки теперь находятся в обсуждении.'
				},
				{ status: 400, headers: noStore }
			);
		const problem = parsed.changes
			.map((change) => expertChangeError(change, doc.items))
			.find(Boolean);
		if (problem)
			return Response.json({ ok: false, error: problem }, { status: 400, headers: noStore });
	}
	if (
		doc.kind === 'review' &&
		parsed.changes.some((change) => change.field === 'translation' && !isReviewChoice(change.value))
	)
		return Response.json(
			{ ok: false, error: 'Выберите вариант 1 или 2' },
			{ status: 400, headers: noStore }
		);

	// Комментарии участников согласования хранятся отдельным обсуждением (/comments).
	// Старая открытая вкладка не должна молча сохранять их в прежнее поле.
	if (doc.kind === 'review' && parsed.changes.some((change) => change.field === 'comment'))
		return Response.json(
			{
				ok: false,
				error: 'Страница устарела. Обновите её — неотправленный комментарий появится в поле нового'
			},
			{ status: 400, headers: noStore }
		);

	const results = await saveChanges(doc.id, parsed.changes, {
		ip: getClientAddress(),
		userAgent: request.headers.get('user-agent')?.slice(0, 300) ?? null
	});
	const conflict = results.some((result) => result.status === 'conflict');
	return Response.json(
		{ ok: !conflict, results },
		{ status: conflict ? 409 : 200, headers: noStore }
	);
};
