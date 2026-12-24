import { getParticipant } from '#lib/server/interview.server.js';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = (event) => getParticipant(event);
