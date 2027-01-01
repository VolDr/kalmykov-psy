import { encode } from './uqr.js';
import { fireworks } from './fireworks.js';
let audio,
	enabled = false,
	voiceEnabled = false,
	lastTone = '',
	stopShow;
// В Chromium 79 на webOS ещё нет replaceChildren.
if (!Element.prototype.replaceChildren)
	Element.prototype.replaceChildren = function (...children) {
		this.textContent = '';
		this.append(...children);
	};
const embedded = window.parent !== window;
const clips = new Map();
const effectsButton = document.createElement('button');
const voiceButton = document.createElement('button');
function setSound(effects, voice) {
	enabled = effects;
	voiceEnabled = voice;
	if (!effects) silence();
	if (!voice) pauseVoice();
	if (state && state.reading && !voice) refreshVoice();
	if (effects || voice) {
		try {
			if (!audio) {
				audio = new AudioContext();
				preload(audio);
			}
			audio.resume().then(() => syncVoice(state)).catch(() => {});
		} catch {
			enabled = voiceEnabled = false;
		}
	}
	effectsButton.textContent = 'Эффекты ' + (enabled ? 'вкл.' : 'выкл.');
	voiceButton.textContent = 'Голос ' + (voiceEnabled ? 'вкл.' : 'выкл.');
	effectsButton.setAttribute('aria-pressed', String(enabled));
	voiceButton.setAttribute('aria-pressed', String(voiceEnabled));
}
window.addEventListener('quiz-sound', ({ detail }) => {
	if (typeof detail === 'boolean') setSound(detail, detail);
	else setSound(detail.effects, detail.voice);
});
let playing;
function preload(context) {
	for (const name of ['start', 'tick', 'count', 'reveal', 'win']) {
		fetch('/quiz-tv/audio/' + name + '.mp3')
			.then((response) => {
				if (!response.ok) throw Error('Missing audio');
				return response.arrayBuffer();
			})
			.then((bytes) => context.decodeAudioData(bytes))
			.then((buffer) => clips.set(name, buffer))
			.catch(() => {
				/* Без звука игра продолжается. */
			});
	}
}
function silence() {
	if (playing) playing.stop();
	playing = undefined;
}
function cue(name, rate = 1, level = 0.7) {
	const buffer = clips.get(name);
	if (!enabled || !audio || audio.state !== 'running' || document.hidden || !buffer) return;
	silence();
	const src = audio.createBufferSource(),
		gain = audio.createGain();
	src.buffer = buffer;
	src.playbackRate.value = rate;
	gain.gain.value = level;
	src.connect(gain);
	gain.connect(audio.destination);
	src.start();
	playing = src;
	src.onended = () => {
		if (playing === src) playing = undefined;
	};
}
function beep(sec) {
	const tag = [state.index, state.phase, sec].join('/');
	if (tag === lastTone || sec < 1) return;
	if (state.phase === 'countdown' && sec <= 3) {
		lastTone = tag;
		if (state.index === 0 && sec === 3) cue('start', 1.14);
		else cue('count', [0, 1.42, 1.18, 1][sec]);
	} else if (state.phase === 'question' && sec <= 5) {
		lastTone = tag;
		if (!narration || !narration.source) cue('tick', 1 + (5 - sec) * 0.1, 0.55 + (5 - sec) * 0.09);
	}
}
function qr(code) {
	const { data, size } = encode(location.origin + '/play/' + code, { border: 4, ecc: 'M' });
	const canvas = el('canvas', '', 'qr');
	canvas.width = canvas.height = size * 10;
	canvas.setAttribute('aria-label', 'QR-код для входа в комнату');
	const ctx = canvas.getContext('2d');
	ctx.fillStyle = 'white';
	ctx.fillRect(0, 0, canvas.width, canvas.height);
	ctx.fillStyle = 'black';
	data.forEach((row, y) =>
		row.forEach((dark, x) => {
			if (dark) ctx.fillRect(x * 10, y * 10, 10, 10);
		})
	);
	return canvas;
}
function clock() {
	const ring = el('div', '', 'ring');
	const canvas = el('canvas');
	canvas.width = canvas.height = 600;
	ring.append(canvas, el('strong'));
	return ring;
}
function updateClock() {
	if (!timer || !state || !state.deadline) return;
	const ms = Math.max(0, state.deadline - state.now - (performance.now() - tick));
	const seconds = Math.ceil(ms / 1000);
	const ctx = timer.firstChild.getContext('2d');
	ctx.clearRect(0, 0, 600, 600);
	ctx.lineWidth = 20;
	ctx.lineCap = 'round';
	const arc = (fraction, color) => {
		ctx.beginPath();
		ctx.strokeStyle = color;
		ctx.arc(300, 300, 280, -Math.PI / 2, 2 * Math.PI * fraction - Math.PI / 2);
		ctx.stroke();
	};
	arc(1, '#26262c');
	arc(
		Math.min(1, ms / state.duration),
		seconds <= 3 && state.phase === 'question' ? '#ff785f' : '#ffce67'
	);
	const label = timer.lastChild;
	if (label.textContent !== String(seconds)) {
		label.textContent = String(seconds);
		if (!matchMedia('(prefers-reduced-motion: reduce)').matches && seconds <= 3)
			label.animate([{ transform: 'scale(1.16)' }, { transform: 'scale(1)' }], { duration: 210 });
	}
	beep(seconds);
}
function status(s) {
	const vote = s.readiness;
	if (!vote) return;
	const line = document.querySelector('.ready');
	if (!line) return;
	const summary = 'Готовы ' + vote.ready.length + ' из ' + vote.active.length;
	const tags = s.round.answers
		.filter((p) => vote.active.includes(p.id))
		.map((p) =>
			el(
				'span',
				(vote.ready.includes(p.id) ? '✓ ' : '○ ') + p.name,
				vote.ready.includes(p.id) ? 'gold' : 'muted'
			)
		);
	line.replaceChildren(el('strong', summary), ...tags);
}
// Публичный клиент экрана: только read-only запросы. Имена и свободный текст — textContent.
const stage = document.querySelector('#stage');
const path = location.pathname.replace(/\/$/, '');
const storageKey = 'quiz-tv:' + path;
let key = location.hash.slice(1);
try {
	if (key) sessionStorage.setItem(storageKey, key);
	else key = sessionStorage.getItem(storageKey) || '';
} catch {
	/* приватный браузер: в памяти вкладки ключ по-прежнему работает */
}
if (location.hash) history.replaceState(null, '', location.pathname);
let state,
	signature,
	timer,
	tick,
	polling,
	serial = 0,
	reviewIndex = -1;
