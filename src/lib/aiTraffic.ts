const domains = [
	['chatgpt.com', 'ChatGPT'],
	['chat.openai.com', 'ChatGPT'],
	['perplexity.ai', 'Perplexity'],
	['claude.ai', 'Claude'],
	['gemini.google.com', 'Gemini'],
	['copilot.microsoft.com', 'Copilot'],
	['chat.deepseek.com', 'DeepSeek']
] as const;

export const sources = [...new Set(domains.map(([, source]) => source))];
type Source = (typeof sources)[number];
export type Visit = { source: Source; id: string; last: number };
const timeout = 30 * 60 * 1000;

export function nextVisit(
	url: URL,
	referrer: string,
	previous: Visit | null,
	now: number
): Visit | null {
	const current = previous && now - previous.last < timeout ? previous : null;
	let host = '';
	try {
		host = new URL(referrer).hostname;
	} catch {
		/* Нет внешнего адреса. */
	}
	const tag = url.searchParams.get('utm_source')?.trim().toLowerCase();
	const source = tag
		? domains.find(([domain, name]) => tag === domain || tag === name.toLowerCase())?.[1]
		: domains.find(([domain]) => host === domain || host.endsWith('.' + domain))?.[1];
	if (source && source !== current?.source) return { source, id: crypto.randomUUID(), last: now };
	if (tag && !source) return null;
	if (!source && host && host !== url.hostname && url.pathname !== '/booking/success') return null;
	return current ? { ...current, last: now } : null;
}

const key = 'ai-referral-v1';

export function activeVisit(): Visit | null {
	try {
		const visit: Visit | null = JSON.parse(sessionStorage.getItem(key) || 'null');
		return visit &&
			sources.includes(visit.source) &&
			typeof visit.id === 'string' &&
			Date.now() - visit.last < timeout
			? visit
			: null;
	} catch {
		return null;
	}
}

export function recordEntry(url: URL, referrer: string) {
	const eligible =
		/^\/(?:burnout|psychologist-for-it|procrastination|online-therapy|for-doctors|booking|questionnaires(?:\/[a-z0-9]+)?|articles(?:\/[^/]+)?)?$/.test(
			url.pathname
		);
	if (!eligible) return;
	try {
		const previous = activeVisit();
		const visit = nextVisit(url, referrer, previous, Date.now());
		if (!visit) {
			sessionStorage.removeItem(key);
			return;
		}
		sessionStorage.setItem(key, JSON.stringify(visit));
		if (previous?.id === visit.id) return;
		// Внутренний отчёт хранит раздел, без строки запроса, названия теста и ответов.
		const page = '/' + url.pathname.split('/')[1];
		void fetch('/api/analytics', {
			method: 'POST',
			keepalive: true,
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify({
				goal: 'ai_entry',
				page,
				params: { source: visit.source, aiVisit: visit.id }
			})
		}).catch(() => {});
		// Только нормализованные значения. ID визита остаётся в собственной БД.
		if (typeof window !== 'undefined' && typeof window.ym === 'function') {
			window.ym(105424317, 'params', { ai_source: visit.source, ai_landing: page });
			window.ym(105424317, 'reachGoal', 'ai_entry');
		}
	} catch {
		/* Ошибки аналитики не должны блокировать запись. */
	}
}
