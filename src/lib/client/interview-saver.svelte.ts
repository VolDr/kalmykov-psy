import type { Snapshot } from '#lib/data/interview.js';

export function interviewSaver<T>(
	path: string,
	initialRevision: number,
	onAck?: (state: Snapshot<T> & { finishedAt?: string | null }, source: 'saved' | 'remote') => void,
	onClosed?: () => void
) {
	type Reply = Snapshot<T> & { finishedAt?: string | null };
	let revision = initialRevision;
	let queued: { value: T } | undefined;
	let pending: { revision: number; value: T; operation: string } | undefined;
	let inFlight: AbortController | undefined;
	let checking: AbortController | undefined;
	let timer: ReturnType<typeof setTimeout>;
	let active = true;
	let backoff = 1000;
	let status = $state({ text: '', routine: true });
	let dirty = $state(false);
	let conflict = $state<Reply>();
	let stopped = $state(false);

	function report(text: string, routine = false) {
		status = { text, routine };
	}

	function stop() {
		if (stopped) return;
		stopped = true;
		queued = pending = undefined;
		dirty = false;
		conflict = undefined;
		clearTimeout(timer);
		inFlight?.abort();
		report('Интервью недоступно: ссылка больше не действует или доступ закрыт.');
		onClosed?.();
	}
	function schedule(ms = 350) {
		clearTimeout(timer);
		if (!stopped) timer = setTimeout(() => void flush(), ms);
	}
	const denied = (code: number) => [401, 403, 404, 410].includes(code);
	async function checkAvailability() {
		if (!active || stopped || checking || document.hidden) return;
		const controller = new AbortController();
		checking = controller;
		const timeout = setTimeout(() => controller.abort(), 6500);
		try {
			const response = await fetch(path, {
				method: 'HEAD',
				signal: controller.signal,
				cache: 'no-store'
			});
			if (active && !stopped && denied(response.status)) stop();
		} catch {
			/* Offline is not revocation; pending changes stay in this tab. */
		} finally {
			clearTimeout(timeout);
			checking = undefined;
		}
	}
	async function flush() {
		if (!active || stopped || conflict || inFlight || (!queued && !pending)) return;
		if (!pending && queued) {
			pending = { ...queued, revision, operation: crypto.randomUUID() };
			queued = undefined;
		}
		const controller = new AbortController();
		inFlight = controller;
		const timeout = setTimeout(() => controller.abort(), 12_000);
		report('Сохраняем…', true);
		try {
			const response = await fetch(path, {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify(pending),
				signal: controller.signal,
				cache: 'no-store'
			});
			if (!active || stopped) return;
			if (denied(response.status)) return stop();
			if (response.status === 423) {
				report('Ожидаем, пока интервьюер отметит согласие. Не закрывайте страницу.');
				schedule(4000);
				return;
			}
			if ([400, 413, 415].includes(response.status)) {
				queued ??= pending ? { value: pending.value } : undefined;
				pending = undefined;
				report('Не удалось сохранить. Проверьте поля и длину записей.');
				return;
			}
			if (!response.ok && response.status !== 409) throw new Error('network');
			const reply: Reply = await response.json();
			if (!active || stopped) return;
			if (response.status === 409) {
				conflict = reply;
				report(
					reply.finishedAt
						? 'Эта анкета была отправлена ранее.'
						: 'Есть изменения из другой вкладки. Выберите, какую версию оставить.'
				);
				return;
			}
			revision = reply.revision;
			backoff = 1000;
			pending = undefined;
			dirty = !!queued;
			report('Сохранено.', true);
			onAck?.(reply, 'saved');
			if (queued) schedule(0);
		} catch {
			if (!active || stopped) return;
			report(
				'Нет связи с сервером. Не закрывайте страницу: отправим изменения после восстановления.'
			);
			schedule(backoff);
			backoff = Math.min(backoff * 2, 10_000);
		} finally {
			clearTimeout(timeout);
			inFlight = undefined;
		}
	}
	function queue(value: T) {
		if (stopped || conflict) return;
		queued = { value };
		dirty = true;
		report('Ожидает сохранения…', true);
		if (!pending) schedule();
	}
	function resolveConflict(keep: boolean) {
		const remote = conflict;
		if (!remote) return;
		revision = remote.revision;
		const mine = queued?.value ?? pending?.value;
		conflict = undefined;
		queued = pending = undefined;
		dirty = false;
		report('Загружена сохранённая версия.');
		if (keep && mine && !remote.finishedAt) queue(mine);
		else onAck?.(remote, 'remote');
	}
	function mount({ pollAvailability = true } = {}) {
		active = true;
		const online = () => {
			if (pollAvailability) void checkAvailability();
			schedule(0);
		};
		const visible = () => {
			if (pollAvailability && !document.hidden) void checkAvailability();
		};
		const beforeUnload = (event: BeforeUnloadEvent) => {
			if (dirty) event.preventDefault();
		};
		const interval = pollAvailability
			? setInterval(() => void checkAvailability(), 8000)
			: undefined;
		window.addEventListener('online', online);
		document.addEventListener('visibilitychange', visible);
		window.addEventListener('beforeunload', beforeUnload);
		return () => {
			active = false;
			clearInterval(interval);
			clearTimeout(timer);
			inFlight?.abort();
			checking?.abort();
			window.removeEventListener('online', online);
			document.removeEventListener('visibilitychange', visible);
			window.removeEventListener('beforeunload', beforeUnload);
		};
	}
	return {
		queue,
		resolveConflict,
		mount,
		stop,
		get status() {
			return status.text;
		},
		get participantFeedback() {
			return status.routine ? '' : status.text;
		},
		get dirty() {
			return dirty;
		},
		get conflict() {
			return conflict;
		},
		get stopped() {
			return stopped;
		}
	};
}
