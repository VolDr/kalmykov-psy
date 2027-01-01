import type { Readiness, RoomPhase, RoomView } from './game-room-types.js';

export interface ScreenRound {
	index: number;
	text: string;
	key: string[];
	answerImage?: string;
	explanation?: string;
	answers: { id: string; name: string; selected: string[] }[];
}

export interface ScreenView {
	code: string;
	title: string;
	phase: RoomPhase;
	paused: boolean;
	index: number;
	total: number;
	question: (NonNullable<RoomView['question']> & { audio?: string }) | null;
	reading?: string | null;
	deadline: number | null;
	duration: number;
	readiness?: Readiness;
	now: number;
	/** Only lobby/final, never a live vote feed. */
	players: { id: string; name: string; score: number }[];
	round: ScreenRound | null;
	history: ScreenRound[];
}
