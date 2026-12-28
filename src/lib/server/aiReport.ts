import { sources } from '../aiTraffic.js';

export const stages = [
	'ai_entry',
	'booking_page_open',
	'acquaintance_booking_confirmed',
	'booking_payment_success'
] as const;

type Event = { goal: string; visit: string | null; source: string | null; page: string | null };

export function aiReport(events: Event[]) {
	const visits = new Map<string, Set<string>>();
	const entries = new Map<string, Event>();
	for (const event of events) {
		const { visit, goal, source } = event;
		if (!visit) continue;
		if (goal === 'ai_entry' && sources.some((name) => name === source)) entries.set(visit, event);
		const goals = visits.get(visit) ?? new Set<string>();
		goals.add(goal);
		visits.set(visit, goals);
	}
	const groups = new Map<
		string,
		{
			source: string;
			page: string;
			visits: number;
			opens: number;
			intro: number;
			paid: number;
			converted: number;
		}
	>();
	for (const [id, entry] of entries) {
		const source = entry.source ?? '';
		const page = entry.page ?? '/';
		const key = source + ':' + page;
		const row = groups.get(key) ?? {
			source,
			page,
			visits: 0,
			opens: 0,
			intro: 0,
			paid: 0,
			converted: 0
		};
		const goals = visits.get(id);
		row.visits++;
		if (goals?.has('booking_page_open')) row.opens++;
		const intro = goals?.has('acquaintance_booking_confirmed');
		const paid = goals?.has('booking_payment_success');
		if (intro) row.intro++;
		if (paid) row.paid++;
		if (paid || intro) row.converted++;
		groups.set(key, row);
	}
	return [...groups.values()].sort((a, b) => b.visits - a.visits);
}
