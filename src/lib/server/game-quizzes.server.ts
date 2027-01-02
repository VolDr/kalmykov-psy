import { desc, eq, sql } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '../..';
import * as schema from '../../db/schema';
import type { GameQuestion } from '../../db/schema';
import { parseQuestions } from '#lib/data/game-quiz-json.js';

const quizSchema = z.object({
	section: z.string().trim().max(80).optional(),
	title: z.string().trim().min(1, 'Укажите название').max(120),
	description: z.string().trim().max(300).optional(),
	timeLimit: z.number().int().min(5, 'Минимум 5 секунд').max(120, 'Максимум 120 секунд'),
	published: z.boolean(),
	questions: z.array(z.unknown())
});

export type GameQuizInput = Omit<z.infer<typeof quizSchema>, 'questions'> & {
	questions: GameQuestion[];
};

/** Разбирает JSON из формы админки; при ошибке возвращает первое понятное сообщение. */
export function parseQuizInput(
	raw: unknown
): { ok: true; data: GameQuizInput } | { ok: false; error: string } {
	const result = quizSchema.safeParse(raw);
	if (!result.success) return { ok: false, error: result.error.issues[0].message };

	const questions = parseQuestions(result.data.questions);
	if (!questions.ok) return questions;
	if (result.data.published && questions.questions.length === 0) {
		return { ok: false, error: 'Нельзя опубликовать викторину без вопросов' };
	}
	return { ok: true, data: { ...result.data, questions: questions.questions } };
}

export async function listQuizzes() {
	return db.select().from(schema.gameQuizzes).orderBy(desc(schema.gameQuizzes.updatedAt));
}

export async function listPublishedQuizzes() {
	const rows = await db
		.select({
			id: schema.gameQuizzes.id,
			section: schema.gameQuizzes.section,
			title: schema.gameQuizzes.title,
			description: schema.gameQuizzes.description,
			timeLimit: schema.gameQuizzes.timeLimit,
			questions: schema.gameQuizzes.questions
		})
		.from(schema.gameQuizzes)
		.where(eq(schema.gameQuizzes.published, true))
		.orderBy(desc(schema.gameQuizzes.updatedAt));
	return rows.map(({ questions, ...rest }) => ({ ...rest, questionCount: questions.length }));
}

export async function getPublishedQuiz(id: number) {
	const [quiz] = await db
		.select()
		.from(schema.gameQuizzes)
		.where(eq(schema.gameQuizzes.id, id))
		.limit(1);
	return quiz && quiz.published && quiz.questions.length > 0 ? quiz : null;
}

export async function saveQuiz(id: number | null, input: GameQuizInput) {
	const values = {
		section: input.section || null,
		title: input.title,
		description: input.description || null,
		timeLimit: input.timeLimit,
		published: input.published,
		questions: input.questions
	};
	if (id) {
		await db
			.update(schema.gameQuizzes)
			.set({ ...values, updatedAt: new Date().toISOString() })
			.where(eq(schema.gameQuizzes.id, id));
		return id;
	}
	const [created] = await db
		.insert(schema.gameQuizzes)
		.values(values)
		.returning({ id: schema.gameQuizzes.id });
	return created.id;
}

// Serialize imports so retries and concurrent batches cannot duplicate a title.
export async function importQuiz(input: GameQuizInput) {
	return db.transaction(async (tx) => {
		await tx.execute(sql`select pg_advisory_xact_lock(8273142)`);
		const [existing] = await tx.select({ id: schema.gameQuizzes.id })
			.from(schema.gameQuizzes).where(eq(schema.gameQuizzes.title, input.title)).limit(1);
		if (existing) return false;
		await tx.insert(schema.gameQuizzes).values({ ...input, section: input.section || null });
		return true;
	});
}

export async function deleteQuiz(id: number) {
	await db.delete(schema.gameQuizzes).where(eq(schema.gameQuizzes.id, id));
}

export async function attachQuizAudio(input: {
	id: number;
	title: string;
	changes: { index: number; text: string; previous: string | null; audio: string }[];
}) {
	return db.transaction(async (tx) => {
		const table = schema.gameQuizzes;
		const [quiz] = await tx.select().from(table).where(eq(table.id, input.id)).for('update');
		if (!quiz || quiz.title !== input.title) return false;
		const questions = quiz.questions.slice();
		for (const change of input.changes) {
			const q = questions[change.index];
			if (!q || q.text !== change.text || (q.audio ?? null) !== change.previous) return false;
			questions[change.index] = { ...q, audio: change.audio };
		}
		await tx
			.update(table)
			.set({ questions, updatedAt: new Date().toISOString() })
			.where(eq(table.id, input.id));
		return true;
	});
}
