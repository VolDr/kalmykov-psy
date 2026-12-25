import { z } from 'zod';

const small = z.string().trim().max(120);
const memo = z.string().trim().max(2000);
const questionKey = z.string().regex(/^(?:[1-9]|[12][0-9]|30)$/);
export const participantData = z.strictObject({
	age: z.union([z.literal(''), z.string().regex(/^(?:[1-9][0-9]?|1[0-2][0-9]|130)$/)]),
	gender: small,
	education: small,
	answers: z.record(questionKey, z.number().int().min(1).max(6).nullable())
});
export const protocolData = z.strictObject({
	date: z.union([z.literal(''), z.iso.date()]),
	mode: z.enum(['', 'online', 'in-person']),
	started: z.union([z.literal(''), z.iso.time({ precision: -1 })]),
	ended: z.union([z.literal(''), z.iso.time({ precision: -1 })]),
	minutes: z.string().regex(/^\d{0,3}$/),
	participationConfirmed: z.boolean(),
	audio: z.enum(['', 'not-planned', 'agreed', 'not-agreed']),
	instruction: memo,
	notes: z.record(
		questionKey,
		z.strictObject({
			codes: z.array(z.enum(['П', 'Н', 'И', 'У', 'З', 'Р'])).max(6),
			during: memo,
			after: memo
		})
	),
	paraphrases: z.record(z.enum(['7', '13', '23']), memo),
	scaleDiscussion: memo,
	adjacentPositive: memo,
	adjacentNegative: memo,
	extremes: memo,
	alternative7: memo,
	alternative13: memo,
	alternativeA: memo,
	alternativeB: memo,
	alternativePreference: memo,
	closing: memo
});

const write = { revision: z.number().int().nonnegative(), operation: z.uuid() };
export const participantWrite = z.strictObject({
	...write,
	// A tab from the previous release can save a draft, but cannot finalize or authorize it.
	value: participantData.extend({ consent: z.literal(true).optional() }),
	finish: z.literal(false).optional()
});
export const protocolWrite = z.strictObject({ ...write, value: protocolData });
export type Participant = z.infer<typeof participantData>;
export type Protocol = z.infer<typeof protocolData>;
export type Write<T> = { revision: number; operation: string; value: T };
export type Snapshot<T> = { value: T; revision: number };
export const emptyParticipant = (): Participant => ({
	age: '',
	gender: '',
	education: '',
	answers: {}
});
export const emptyProtocol = (): Protocol => ({
	date: '',
	mode: '',
	started: '',
	ended: '',
	minutes: '',
	participationConfirmed: false,
	audio: '',
	instruction: '',
	notes: {},
	paraphrases: { '7': '', '13': '', '23': '' },
	scaleDiscussion: '',
	adjacentPositive: '',
	adjacentNegative: '',
	extremes: '',
	alternative7: '',
	alternative13: '',
	alternativeA: '',
	alternativeB: '',
	alternativePreference: '',
	closing: ''
});

export const interviewCodes = [
	['П', 'Долгая пауза'],
	['Н', 'Неуверенность'],
	['И', 'Изменение ответа'],
	['У', 'Просьба пояснить'],
	['З', 'Трудно ответить'],
	['Р', 'Расхождение']
] as const;
export const alternativeOrder = (number: number) =>
	number % 2 ? (['А', 'Б'] as const) : (['Б', 'А'] as const);
