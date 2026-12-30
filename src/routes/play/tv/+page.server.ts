import { listPublishedQuizzes } from '#lib/server/game-quizzes.server.js';
import { createQuizRoom } from '#lib/server/create-quiz-room.server.js';
import type { Actions, PageServerLoad } from './$types';
export const load: PageServerLoad = async () => ({ quizzes: await listPublishedQuizzes() });
export const actions = { create: createQuizRoom(true) } satisfies Actions;
