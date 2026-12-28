import { describe, expect, it, vi, afterEach } from 'vitest';
import { nextVisit, recordEntry } from '../aiTraffic.js';
import { aiReport } from './aiReport.js';

const url = new URL('https://kalmykov-psy.ru/');
const visit = { id: 'tab', source: 'ChatGPT', last: 100 } as const;

describe('AI referral attribution', () => {
	afterEach(() => {
		vi.unstubAllGlobals();
	});

	it('accepts a source tag or a recognised host, not a lookalike or conflicting campaign', () => {
		expect(nextVisit(new URL('?utm_source=ChatGPT.com', url), '', null, 100)?.source).toBe(
			'ChatGPT'
		);
		expect(nextVisit(url, 'https://www.perplexity.ai/search', null, 100)?.source).toBe(
			'Perplexity'
		);
		expect(nextVisit(url, 'https://notchatgpt.com', null, 100)).toBeNull();
		expect(
			nextVisit(new URL('?utm_source=newsletter', url), 'https://chatgpt.com', visit, 101)
		).toBeNull();
	});
	it('retains the same visit for internal navigation and expires after 30 minutes', () => {
		expect(nextVisit(url, '', visit, 200)?.id).toBe('tab');
		expect(nextVisit(url, 'https://chatgpt.com', visit, 200)?.id).toBe('tab');
		expect(nextVisit(url, '', visit, 1800100)).toBeNull();
		expect(nextVisit(url, 'https://example.org', visit, 200)).toBeNull();
	});
	it('sends one entry, never a questionnaire identifier or full referrer', () => {
		const ym = vi.fn();
		vi.stubGlobal('window', { ym });
		const request = vi.fn().mockResolvedValue({});
		const values = new Map<string, string>();
		vi.stubGlobal('fetch', request);
		vi.stubGlobal('sessionStorage', {
			getItem: (key: string) => values.get(key),
			setItem: (key: string, value: string) => values.set(key, value)
		});
		recordEntry(new URL('/admin?utm_source=chatgpt.com', url), '');
		recordEntry(
			new URL('/questionnaires/phq9?utm_source=chatgpt.com&test=private', url),
			'https://chatgpt.com/c/private'
		);
		recordEntry(new URL('/booking', url), '');
		expect(ym.mock.calls).toEqual([
			[105424317, 'params', { ai_source: 'ChatGPT', ai_landing: '/questionnaires' }],
			[105424317, 'reachGoal', 'ai_entry']
		]);
		expect(request).toHaveBeenCalledTimes(1);
		const body = request.mock.calls[0][1].body;
		expect(JSON.parse(body)).toMatchObject({
			page: '/questionnaires',
			params: { source: 'ChatGPT' }
		});
		expect(body).not.toMatch(/phq9|private/);
	});
	it('deduplicates success events, excludes unrelated payments and does not count an open as a booking', () => {
		const event = (goal: string, visit: string) => ({
			goal,
			visit,
			source: 'ChatGPT',
			page: '/burnout'
		});
		const result = aiReport([
			event('ai_entry', 'a'),
			event('booking_page_open', 'a'),
			event('ai_entry', 'b'),
			event('booking_page_open', 'b'),
			event('acquaintance_booking_confirmed', 'a'),
			event('booking_payment_success', 'a'),
			event('booking_payment_success', 'a'),
			event('single_payment_success', 'b'),
			event('booking_payment_success', 'other')
		]);
		expect(result).toEqual([
			{ source: 'ChatGPT', page: '/burnout', visits: 2, opens: 2, intro: 1, paid: 1, converted: 1 }
		]);
	});
});
