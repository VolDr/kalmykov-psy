// Компактный пульт для webOS 6. Комната и авторизация те же, что у /play/tv.
const menu = document.querySelector('main'),
	frame = document.querySelector('iframe'),
	bar = document.querySelector('footer');
const action = document.querySelector('#action'),
	voice = document.querySelector('#voice'),
	sound = document.querySelector('#sound'),
	statusLine = document.querySelector('aside');
let base,
	view,
	busy = false,
	enabled = true,
	voiceEnabled = true,
	loaded = false,
	events,
	last = 0;
function buttons() {
	return Array.from(document.querySelectorAll('button')).filter(
		(b) => b.offsetWidth && !b.disabled
	);
}
function move(step) {
	const list = buttons(),
		index = list.indexOf(document.activeElement);
	if (list.length) list[index < 0 ? 0 : (index + step + list.length) % list.length].focus();
}
move(0);
document.addEventListener('keydown', (e) => {
	if ([37, 38, 39, 40].includes(e.keyCode)) {
		e.preventDefault();
		move(e.keyCode <= 38 ? -1 : 1);
	}
	if (e.keyCode === 461 && base) {
		e.preventDefault();
		location.reload();
	}
});
function sync() {
	if (loaded) frame.contentWindow.dispatchEvent(new CustomEvent('quiz-sound', { detail: { effects: enabled, voice: voiceEnabled } }));
}
voice.onclick = () => {
	voiceEnabled = !voiceEnabled;
	sync();
	voice.textContent = voiceEnabled ? 'Голос вкл.' : 'Голос выкл.';
};
sound.onclick = () => {
	enabled = !enabled;
	sync();
	sound.textContent = enabled ? 'Эффекты вкл.' : 'Эффекты выкл.';
};
document.querySelector('#back').onclick = () => location.reload();
frame.onload = () => {
	loaded = true;
	sync();
	render();
};
function render() {
	if (!view) return;
	const lobby = view.phase === 'lobby',
		done = view.phase === 'finished';
	action.textContent = lobby
		? 'Начать игру'
		: done
			? 'Сыграть ещё раз'
			: view.paused
				? 'Продолжить'
				: 'Пауза';
	action.disabled =
		busy || !loaded || !view.you.isHost || (lobby && !view.players.some((p) => p.connected));
	if (!action.disabled && document.activeElement === document.body) action.focus();
}
action.onclick = async () => {
	if (!view || busy) return;
	sync();
	const type =
		view.phase === 'lobby'
			? 'start'
			: view.phase === 'finished'
				? 'restart'
				: view.paused
					? 'resume'
					: 'pause';
	busy = true;
	render();
	try {
		const res = await fetch(base + '/act', {
			method: 'POST',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify({ type })
		});
		const data = await res.json();
		statusLine.textContent = data.ok ? '' : data.error;
	} catch {
		statusLine.textContent = 'Проверьте соединение';
	} finally {
		busy = false;
		render();
	}
};
function connect() {
	if (events) events.close();
	last = Date.now();
	events = new EventSource(base + '/events');
	events.onmessage = (e) => {
		last = Date.now();
		view = JSON.parse(e.data);
		statusLine.textContent = '';
		if (!frame.hasAttribute('src') && view.you.screenKey) {
			menu.hidden = true;
			frame.hidden = false;
			bar.hidden = false;
			loaded = false;
			frame.src = base + '/tv#' + view.you.screenKey;
		}
		render();
	};
	events.addEventListener('ping', () => {
		last = Date.now();
	});
	events.addEventListener('gone', () => location.reload());
	events.onerror = () => {
		statusLine.textContent = 'Восстанавливаем связь…';
	};
}
menu.onclick = async (e) => {
	const button = e.target.closest('button');
	if (!button || busy) return;
	busy = true;
	statusLine.textContent = 'Открываем комнату…';
	try {
		const res = await fetch('/play/tv?/create', {
			method: 'POST',
			headers: { Accept: 'application/json', 'x-sveltekit-action': 'true' },
			body: new URLSearchParams({ quizId: button.dataset.id })
		});
		const result = await res.json();
		if (result.type !== 'redirect' || !/^\/play\/[A-Z2-9]{5}$/.test(result.location)) throw Error();
		base = result.location;
		connect();
		setInterval(() => {
			if (Date.now() - last > 40000) connect();
		}, 5000);
	} catch {
		statusLine.textContent = 'Не удалось создать комнату. Проверьте сеть и повторите попытку.';
	} finally {
		busy = false;
	}
};
