import type { Snapshot } from '#lib/data/interview.js';

export function interviewSaver<T>(
	path: string,
	initialRevision: number,
	onAck?: (state: Snapshot<T> & { finishedAt?: string | null }) => void
) {
	type Reply = Snapshot<T> & { finishedAt?: string | null };
	let revision = initialRevision;
	let queued: { value: T; finish?: boolean } | undefined;
	let pending: { revision: number; value: T; finish?: boolean; operation: string } | undefined;
	let inFlight: AbortController | undefined;
	let timer: ReturnType<typeof setTimeout>;
	let active = true;
	let backoff = 1000;
	let status = $state('');
	let dirty = $state(false);
	let finishing = $state(false);
	let conflict = $state<Reply>();
	let stopped = $state(false);

	function schedule(ms = 350) {
		clearTimeout(timer);
		timer = setTimeout(() => void flush(), ms);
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
		status = 'Сохраняем…';
		try {
			const response = await fetch(path, {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify(pending),
				signal: controller.signal,
				cache: 'no-store'
			});
			if (!active) return;
			if (response.status === 404 || response.status === 403) {
				stopped = true;
				finishing = false;
				status = 'Ссылка или вход больше не действуют. Последние изменения не сохранены.';
				return;
			}
			if ([400, 413, 415].includes(response.status)) {
				// Keep the latest value on screen and let the next valid edit replace the rejected write.
				queued ??= pending
					? { value: pending.value, finish: pending.finish === undefined ? undefined : false }
					: undefined;
				pending = undefined;
				finishing = false;
				status = 'Не удалось сохранить. Проверьте поля и длину записей.';
				return;
			}
			if (!response.ok && response.status !== 409) throw new Error('network');
			const reply: Reply = await response.json();
			if (!active) return;
			if (response.status === 409) {
				conflict = reply;
				finishing = false;
				status = reply.finishedAt
					? 'Ответы уже отправлены в другой вкладке.'
					: 'Есть изменения из другой вкладки. Выберите, какую версию оставить.';
				return;
			}
			revision = reply.revision;
			backoff = 1000;
			pending = undefined;
			finishing = queued?.finish === true;
			dirty = !!queued;
			status = reply.finishedAt ? 'Анкета отправлена.' : 'Сохранено.';
			onAck?.(reply);
			if (queued) schedule(0);
		} catch {
			if (!active) return;
			status =
				'Нет связи с сервером. Не закрывайте страницу: отправим изменения после восстановления.';
			schedule(backoff);
			backoff = Math.min(backoff * 2, 10_000);
		} finally {
			clearTimeout(timeout);
			inFlight = undefined;
		}
	}
	function queue(value: T, finish?: boolean) {
		if (stopped || conflict || finishing) return;
		queued = { value, finish };
		dirty = true;
		finishing = finish === true;
		status = 'Ожидает сохранения…';
		schedule(finish ? 0 : 350);
	}
	function resolveConflict(keep: boolean) {
		const remote = conflict;
		if (!remote) return;
		revision = remote.revision;
		const mine = queued?.value ?? pending?.value;
		conflict = undefined;
		queued = pending = undefined;
		dirty = false;
		status = 'Загружена сохранённая версия.';
		if (keep && mine && !remote.finishedAt) queue(mine);
		else onAck?.(remote);
	}
	function mount() {
		active = true;
		const online = () => schedule(0);
		const beforeUnload = (event: BeforeUnloadEvent) => {
			if (dirty) event.preventDefault();
		};
		window.addEventListener('online', online);
		window.addEventListener('beforeunload', beforeUnload);
		return () => {
			active = false;
			clearTimeout(timer);
			inFlight?.abort();
			window.removeEventListener('online', online);
			window.removeEventListener('beforeunload', beforeUnload);
		};
	}
	return {
		queue,
		resolveConflict,
		mount,
		get status() {
			return status;
		},
		get dirty() {
			return dirty;
		},
		get conflict() {
			return conflict;
		},
		get stopped() {
			return stopped;
		},
		get finishing() {
			return finishing;
		}
	};
}
