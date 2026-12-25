import type { RequestEvent } from '@sveltejs/kit';
import { readFileSync } from 'node:fs';
import { createHash, randomUUID } from 'node:crypto';
import { PGlite } from '@electric-sql/pglite';
import { drizzle } from 'drizzle-orm/pglite';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { emptyProtocol } from '#lib/data/interview.js';
import { forms, scales } from '#lib/data/interview-v4.js';
import { renderInterviewMarkdown } from './interview-markdown.server.js';
import { probes } from './interview-prompts.server.js';

vi.mock('../../index.js', () => ({
	get db() {
		return adapter;
	}
}));
import {
	getInterviewExport,
	checkParticipant,
	checkProtocol,
	createInterview,
	deleteInterview,
	getAdminInterviews,
	getProtocolAnswers,
	getParticipant,
	getProtocol,
	replaceInterviewToken,
	revokeInterviewToken,
	saveParticipant,
	saveProtocol
} from './interview.server.js';

const pg = new PGlite();
const adapter = drizzle(pg);
const migration = readFileSync('drizzle/manual/20261224_cognitive_interviews.sql', 'utf8');
const read = (file: string) => readFileSync(`drizzle/${file}`, 'utf8');
const url = new URL('https://example.test/translate/interview');
function event(
	params: Record<string, string>,
	username: string | null = null,
	body?: unknown,
	origin = url.origin
) {
	return {
		params,
		locals: { user: username ? { username } : null },
		url,
		request: new Request(
			url,
			body === undefined
				? undefined
				: {
						method: 'POST',
						headers: { origin, 'content-type': 'application/json' },
						body: JSON.stringify(body)
					}
		)
	} as unknown as RequestEvent;
}
const participant = {
	consent: true,
	age: '',
	gender: '',
	education: '',
	answers: { '1': 2, '2': null }
};
const create = (
	user = 'author',
	number = 1,
	form: 'M' | 'F' = 'M',
	participationConfirmed = true
) => createInterview(event({}, user), { number, form, days: 7, participationConfirmed });

beforeAll(async () => {
	await pg.exec(migration);
});
afterAll(async () => {
	await pg.close();
});

