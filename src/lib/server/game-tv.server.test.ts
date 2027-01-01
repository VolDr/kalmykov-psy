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
	reportVoice,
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
		{
			text: 'Один?',
			answerImage: '/solution.webp',
			audio: '/quiz-audio/' + 'a'.repeat(64) + '.mp3',
			options: ['А', 'Б'],
			correct: 1
		},
		{ text: 'Два?', type: 'multi' as const, options: ['В', 'Г', 'Д'], correct: [0, 2] },
		{ text: 'Ввод?', type: 'text' as const, answers: ['Ответ'] }
	]
};
function room(present = true) {
	const created = createRoom(fixture, 'Ведущий', present);
	if (!created.ok) throw Error(created.error);
	const { code, token: host } = created;
	const leave: Record<string, () => void> = {};
	const monitor: Record<string, RoomView> = {};
	leave.host = subscribe(code, host, (v) => (monitor.host = v))!;
	const add = (name: string) => {
		const a = joinRoom(code, name, undefined);
		if (!a.ok) throw Error(a.error);
		leave[name] = subscribe(code, a.token, (v) => (monitor[name] = v))!;
		return a.token;
	};
	return { code, host, monitor, add, leave };
}
describe('room presentations', () => {
	it.each(['done', 'mute', 'offline', 'pause', 'off'])('озвучка и общий таймер: %s', (mode) => {
		const { code, host, monitor, add } = room();
		const a = add('Аня');
		add('Борис');
		const key = monitor.host.you.screenKey!;
		const tv = () => screenView(code, key)!;
		const report = (enabled = true, done: string | null = null) =>
			reportVoice(code, key, 'a'.repeat(24), enabled, done);
		startGame(code, host);
		vi.advanceTimersByTime(2800);
		report(mode !== 'off');
		vi.advanceTimersByTime(200);
		if (mode !== 'off') {
			const id = tv().reading!;
			expect(id).toBeTruthy();
			expect(monitor['Аня'].question?.text).toBe('Один?');
			expect(submitAnswer(code, a, { option: 1 }).ok).toBe(false);
			report(true, 'stale');
			expect(tv().deadline).toBeNull();
			if (mode === 'pause') {
				pauseGame(code, host);
				vi.advanceTimersByTime(5000);
				report();
				resumeGame(code, host);
				expect(tv().reading).toBe(id);
			}
			if (mode === 'offline') vi.advanceTimersByTime(3000);
			else report(mode !== 'mute', mode === 'mute' ? null : id);
		}
		expect(tv().deadline).toBe(Date.now() + 10000);
		expect(monitor['Аня'].endsAt).toBe(tv().deadline);
		expect(monitor['Борис'].endsAt).toBe(tv().deadline);
		expect(submitAnswer(code, a, { option: 1 }).ok).toBe(true);
	});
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
		expect(tv().question?.audio).toBe(fixture.questions[0].audio);
		expect(monitor['Аня'].question).not.toHaveProperty('audio');
		pauseGame(code, host);
		expect(tv().question).toBeNull();
		resumeGame(code, host);
		submitAnswer(code, b, { option: 0 });
		expect(tv().round?.answers.map((v) => v.selected)).toEqual([['Б'], ['А']]);
		expect(tv().round?.key).toEqual(['Б']);
		vi.advanceTimersByTime(60000);
		expect(tv().phase).toBe('reveal');
		const ready = (token: string) =>
			advancePresentedRound(code, token, monitor.host.readiness!.roundId);
		expect(ready(host).ok).toBe(false);
		expect(ready(key).ok).toBe(false);
		pauseGame(code, host);
		expect(tv().round).toBeNull();
		resumeGame(code, host);
		expect(tv().phase).toBe('reveal');
		ready(a);
		ready(b);
		vi.advanceTimersByTime(3000);
		submitAnswer(code, a, { options: [0, 2] });
		submitAnswer(code, b, { options: [1] });
		expect(tv().round?.answers.map((v) => v.selected)).toEqual([['В', 'Д'], ['Г']]);
		expect(tv().round?.key).toEqual(['В', 'Д']);
		ready(a);
		ready(b);
		vi.advanceTimersByTime(3000);
		submitAnswer(code, a, { text: 'Мой ответ' });
		expect(JSON.stringify(tv())).not.toContain('Мой ответ');
		vi.advanceTimersByTime(11500);
		expect(tv().round?.answers.map((v) => v.selected)).toEqual([['Мой ответ'], []]);
		expect(tv().round?.key).toEqual(['Ответ']);
		ready(a);
		ready(b);
		expect(tv().phase).toBe('finished');
		expect(tv().history).toHaveLength(3);
		expect(tv().players.map((p) => p.name)).toEqual(['Аня', 'Борис']);
		expect(restartGame(code, host).ok).toBe(true);
		expect(tv().history).toEqual([]);
	});

	it('иллюстрация ответа скрыта до раскрытия, на паузе и в следующем раунде', () => {
		const { host, code, monitor, add } = room();
		const token = add('A');
		const tv = () => screenView(code, monitor.host.you.screenKey!)!;
		const hidden = () => expect(JSON.stringify([monitor.A, tv()])).not.toContain('/solution.webp');
		startGame(code, host);
		hidden();
		vi.advanceTimersByTime(3000);
		hidden();
		submitAnswer(code, token, { option: 1 });
		expect(monitor.A.answerImage).toBe('/solution.webp');
		expect(tv().round?.answerImage).toBe('/solution.webp');
		pauseGame(code, host);
		hidden();
		resumeGame(code, host);
		expect(monitor.A.answerImage).toBe('/solution.webp');
		advancePresentedRound(code, token, monitor.A.readiness!.roundId);
		hidden();
		vi.advanceTimersByTime(3000);
		hidden();
	});
	function revealPair() {
		const x = room(),
			{ code, host, monitor, add } = x;
		const a = add('A'),
			b = add('B');
		startGame(code, host);
		vi.advanceTimersByTime(3000);
		for (const token of [a, b]) submitAnswer(code, token, { option: 1 });
		const id = monitor.host.readiness!.roundId;
		return {
			...x,
			a,
			b,
			id,
			vote: (token: string) => advancePresentedRound(code, token, id),
			tv: () => screenView(code, monitor.host.you.screenKey!)!
		};
	}
	it('повтор запроса, пауза, чужой токен и запоздалый голос', () => {
		const { vote, a, b, tv, monitor, host, code } = revealPair();
		expect(vote('other').ok).toBe(false);
		vote(a);
		vote(a);
		expect(tv().readiness?.ready).toEqual([monitor.A.you.id]);
		pauseGame(code, host);
		expect(vote(b).ok).toBe(false);
		expect(tv().readiness).toBeUndefined();
		resumeGame(code, host);
		vote(b);
		expect(tv().phase).toBe('countdown');
		expect(vote(b).ok).toBe(false);
		vi.advanceTimersByTime(14500);
		expect(tv().phase).toBe('reveal');
		expect(vote(a).ok).toBe(false);
		expect(tv().readiness?.ready).toEqual([]);
	});
	it('короткий обрыв и две вкладки не исключают игрока', () => {
		const { leave, vote, a, b, code, tv } = revealPair();
		leave.B();
		vote(a);
		vi.advanceTimersByTime(7900);
		const stop = subscribe(code, b, () => {})!;
		subscribe(code, b, () => {});
		stop();
		vi.advanceTimersByTime(9000);
		expect(tv().phase).toBe('reveal');
		vote(b);
		expect(tv().phase).toBe('countdown');
	});
	it('долгий обрыв снимает ожидание, даже при паузе, но переход только после снятия', () => {
		const { leave, vote, a, host, code, tv } = revealPair();
		vote(a);
		pauseGame(code, host);
		leave.B();
		vi.advanceTimersByTime(8200);
		expect(tv().phase).toBe('reveal');
		resumeGame(code, host);
		expect(tv().phase).toBe('countdown');
	});
	it('отключение последнего неготового завершает ожидание', () => {
		const { leave, vote, a, tv } = revealPair();
		vote(a);
		leave.B();
		vi.advanceTimersByTime(7999);
		expect(tv().phase).toBe('reveal');
		vi.advanceTimersByTime(102);
		expect(tv().phase).toBe('countdown');
	});
	it('пустая комната ждёт, вернувшийся игрок сохраняет голос', () => {
		const { leave, vote, a, code, tv } = revealPair();
		vote(a);
		leave.A();
		leave.B();
		vi.advanceTimersByTime(10000);
		expect(tv().phase).toBe('reveal');
		subscribe(code, a, () => {});
		expect(tv().phase).toBe('countdown');
	});
	it('смена ведущего не превращает телефон игрока в ТВ', () => {
		const { leave, vote, a, b, monitor, code, host } = revealPair();
		leave.host();
		vi.advanceTimersByTime(31000);
		expect(monitor.A.you.isHost).toBe(true);
		expect(monitor.A.you.moderatorOnly).toBe(false);
		vote(b);
		expect(monitor.A.phase).toBe('reveal');
		subscribe(code, host, (v) => (monitor.host = v));
		expect(monitor.A.you.isHost).toBe(false);
		expect(monitor.host.you.isHost).toBe(true);
		vote(a);
		expect(monitor.host.phase).toBe('countdown');
	});
	it('сломанный SSE не оставляет вечного игрока, повторная отписка безопасна', () => {
		const { leave, vote, a, b, code, tv } = revealPair();
		leave.B();
		const broken = subscribe(code, b, () => {
			throw Error('offline');
		})!;
		broken();
		broken();
		vote(a);
		vi.advanceTimersByTime(8200);
		expect(tv().phase).toBe('countdown');
	});
	it('игрок закрыл вкладку между входом и подключением SSE', () => {
		const { host, add, code, monitor } = room();
		const a = add('A');
		joinRoom(code, 'B', undefined);
		startGame(code, host);
		vi.advanceTimersByTime(3000);
		submitAnswer(code, a, { option: 1 });
		expect(monitor.A.phase).toBe('question');
		vi.advanceTimersByTime(5200);
		expect(monitor.A.phase).toBe('reveal');
	});
	it('ничья в финале и старый запрос после перезапуска на том же вопросе', () => {
		const { code, host, monitor, add } = room();
		const a = add('A'),
			b = add('B');
		startGame(code, host);
		let old = '';
		for (let i = 0; i < 3; i++) {
			vi.advanceTimersByTime(14500);
			const id = monitor.A.readiness!.roundId;
			if (!i) old = id;
			for (const token of [a, b]) advancePresentedRound(code, token, id);
		}
		expect(monitor.A.phase).toBe('finished');
		expect(monitor.A.players.map((p) => p.score)).toEqual([0, 0]);
		restartGame(code, host);
		startGame(code, host);
		vi.advanceTimersByTime(14500);
		expect(advancePresentedRound(code, a, old).ok).toBe(false);
		expect(monitor.A.readiness?.ready).toEqual([]);
	});
});
