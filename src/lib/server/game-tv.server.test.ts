import { beforeEach, afterEach, describe, it, expect, vi } from 'vitest';
import type { RoomView } from '#lib/data/game-room-types.js';
import {
	_resetForTest,
	createRoom,
	joinRoom,
	subscribe,
	startGame,
	submitAnswer,
	screenView,
	advancePresentedRound,
	pauseGame,
	resumeGame,
	restartGame,
	getRoomPreview,
	MAX_PLAYERS
} from './game-rooms.server';
const fixture = {
	title: 'Проба',
	timeLimit: 10,
	questions: [
		{ text: 'Один?', options: ['А', 'Б'], correct: 1 },
		{ text: 'Два?', type: 'multi' as const, options: ['В', 'Г', 'Д'], correct: [0, 2] },
		{ text: 'Ввод?', type: 'text' as const, answers: ['Ответ'] }
	]
};
function room(present = true) {
	const created = createRoom(fixture, 'Ведущий', present);
	if (!created.ok) throw Error(created.error);
	const { code, token: host } = created;
	const monitor: Record<string, RoomView> = {};
	subscribe(code, host, (v) => (monitor.host = v));
	const add = (name: string) => {
		const a = joinRoom(code, name, undefined);
		if (!a.ok) throw Error(a.error);
		subscribe(code, a.token, (v) => (monitor[name] = v));
		return a.token;
	};
	return { code, host, monitor, add };
}
describe('room presentations', () => {
	beforeEach(() => {
		vi.useFakeTimers();
		_resetForTest();
	});
	afterEach(() => {
		_resetForTest();
		vi.clearAllTimers();
		vi.useRealTimers();
	});
	it('обычная комната не меняет ни роль ведущего, ни автоматический переход', () => {
		const { code, host, monitor } = room(false);
		expect(monitor.host.you.screenKey).toBeUndefined();
		expect(screenView(code, host)).toBeNull();
		startGame(code, host);
		vi.advanceTimersByTime(3000);
		expect(submitAnswer(code, host, { option: 1 }).ok).toBe(true);
		vi.advanceTimersByTime(3000);
		expect(monitor.host.phase).toBe('countdown');
	});
	it('не отдаёт пульт тому, кто ввёл имя отключившегося ведущего', () => {
		const opened = createRoom(fixture, 'Ведущий', true);
		if (!opened.ok) throw Error(opened.error);
		expect(joinRoom(opened.code, 'ведущий', undefined).ok).toBe(false);
	});
	it('не занимает место и не запускается без участников', () => {
		const { code, host, add } = room();
		expect(startGame(code, host).ok).toBe(false);
		for (let i = 0; i < MAX_PLAYERS; i++) add('Игрок ' + i);
		expect(getRoomPreview(code, host)?.full).toBe(true);
		expect(joinRoom(code, 'Лишний', undefined).ok).toBe(false);
	});
	it('телевизор не голосует и не управляет; данные раскрываются только в нужной фазе', () => {
		const { code, host, monitor, add } = room();
		const a = add('Аня'),
			b = add('Борис');
		const key = monitor.host.you.screenKey!;
		const tv = () => screenView(code, key)!;
		expect(monitor['Аня'].you.screenKey).toBeUndefined();
		expect(screenView(code, host)).toBeNull();
		expect(tv().players.map((p) => p.name)).toEqual(['Аня', 'Борис']);
		expect(startGame(code, key).ok).toBe(false);
		startGame(code, host);
		expect(tv().question).toBeNull();
		vi.advanceTimersByTime(3000);
		expect(submitAnswer(code, host, { option: 1 }).ok).toBe(false);
		submitAnswer(code, a, { option: 1 });
		expect(tv().round).toBeNull();
		expect(tv().players).toEqual([]);
		expect(tv().history).toEqual([]);
		expect(tv().question).not.toHaveProperty('correct');
		pauseGame(code, host);
		expect(tv().question).toBeNull();
		resumeGame(code, host);
		submitAnswer(code, b, { option: 0 });
		expect(tv().round?.answers.map((v) => v.selected)).toEqual([['Б'], ['А']]);
		expect(tv().round?.key).toEqual(['Б']);
		vi.advanceTimersByTime(60000);
		expect(tv().phase).toBe('reveal');
		expect(advancePresentedRound(code, b).ok).toBe(false);
		expect(advancePresentedRound(code, key).ok).toBe(false);
		pauseGame(code, host);
		expect(tv().round).toBeNull();
		resumeGame(code, host);
		expect(tv().phase).toBe('reveal');
		advancePresentedRound(code, host);
		vi.advanceTimersByTime(3000);
		submitAnswer(code, a, { options: [0, 2] });
		submitAnswer(code, b, { options: [1] });
		expect(tv().round?.answers.map((v) => v.selected)).toEqual([['В', 'Д'], ['Г']]);
		expect(tv().round?.key).toEqual(['В', 'Д']);
		advancePresentedRound(code, host);
		vi.advanceTimersByTime(3000);
		submitAnswer(code, a, { text: 'Мой ответ' });
		expect(JSON.stringify(tv())).not.toContain('Мой ответ');
		vi.advanceTimersByTime(11500);
		expect(tv().round?.answers.map((v) => v.selected)).toEqual([['Мой ответ'], []]);
		expect(tv().round?.key).toEqual(['Ответ']);
		advancePresentedRound(code, host);
		expect(tv().phase).toBe('finished');
		expect(tv().history).toHaveLength(3);
		expect(tv().players.map((p) => p.name)).toEqual(['Аня', 'Борис']);
		expect(restartGame(code, host).ok).toBe(true);
		expect(tv().history).toEqual([]);
	});
});
