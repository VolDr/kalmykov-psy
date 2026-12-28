import { browser } from '$app/env';

import { activeVisit } from './aiTraffic.js';

const COUNTER_ID = 105424317;

// session_id живёт в sessionStorage — один на вкладку
function sessionId() {
	if (!browser) return '';
	try {
		const id = sessionStorage.getItem('sid') ?? crypto.randomUUID();
		sessionStorage.setItem('sid', id);
		return id;
	} catch {
		return '';
	}
}

export function reachGoal(goal: string, params?: Record<string, unknown>) {
	if (!browser) return;

	// Яндекс Метрика
	if (typeof window.ym === 'function') {
		window.ym(COUNTER_ID, 'reachGoal', goal, params);
	}

	// Идентификатор визита остаётся только в своей базе.
	const visit = [
		'booking_page_open',
		'acquaintance_booking_confirmed',
		'booking_payment_success'
	].includes(goal)
		? activeVisit()
		: null;
	fetch('/api/analytics', {
		method: 'POST',
		keepalive: true,
		headers: { 'Content-Type': 'application/json' },
		body: JSON.stringify({
			goal,
			sessionId: sessionId(),
			page: window.location.pathname,
			params: visit ? { ...params, aiVisit: visit.id } : (params ?? null)
		})
	}).catch(() => {}); // тихо глотаем ошибки — аналитика не должна ломать UX
}