describe('cognitive interview v4 at the database boundary', () => {
	it('applies twice above the checked-in rate and translation migrations without altering existing rows', async () => {
		const baseline = new PGlite();
		try {
			await baseline.exec(read('0022_security_rate_limits.sql'));
			await baseline.exec(read('0024_translation_docs.sql'));
			await baseline.exec(read('0025_translation_save_versions.sql'));
			const before = await baseline.query(
				'SELECT id, title, items, guide FROM translation_docs ORDER BY id'
			);
			expect(before.rows).not.toHaveLength(0);
			await baseline.exec(migration);
			await baseline.exec(migration);
			expect(
				(await baseline.query('SELECT id, title, items, guide FROM translation_docs ORDER BY id'))
					.rows
			).toEqual(before.rows);
			expect((await baseline.query('SELECT * FROM cognitive_interviews')).rows).toEqual([]);
		} finally {
			await baseline.close();
		}
	});

	it('uses the 30 v4 forms with the correct 1–6 scale and only six gender-specific items', () => {
		expect(forms.M).toHaveLength(30);
		expect(forms.F).toHaveLength(30);
		expect(forms.M.flatMap((item, index) => (item !== forms.F[index] ? [index + 1] : []))).toEqual([
			2, 3, 14, 20, 23, 26
		]);
		expect(scales.M).toEqual([
			'Совершенно не согласен',
			'Скорее не согласен',
			'Немного не согласен',
			'Немного согласен',
			'Скорее согласен',
			'Полностью согласен'
		]);
	});

	// Independent reference: v4 participant pages 1–2 and interviewer pages 4–7, both forms.
	// SHA-256 over 30 ordered, unnumbered strings joined by LF, folding PDF line wraps to spaces.
	it('matches every statement and its separately transcribed probe in the two v4 source forms', () => {
		const hash = (lines: readonly string[]) =>
			createHash('sha256').update(lines.join('\n')).digest('hex');
		expect([hash(forms.M), hash(probes.M), hash(forms.F), hash(probes.F)]).toEqual([
			'ca97a0cd247a6561d8164ca29512ff036eb30c7212d9596efcaca52f450281ec',
			'a07d52f59e349eced3f129ccb5c8c0f2b7de0910003720e09e6348e39e275a4d',
			'f5f2202a1b67a5cacceb84c9d22b0fcda7fdcdd7c8eb9a65faf5e72d7939e362',
			'd76f52864f9bbb75576ca405e606f5394a98d2827851dfec6df032c16ddb7ced'
		]);
	});

	it.each(['M', 'F'] as const)(
		'restores exactly the legacy %s display without changing the saved session',
		async (form) => {
			const { id, token } = await create('author', form === 'M' ? 93 : 94, form);
			expect((await getProtocol(event({ id }, 'author'))).issuedItemText).toEqual({});
			const original = [...forms[form]] as string[];
			original[8] =
				'Когда мне нужно сделать что-то важное, я ловлю себя на том, что вместо этого занимаюсь кучей';
			original[9] =
				'Когда у меня появляются тяжелые воспоминания, я стараюсь переключить внимание на что-то';
			const saved = { ...participant, answers: { '9': 4, '10': 2 } };
			await saveParticipant(
				event({ token }, null, { revision: 0, operation: randomUUID(), value: saved })
			);
			const notes = {
				...emptyProtocol(),
				participationConfirmed: true,
				notes: { '10': { codes: ['П'], during: 'во время', after: 'после' } }
			};
			await saveProtocol(
				event({ id }, 'author', { revision: 0, operation: randomUUID(), value: notes })
			);
			await pg.query(
				"UPDATE cognitive_interviews SET questionnaire = jsonb_set(questionnaire, '{items}', $1::jsonb), finished_at = now() WHERE id = $2",
				[JSON.stringify(original), id]
			);
			const raw = () =>
				pg.query('SELECT * FROM cognitive_interviews WHERE id = $1', [id]).then((r) => r.rows);
			const before = await raw();
			for (let reload = 0; reload < 2; reload++) {
				const shown = await getParticipant(event({ token }));
				const protocol = await getProtocol(event({ id }, 'author'));
				expect(shown.questionnaire.items).toEqual(forms[form]);
				expect(protocol.questionnaire.items).toEqual(forms[form]);
				expect(protocol.issuedItemText).toEqual({ 9: original[8], 10: original[9] });
				expect(shown.value.answers).toEqual(saved.answers);
				expect(protocol.value.notes).toEqual(notes.notes);
			}
			expect(await raw()).toEqual(before);
			original[8] = 'Другая редакция.';
			await pg.query(
				"UPDATE cognitive_interviews SET questionnaire = jsonb_set(questionnaire, '{items}', $1::jsonb) WHERE id = $2",
				[JSON.stringify(original), id]
			);
			expect((await getParticipant(event({ token }))).questionnaire.items[8]).toBe(original[8]);
			await pg.query(
				"UPDATE cognitive_interviews SET form_version = 'other-test-version' WHERE id = $1",
				[id]
			);
			expect((await getParticipant(event({ token }))).questionnaire.items).toEqual(original);
			expect((await getProtocol(event({ id }, 'author'))).issuedItemText).toEqual({});
		}
	);

	it('uses feminine labels on new and previously issued forms without rewriting the legacy snapshot', async () => {
		const masculine = await create('author', 91, 'M');
		const feminine = await create('author', 92, 'F');
		const readScale = async ({ id, token }: { id: string; token: string }) => [
			(await getParticipant(event({ token }))).questionnaire.scale,
			(await getProtocol(event({ id }, 'author'))).questionnaire.scale
		];
		const storedScale = async (id: string) =>
			(
				await pg.query<{ scale: string[] }>(
					"SELECT questionnaire->'scale' AS scale FROM cognitive_interviews WHERE id = $1",
					[id]
				)
			).rows[0]?.scale;
		const expected = [
			'Совершенно не согласна',
			'Скорее не согласна',
			'Немного не согласна',
			'Немного согласна',
			'Скорее согласна',
			'Полностью согласна'
		];
		expect(await readScale(masculine)).toEqual([scales.M, scales.M]);
		expect(await readScale(feminine)).toEqual([expected, expected]);
		expect(await storedScale(feminine.id)).toEqual(expected);
		await pg.query(
			"UPDATE cognitive_interviews SET questionnaire = jsonb_set(questionnaire, '{scale}', $1::jsonb) WHERE id = $2",
			[JSON.stringify(scales.M), feminine.id]
		);
		expect(await readScale(feminine)).toEqual([expected, expected]);
		expect(await storedScale(feminine.id)).toEqual(scales.M);
		expect((await getParticipant(event({ token: feminine.token }))).questionnaire.items).toEqual(
			forms.F
		);
	});

	it('exports a single saved questionnaire and interview as private, inert Markdown', async () => {
		const { id, token } = await create('export-owner', 102, 'F');
		const safeNote = 'Дословная запись\n## Не заголовок\n![не ссылка](image.png)';
		await saveParticipant(
			event({ token }, null, {
				revision: 0,
				operation: randomUUID(),
				value: { ...participant, age: '34', education: 'высшее', answers: { 1: 2, 2: null } }
			})
		);
		const value = {
			...emptyProtocol(),
			participationConfirmed: true,
			notes: { 1: { codes: ['П', 'У'], during: safeNote, after: 'после уточнения' } },
			paraphrases: { 7: 'пересказ семь', 13: 'тринадцать', 23: 'двадцать три' },
			scaleDiscussion: 'сравнение шкалы',
			alternative7: 'реакция семь',
			alternative13: 'реакция тринадцать',
			alternativeA: 'реакция А',
			alternativeB: 'реакция Б',
			alternativePreference: 'выбор формулировки',
			closing: 'завершение'
		};
		await saveProtocol(
			event({ id }, 'export-owner', { revision: 0, operation: randomUUID(), value })
		);
		const rows = () =>
			pg.query('SELECT * FROM cognitive_interviews WHERE id=$1', [id]).then((x) => x.rows);
		const before = await rows();
		const read = async () =>
			renderInterviewMarkdown(await getInterviewExport(event({ id }, 'export-owner')));
		const md = await read();
		expect(md.match(/^### Пункт \d+$/gm)).toHaveLength(30);
		expect(md).toContain('2 — Скорее не согласна');
		expect(md).toContain('Пропущено');
		expect(md).toContain('Нет сохранённого ответа');
		for (const text of [
			'34',
			'высшее',
			'Долгая пауза; Просьба пояснить',
			'после уточнения',
			...Object.values(value.paraphrases),
			value.alternative7,
			value.alternative13,
			value.alternativeA,
			value.alternativeB,
			value.alternativePreference,
			value.scaleDiscussion,
			value.closing
		])
			expect(md).toContain(text);
		expect(md).toContain('Б → А');
		expect(md).toContain('    ## Не заголовок\n    ![не ссылка](image.png)');
		expect(md).not.toContain(id);
		expect(md).not.toContain(token);
		expect(md).not.toContain('export-owner');
		expect(await read()).toBe(md);
		for (const e of [
			event({ id }),
			event({ id }, 'secondary-owner'),
			event({ id: randomUUID() }, 'export-owner'),
			event({ id: token }, 'export-owner')
		])
			await expect(getInterviewExport(e)).rejects.toMatchObject({ status: 404 });
		expect(await rows()).toEqual(before);
	});
	it('keeps protocols private and bounds role by session owner, not just login', async () => {
		const { id, token } = await create();
		const other = await create('other', 2, 'F');
		expect((await getAdminInterviews(event({}, 'other'))).map(({ id }) => id)).toEqual([other.id]);
		await expect(getProtocolAnswers(event({ id }))).rejects.toMatchObject({ status: 404 });
		await expect(getProtocol(event({ id }, 'other'))).rejects.toMatchObject({ status: 404 });
		await expect(
			saveProtocol(
				event({ id }, 'other', { revision: 0, operation: randomUUID(), value: emptyProtocol() })
			)
		).rejects.toMatchObject({ status: 404 });
		const data = {
			...emptyProtocol(),
			instruction: 'synthetic note',
			participationConfirmed: true
		};
		expect(
			(
				await saveProtocol(
					event({ id }, 'author', { revision: 0, operation: randomUUID(), value: data })
				)
			).status
		).toBe(200);
		expect((await getProtocol(event({ id }, 'author'))).value.instruction).toBe('synthetic note');
		expect(JSON.stringify(await getParticipant(event({ token })))).not.toContain('synthetic note');
		expect(JSON.stringify(await getProtocolAnswers(event({ id }, 'author')))).not.toContain(
			'synthetic note'
		);
		expect(JSON.stringify(await getProtocolAnswers(event({ id }, 'author')))).not.toContain(token);
		const selection = {
			revision: 0,
			operation: randomUUID(),
			value: { ...participant, age: '31' }
		};
		await saveParticipant(event({ token }, null, selection));
		expect(await getProtocolAnswers(event({ id }, 'author'))).toEqual({
			answers: participant.answers,
			revision: 1
		});
		await expect(getProtocolAnswers(event({ id }, 'other'))).rejects.toMatchObject({ status: 404 });
		expect((await getParticipant(event({ token: other.token }))).questionnaire.items).toEqual(
			forms.F
		);
	});

	it('serializes competing writes, acknowledges a retry and never finalizes partial answers', async () => {
		const { id, token } = await create();
		const operation = randomUUID();
		const body = { revision: 0, operation, value: participant, finish: false };
		const accepted = await saveParticipant(event({ token }, null, body));
		expect(accepted.status).toBe(200);
		expect((await saveParticipant(event({ token }, null, body))).status).toBe(200);
		const change = {
			...body,
			revision: 1,
			operation: randomUUID(),
			value: { ...participant, answers: { ...participant.answers, '1': 6 } }
		};
		const stale = { ...body, revision: 1, operation: randomUUID() };
		const results = await Promise.all([
			saveParticipant(event({ token }, null, change)),
			saveParticipant(event({ token }, null, stale))
		]);
		expect(results.map((result) => result.status).sort()).toEqual([200, 409]);
		const live = await getProtocolAnswers(event({ id }, 'author'));
		expect(live.revision).toBe(2);
		expect((await getParticipant(event({ token }))).finishedAt).toBeNull();
		await expect(
			saveParticipant(
				event({ token }, null, { ...change, revision: 2, operation: randomUUID(), finish: true })
			)
		).rejects.toMatchObject({ status: 400 });
		expect(live.answers).toEqual({ '1': 6, '2': null });
		expect((await getParticipant(event({ token }))).value).not.toHaveProperty('consent');
	});

	it('rejects invalid numbers and payloads, wrong origin, expiration, rotation and revocation', async () => {
		const { id, token } = await create();
		await expect(getParticipant(event({ token: 'not-a-token' }))).rejects.toMatchObject({
			status: 404
		});
		const body = { revision: 0, operation: randomUUID(), value: participant, finish: false };
		await expect(
			saveParticipant(event({ token }, null, body, 'https://other.example'))
		).rejects.toMatchObject({ status: 403 });
		await expect(
			saveParticipant(
				event({ token }, null, { ...body, value: { ...participant, answers: { '31': 7 } } })
			)
		).rejects.toMatchObject({ status: 400 });
		await expect(
			saveParticipant(
				event({ token }, null, { ...body, value: { ...participant, consent: false } })
			)
		).rejects.toMatchObject({ status: 400 });
		await pg.query('UPDATE cognitive_interviews SET expires_at = now() WHERE id = $1', [id]);
		await expect(getParticipant(event({ token }))).rejects.toMatchObject({ status: 404 });
		const rotated = await replaceInterviewToken(event({}, 'author'), id, 7);
		await expect(getParticipant(event({ token }))).rejects.toMatchObject({ status: 404 });
		expect((await saveParticipant(event({ token: rotated.token }, null, body))).status).toBe(200);
		await revokeInterviewToken(event({}, 'author'), id);
		await expect(
			saveParticipant(event({ token: rotated.token }, null, body))
		).rejects.toMatchObject({ status: 404 });
		expect((await getProtocolAnswers(event({ id }, 'author'))).answers).toEqual(
			participant.answers
		);
	});
	it('opens immediately but requires explicit interviewer consent before collecting data', async () => {
		const { id, token } = await create('author', 43, 'M', false);
		const selection = { revision: 0, operation: randomUUID(), value: participant };
		expect((await getParticipant(event({ token }))).questionnaire.items).toHaveLength(30);
		expect((await checkParticipant(event({ token }))).status).toBe(204);
		await expect(saveParticipant(event({ token }, null, selection))).rejects.toMatchObject({
			status: 423
		});
		expect((await getProtocolAnswers(event({ id }, 'author'))).answers).toEqual({});
		const audioOnly = { ...emptyProtocol(), audio: 'agreed' };
		await saveProtocol(
			event({ id }, 'author', { revision: 0, operation: randomUUID(), value: audioOnly })
		);
		await expect(saveParticipant(event({ token }, null, selection))).rejects.toMatchObject({
			status: 423
		});
		await saveProtocol(
			event({ id }, 'author', {
				revision: 1,
				operation: randomUUID(),
				value: { ...audioOnly, participationConfirmed: true }
			})
		);
		expect((await saveParticipant(event({ token }, null, selection))).status).toBe(200);
		expect((await getProtocolAnswers(event({ id }, 'author'))).answers).toEqual(
			participant.answers
		);
	});

	it('hard-deletes only the owned session and never restores it from stale/concurrent writes', async () => {
		const { id, token } = await create('author', 52);
		const other = await create('author', 52); // even another session with the same participant number is separate
		const write = { revision: 0, operation: randomUUID(), value: { ...participant, age: '31' } };
		await saveParticipant(event({ token }, null, write));
		const draft = {
			...emptyProtocol(),
			instruction: 'synthetic-only note',
			participationConfirmed: true
		};
		await saveProtocol(
			event({ id }, 'author', { revision: 0, operation: randomUUID(), value: draft })
		);
		await expect(deleteInterview(event({}, 'other'), id)).rejects.toMatchObject({ status: 404 });
		await expect(deleteInterview(event({}, null), id)).rejects.toMatchObject({ status: 404 });
		const concurrent = [
			saveParticipant(event({ token }, null, { ...write, revision: 1, operation: randomUUID() })),
			saveProtocol(event({ id }, 'author', { revision: 1, operation: randomUUID(), value: draft })),
			deleteInterview(event({}, 'author'), id)
		];
		expect((await Promise.allSettled(concurrent))[2].status).toBe('fulfilled');
		expect((await pg.query('SELECT * FROM cognitive_interviews WHERE id = $1', [id])).rows).toEqual(
			[]
		);
		await expect(getParticipant(event({ token }))).rejects.toMatchObject({ status: 404 });
		await expect(checkParticipant(event({ token }))).rejects.toMatchObject({ status: 404 });
		await expect(getProtocolAnswers(event({ id }, 'author'))).rejects.toMatchObject({
			status: 404
		});
		await expect(checkProtocol(event({ id }, 'author'))).rejects.toMatchObject({ status: 404 });
		await expect(saveParticipant(event({ token }, null, write))).rejects.toMatchObject({
			status: 404
		});
		await expect(
			saveProtocol(event({ id }, 'author', { revision: 1, operation: randomUUID(), value: draft }))
		).rejects.toMatchObject({ status: 404 });
		expect((await checkParticipant(event({ token: other.token }))).status).toBe(204);
	});
});