const ABC = 'АБВГДЕ';
function el(tag, value = '', cls = '') {
	const n = document.createElement(tag);
	n.textContent = value;
	if (cls) n.className = cls;
	return n;
}
function list(values, cls = 'people') {
	const ul = el('ul', '', cls);
	for (const value of values) ul.append(el('li', value));
	return ul;
}
function fullscreen() {
	const b = el('button', 'На весь экран');
	b.onclick = () =>
		document.documentElement.requestFullscreen &&
		document.documentElement.requestFullscreen().catch(() => {});
	return b;
}
function show(message) {
	if (stopShow) stopShow();
	silence();
	pauseVoice();
	state = null;
	signature = null;
	timer = null;
	clearInterval(pageTimer);
	stage.replaceChildren(el('h1', message));
}
let pageTimer;
function roundDetails(parent, round, paginate = false) {
	parent.append(el('p', 'Правильный ответ: ' + round.key.join(' / '), 'pill'));
	if (round.answerImage || round.explanation) {
		const details = el('div', '', 'solution');
		if (round.answerImage) {
			const img = el('img');
			img.alt = 'Иллюстрация к правильному ответу';
			img.referrerPolicy = 'no-referrer';
			img.src = round.answerImage;
			details.append(img);
		}
		if (round.explanation) details.append(el('p', round.explanation));
		parent.append(details);
	}
	parent.append(el('h2', 'Кто что ответил'));
	const rows = el('ul', '', 'rows');
	const numPages = paginate ? Math.ceil(round.answers.length / 4) : 1;
	let page = 0,
		label;
	function draw() {
		rows.replaceChildren();
		if (label) label.textContent = page + 1 + ' / ' + numPages;
		for (const p of paginate ? round.answers.slice(page * 4, page * 4 + 4) : round.answers) {
			const li = el('li', '', 'answerrow');
			li.append(
				el('strong', p.name),
				el(
					'span',
					p.selected.length ? p.selected.join(' · ') : 'Нет ответа',
					p.selected.length ? '' : 'skip'
				)
			);
			rows.append(li);
		}
	}
	parent.append(rows);
	if (numPages > 1) {
		const tools = el('div', '', 'controls');
		const prev = el('button', 'Назад'),
			next = el('button', 'Ещё ответы');
		label = el('span', '', 'muted');
		const move = (by) => {
			page = (page + by + numPages) % numPages;
			draw();
		};
		prev.onclick = () => move(-1);
		next.onclick = () => move(1);
		tools.append(prev, label, next);
		parent.append(tools);
		pageTimer = setInterval(() => move(1), 10000);
	}
	draw();
}
let narration;
function pauseVoice() {
	if (!narration || !narration.source) return;
	narration.offset += Math.max(0, audio.currentTime - narration.began);
	narration.source.onended = null;
	narration.source.stop();
	narration.source = null;
}
function syncVoice(s) {
	if (!s || s.phase !== 'question' || (s.reading === null && s.deadline)) {
		pauseVoice();
		narration = null;
		return;
	}
	if (s.paused || !voiceEnabled) {
		pauseVoice();
		return;
	}
	if (!audio || audio.state !== 'running' || !s.question || !s.question.audio) return;
	const url = s.question.audio;
	if (!narration || narration.reading !== s.reading || narration.index !== s.index || narration.url !== url) {
		pauseVoice();
		const item = { url, index: s.index, offset: 0, reading: s.reading };
		const timeout = setTimeout(() => finishVoice(item), 5000);
		narration = item;
		fetch(url)
			.then((res) => {
				if (!res.ok) throw Error();
				return res.arrayBuffer();
			})
			.then((data) => audio.decodeAudioData(data))
			.then((buffer) => {
				if (narration === item && !item.done) {
					item.buffer = buffer;
					syncVoice(state);
				}
			})
			.catch(() => {
				finishVoice(item);
			}).finally(() => clearTimeout(timeout));
		return;
	}
	const item = narration;
	if (item.source || item.done || !item.buffer || item.offset >= item.buffer.duration) return;
	const source = audio.createBufferSource();
	source.buffer = item.buffer;
	source.connect(audio.destination);
	item.began = audio.currentTime;
	item.source = source;
	source.onended = () => {
		item.source = null;
		finishVoice(item);
	};
	source.start(0, item.offset);
}
function finishVoice(item) {
	if (narration !== item) return;
	item.done = true;
	if (item.reading) refreshVoice();
}
function refreshVoice() {
	clearTimeout(polling);
	void poll();
}
let lastPhase;
function display(s, force = false) {
	// Все изменения во время вопроса — только в таймере; не пересоздаём DOM каждую секунду.
	const sig = JSON.stringify([s.phase, s.paused, s.index, s.reading, s.players, s.round, s.history.length]);
	const finish = s.phase === 'finished' && lastPhase !== 'finished';
	if (s.paused || s.phase === 'lobby' || s.phase !== lastPhase) silence();
	if (s.phase === 'reveal' && lastPhase === 'question' && !s.paused) cue('reveal');
	lastPhase = s.phase;
	if (s.phase !== 'finished') if (stopShow) stopShow();
	state = s;
	syncVoice(s);
	tick = performance.now();
	if (!force && signature === sig) {
		if (s.readiness) status(s);
		updateClock();
		return;
	}
	signature = sig;
	timer = null;
	clearInterval(pageTimer);
	stage.replaceChildren();
	window.scrollTo(0, 0);
	stage.className = s.phase;
	if (s.paused) {
		stage.append(el('h1', 'Пауза'), el('p', 'Продолжим по сигналу ведущего.', 'muted'));
		return;
	}
	if (s.phase === 'lobby') {
		reviewIndex = -1;

		lastTone = '';
		const join = el('div', '', 'join'),
			info = el('div');
		info.append(
			el('p', 'Код комнаты', 'pill'),
			el('p', s.code, 'large'),
			el('p', location.host + '/play', 'muted')
		);
		join.append(qr(s.code), info);
		stage.append(
			el('h1', s.title),
			el('p', 'Наведите камеру телефона на QR-код или введите код комнаты'),
			join,
			el('h2', s.players.length ? 'В игре · ' + s.players.length : 'Ждём участников'),
			list(s.players.map((p) => p.name))
		);
		if (!embedded) stage.append(fullscreen());
	} else if (s.phase === 'countdown') {
		stage.append(el('p', 'Следующий вопрос', 'pill'), el('h1', 'Приготовьтесь'));
		timer = clock();
		stage.append(timer);
		updateClock();
	} else if (s.phase === 'finished') {
		const winners = s.players.filter((p) => p.score > 0 && p.score === s.players[0].score);
		stage.append(
			el('p', s.title + ' · Финал', 'pill'),
			el(
				'h1',
				winners.length
					? 'Поздравляем с победой, ' + winners.map((p) => p.name).join(', ') + '!'
					: 'Игра окончена'
			),
			el('h2', 'Итоговые очки')
		);
		if (finish && winners.length) {
			stopShow = fireworks();
			cue('win', 1, 0.62);
		}
		stage.append(
			list(
				s.players.map(
					(p, i, arr) =>
						arr.findIndex((v) => v.score === p.score) + 1 + '. ' + p.name + ' · ' + p.score
				)
			)
		);
		const controls = el('div', '', 'controls');
		const label = el('label', 'Разбор вопросов ');
		const select = el('select');
		for (const [i, title] of [
			'Выберите вопрос',
			...s.history.map((r) => 'Вопрос ' + (r.index + 1))
		].entries()) {
			const opt = el('option', title);
			opt.value = String(i - 1);
			select.append(opt);
		}
		select.value = String(reviewIndex);
		select.onchange = () => {
			reviewIndex = Number(select.value);
			display(state, true);
		};
		label.append(select);
		controls.append(label);
		if (!embedded) controls.append(fullscreen());
		stage.append(controls);
		if (s.history[reviewIndex]) {
			const r = s.history[reviewIndex];
			stage.append(el('h2', r.text));
			roundDetails(stage, r);
		}
	} else if (s.question) {
		const meta = el('div', '', 'meta');
		meta.append(el('span', 'Вопрос ' + (s.index + 1) + ' из ' + s.total));
		if (s.reading) meta.append(el('span', 'Звучит вопрос…'));
		else if (s.phase === 'question') {
			timer = clock();
			meta.append(timer);
			updateClock();
		} else meta.append(el('span', 'Ответы раунда'));
		const length = s.question.text.length;
		const heading = el('h1', s.question.text);
		if (length > 150) heading.className = 'extra-long';
		else if (length > 85) heading.className = 'long';
		stage.append(meta, heading);
		if (s.question.image && !(s.round && s.round.answerImage)) {
			const image = el('img');
			image.alt = 'Иллюстрация к вопросу';
			image.onload = fitQuestion;
			image.src = s.question.image;
			stage.append(image);
		}
		if (s.phase === 'reveal' && s.round) {
			stage.append(el('div', '', 'ready'));
			status(s);
			roundDetails(stage, s.round, true);
			return;
		}
		if (s.question.kind === 'text') stage.append(el('p', 'Введите ответ на телефоне.', 'muted'));
		else {
			const ul = el('ul', '', 'options');
			s.question.options.forEach((v, i) => {
				const li = el('li');
				li.append(el('span', ABC[i], 'letter'), el('span', v));
				ul.append(li);
			});
			stage.append(ul);
			if (s.question.kind === 'multi')
				stage.append(el('p', 'Можно отметить несколько вариантов.', 'muted'));
		}
		fitQuestion();
	}
}
function fitQuestion() {
	if (!stage.classList.contains('question')) return;
	stage.classList.remove('compact');
	if (stage.offsetHeight > window.innerHeight + 1) stage.classList.add('compact');
}
window.addEventListener('resize', fitQuestion);
const screenId = Array.from(crypto.getRandomValues(new Uint8Array(12)), n => n.toString(16).padStart(2, '0')).join('');
async function poll() {
	const n = ++serial;
	const controller = new AbortController();
	const timeout = setTimeout(() => controller.abort(), 6000);
	try {
		const r = await fetch(path + '/state', {
			method: 'POST',
			headers: { Authorization: 'Bearer ' + key, 'X-TV-Id': screenId,
				'X-Voice': voiceEnabled && audio && audio.state === 'running' ? 'on' : 'off',
				'X-Voice-Done': narration && narration.done ? narration.reading || '' : '' },
			cache: 'no-store',
			credentials: 'omit',
			referrerPolicy: 'no-referrer',
			signal: controller.signal
		});
		if (serial !== n) return;
		if (r.status === 404) {
			show('Комната закрыта или ссылка экрана недействительна.');
			return;
		}
		if (!r.ok) throw Error('offline');
		const snapshot = await r.json();
		if (serial === n) display(snapshot);
	} catch {
		if (serial === n) show('Нет связи. Подключаемся снова…');
	} finally {
		clearTimeout(timeout);
	}
	if (serial === n)
		polling = setTimeout(
			poll,
			state && state.phase === 'finished' ? 2000 : state && state.phase === 'countdown' ? 250 : 500
		);
}
if (!/^[\da-f]{48}$/.test(key)) show('Откройте отдельную ссылку «Экран ТВ» из комнаты ведущего.');
else {
	poll();
	setInterval(updateClock, 50);
	document.addEventListener('visibilitychange', () => {
		if (!document.hidden) {
			clearTimeout(polling);
			poll();
		}
	});
}

if (!embedded) {
	const controls = document.createElement('div');
	controls.className = 'sound';
	setSound(false, false);
	effectsButton.onclick = () => setSound(!enabled, voiceEnabled);
	voiceButton.onclick = () => setSound(enabled, !voiceEnabled);
	controls.append(effectsButton, ' ', voiceButton);
	document.body.append(controls);
}
