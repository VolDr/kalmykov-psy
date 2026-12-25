import { error } from '@sveltejs/kit';
import type { RequestEvent } from '@sveltejs/kit';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { and, desc, eq, gt, isNull, sql } from 'drizzle-orm';
import { integer, jsonb, pgTable, text, timestamp, uuid } from 'drizzle-orm/pg-core';
import { db } from '../../index.js';
import { requireAuth } from './protected.js';
import { emptyProtocol, participantWrite, protocolWrite } from '#lib/data/interview.js';
import type { Participant, Protocol } from '#lib/data/interview.js';
import { forms, formVersion, instructions, scales, type Form } from '#lib/data/interview-v4.js';

// Defined alongside the dedicated manual migration, not generated from the incomplete old ledger.
const interviews = pgTable('cognitive_interviews', {
	id: uuid().primaryKey(),
	owner: text().notNull(),
	number: integer('participant_number').notNull(),
	form: text().$type<Form>().notNull(),
	formVersion: text('form_version').notNull(),
	questionnaire: jsonb()
		.$type<{ items: readonly string[]; scale: readonly string[]; instructions: string }>()
		.notNull(),
	digest: text('token_digest').notNull(),
	expiresAt: timestamp('expires_at', { withTimezone: true, mode: 'string' }).notNull(),
	revokedAt: timestamp('revoked_at', { withTimezone: true, mode: 'string' }),
	createdAt: timestamp('created_at', { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
	participant: jsonb('participant_data').$type<Partial<Participant>>().notNull(),
	participantRevision: integer('participant_revision').notNull(),
	participantOperation: uuid('participant_operation'),
	updatedAt: timestamp('participant_updated_at', { withTimezone: true, mode: 'string' }),
	finishedAt: timestamp('finished_at', { withTimezone: true, mode: 'string' }),
	protocol: jsonb('interviewer_data').$type<Partial<Protocol>>().notNull(),
	protocolRevision: integer('interviewer_revision').notNull(),
	protocolOperation: uuid('interviewer_operation')
});
const uuidPattern = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
const tokenPattern = /^[a-f0-9]{64}$/;
const now = () => new Date().toISOString();
const digest = (token: string) => createHash('sha256').update(token).digest('hex');
const owner = (event: RequestEvent) => {
	requireAuth(event);
	return event.locals.user?.username ?? notFound();
};
const notFound = (): never => error(404, 'Интервью не найдено или ссылка больше не действует.');
function owning(id: string | undefined, username: string) {
	if (!id || !uuidPattern.test(id)) return notFound();
	return and(eq(interviews.id, id), eq(interviews.owner, username));
}
function participating(token: string | undefined) {
	if (!token || !tokenPattern.test(token)) return notFound();
	return and(
		eq(interviews.digest, digest(token)),
		isNull(interviews.revokedAt),
		gt(interviews.expiresAt, sql`now()`)
	);
}
const publicColumns = {
	form: interviews.form,
	formVersion: interviews.formVersion,
	questionnaire: interviews.questionnaire,
	number: interviews.number,
	participant: interviews.participant,
	participantRevision: interviews.participantRevision,
	updatedAt: interviews.updatedAt,
	finishedAt: interviews.finishedAt
};
type PublicRow = Pick<typeof interviews.$inferSelect, keyof typeof publicColumns>;
// Two v4 statements lost their final printed line when a paper form was transcribed.
// Only repair the exact known legacy strings, at their own indices, when serving a view.
const legacyItems: Readonly<Record<number, string>> = {
	8: 'Когда мне нужно сделать что-то важное, я ловлю себя на том, что вместо этого занимаюсь кучей',
	9: 'Когда у меня появляются тяжелые воспоминания, я стараюсь переключить внимание на что-то'
};
function questionnaireForView(row: Pick<PublicRow, 'form' | 'formVersion' | 'questionnaire'>) {
	const { questionnaire } = row;
	if (row.formVersion !== formVersion) return questionnaire;
	const items = questionnaire.items.map((text, i) =>
		legacyItems[i] === text ? forms[row.form][i] : text
	);
	const oldFeminineScale =
		row.form === 'F' &&
		questionnaire.scale.length === scales.M.length &&
		scales.M.every((label, index) => questionnaire.scale[index] === label);
	return { ...questionnaire, items, scale: oldFeminineScale ? scales.F : questionnaire.scale };
}
const view = (row: PublicRow) => ({
	form: row.form,
	formVersion: row.formVersion,
	questionnaire: row.questionnaire,
	number: row.number,
	updatedAt: row.updatedAt,
	finishedAt: row.finishedAt,
	revision: row.participantRevision,
	value: {
		age: row.participant.age ?? '',
		gender: row.participant.gender ?? '',
		education: row.participant.education ?? '',
		answers: row.participant.answers ?? {}
	} satisfies Participant
});
// Only the interviewer's explicit confirmation permits saving participant data.
const consentRecorded = sql<boolean>`coalesce(${interviews.protocol} @> '{"participationConfirmed":true}'::jsonb, false)`;
const issueToken = (days: number) => {
	const token = randomBytes(32).toString('hex');
	return {
		token,
		digest: digest(token),
		expiresAt: new Date(Date.now() + days * 86_400_000).toISOString()
	};
};
export function getAdminInterviews(event: RequestEvent) {
	return db
		.select({
			id: interviews.id,
			number: interviews.number,
			form: interviews.form,
			createdAt: interviews.createdAt,
			expiresAt: interviews.expiresAt,
			revokedAt: interviews.revokedAt,
			participationConfirmed: consentRecorded,
			finishedAt: interviews.finishedAt
		})
		.from(interviews)
		.where(eq(interviews.owner, owner(event)))
		.orderBy(desc(interviews.createdAt));
}
export async function createInterview(
	event: RequestEvent,
	options: { number: number; form: Form; days: number; participationConfirmed?: boolean }
) {
	const username = owner(event);
	const scope = issueToken(options.days);
	const id = randomUUID();
	await db.insert(interviews).values({
		id,
		owner: username,
		number: options.number,
		form: options.form,
		formVersion,
		questionnaire: { items: forms[options.form], instructions, scale: scales[options.form] },
		digest: scope.digest,
		expiresAt: scope.expiresAt,
		participant: {},
		participantRevision: 0,
		protocol: options.participationConfirmed ? { participationConfirmed: true } : {},
		protocolRevision: 0
	});
	return { id, token: scope.token };
}
export async function replaceInterviewToken(event: RequestEvent, id: string, days: number) {
	const scope = issueToken(days);
	const [row] = await db
		.update(interviews)
		.set({
			digest: scope.digest,
			expiresAt: scope.expiresAt,
			revokedAt: null
		})
		.where(and(owning(id, owner(event)), isNull(interviews.finishedAt)))
		.returning({ id: interviews.id });
	if (!row) return notFound();
	return { id, token: scope.token };
}
export async function revokeInterviewToken(event: RequestEvent, id: string) {
	const [row] = await db
		.update(interviews)
		.set({ revokedAt: now() })
		.where(owning(id, owner(event)))
		.returning({ id: interviews.id });
	if (!row) return notFound();
}
export async function deleteInterview(event: RequestEvent, id: string) {
	const [row] = await db
		.delete(interviews)
		.where(owning(id, owner(event)))
		.returning({ id: interviews.id });
	if (!row) return notFound();
}
async function checkAvailability(scope: ReturnType<typeof owning>) {
	const [row] = await db.select({ id: interviews.id }).from(interviews).where(scope).limit(1);
	if (!row) return notFound();
	return new Response(null, { status: 204 });
}
export function checkParticipant(event: RequestEvent) {
	return checkAvailability(participating(event.params.token));
}
export function checkProtocol(event: RequestEvent) {
	return checkAvailability(owning(event.params.id, owner(event)));
}
export async function getParticipant(event: RequestEvent) {
	const [row] = await db
		.select(publicColumns)
		.from(interviews)
		.where(participating(event.params.token))
		.limit(1);
	if (!row) return notFound();
	return participantView(row);
}
function participantView(row: PublicRow) {
	return {
		questionnaire: questionnaireForView(row),
		value: view(row).value,
		revision: row.participantRevision,
		finishedAt: row.finishedAt
	};
}
const storedAnswers = sql<
	Participant['answers']
>`coalesce(${interviews.participant}->'answers', '{}'::jsonb)`;
export async function getProtocolAnswers(event: RequestEvent) {
	const [row] = await db
		.select({ answers: storedAnswers, revision: interviews.participantRevision })
		.from(interviews)
		.where(owning(event.params.id, owner(event)))
		.limit(1);
	if (!row) return notFound();
	return row;
}
function protocolView(
	row: Pick<
		typeof interviews.$inferSelect,
		'number' | 'form' | 'formVersion' | 'questionnaire' | 'protocol'
	>,
	answers: Participant['answers'],
	answerRevision: number,
	revision: number
) {
	const questionnaire = questionnaireForView(row);
	// The protocol preserves the distinction between issued wording and the current display.
	const issuedItemText: Record<number, string> = {};
	row.questionnaire.items.forEach((text, i) => {
		if (questionnaire.items[i] !== text) issuedItemText[i + 1] = text;
	});
	return {
		number: row.number,
		form: row.form,
		questionnaire,
		issuedItemText,
		answers,
		answerRevision,
		value: { ...emptyProtocol(), ...row.protocol },
		revision
	};
}
export async function getProtocol(event: RequestEvent) {
	const [row] = await db
		.select({
			number: interviews.number,
			form: interviews.form,
			formVersion: interviews.formVersion,
			questionnaire: interviews.questionnaire,
			answers: storedAnswers,
			answerRevision: interviews.participantRevision,
			protocol: interviews.protocol,
			revision: interviews.protocolRevision
		})
		.from(interviews)
		.where(owning(event.params.id, owner(event)))
		.limit(1);
	if (!row) return notFound();
	return protocolView(row, row.answers, row.answerRevision, row.revision);
}
export async function getInterviewExport(event: RequestEvent) {
	const [row] = await db
		.select({
			number: interviews.number,
			form: interviews.form,
			formVersion: interviews.formVersion,
			questionnaire: interviews.questionnaire,
			participant: interviews.participant,
			answerRevision: interviews.participantRevision,
			protocol: interviews.protocol,
			revision: interviews.protocolRevision
		})
		.from(interviews)
		.where(owning(event.params.id, owner(event)))
		.limit(1);
	if (!row) return notFound();
	return {
		...protocolView(row, row.participant.answers ?? {}, row.answerRevision, row.revision),
		formVersion: row.formVersion,
		participant: {
			age: row.participant.age,
			gender: row.participant.gender,
			education: row.participant.education
		}
	};
}
// Bounded JSON, required exact same origin on writes (also for cookie-authenticated requests).
async function readBody(event: RequestEvent, maximum: number): Promise<unknown> {
	const { request } = event;
	if (request.headers.get('origin') !== event.url.origin) error(403, 'Запрос не с этого сайта.');
	if (request.headers.get('content-type')?.split(';')[0] !== 'application/json')
		error(415, 'Ожидается JSON.');
	if (!request.body) error(400, 'Пустой запрос.');
	const reader = request.body.getReader();
	const decoder = new TextDecoder();
	let length = 0,
		result = '';
	try {
		for (;;) {
			const { done, value } = await reader.read();
			if (done) break;
			length += value.byteLength;
			if (length > maximum) {
				void reader.cancel().catch(() => {});
				error(413, 'Запрос слишком большой.');
			}
			result += decoder.decode(value, { stream: true });
		}
	} finally {
		reader.releaseLock();
	}
	try {
		return JSON.parse(result + decoder.decode());
	} catch {
		error(400, 'Некорректный JSON.');
	}
}
export async function saveParticipant(event: RequestEvent) {
	const scope = participating(event.params.token);
	const input = participantWrite.safeParse(await readBody(event, 8192));
	if (!input.success) error(400, 'Проверьте ответы и демографические данные.');
	const { revision, operation } = input.data;
	const { age, gender, education, answers } = input.data.value;
	const value = { age, gender, education, answers };
	// Compare-and-swap is atomic across devices and revocation. A completed response is frozen.
	const [saved] = await db
		.update(interviews)
		.set({
			participant: value,
			participantRevision: revision + 1,
			participantOperation: operation,
			updatedAt: now()
		})
		.where(
			and(
				scope,
				consentRecorded,
				isNull(interviews.finishedAt),
				eq(interviews.participantRevision, revision)
			)
		)
		.returning(publicColumns);
	if (saved) return Response.json(participantView(saved));
	const [current] = await db
		.select({
			...publicColumns,
			operation: interviews.participantOperation,
			confirmed: consentRecorded
		})
		.from(interviews)
		.where(scope)
		.limit(1);
	if (!current) return notFound();
	if (!current.confirmed) error(423, 'Интервьюер ещё не отметил согласие.');
	return Response.json(participantView(current), {
		status: current.operation === operation ? 200 : 409
	});
}
export async function saveProtocol(event: RequestEvent) {
	const scope = owning(event.params.id, owner(event));
	const input = protocolWrite.safeParse(await readBody(event, 1_000_000));
	if (!input.success) error(400, 'Проверьте поля и длину записей.');
	const { value, revision, operation } = input.data;
	const [saved] = await db
		.update(interviews)
		.set({
			protocol: value,
			protocolRevision: revision + 1,
			protocolOperation: operation
		})
		.where(and(scope, eq(interviews.protocolRevision, revision)))
		.returning({ value: interviews.protocol, revision: interviews.protocolRevision });
	if (saved) return Response.json(saved);
	const [current] = await db
		.select({
			value: interviews.protocol,
			revision: interviews.protocolRevision,
			operation: interviews.protocolOperation
		})
		.from(interviews)
		.where(scope)
		.limit(1);
	if (!current) return notFound();
	return Response.json(
		{ value: current.value, revision: current.revision },
		{
			status: current.operation === operation ? 200 : 409
		}
	);
}
