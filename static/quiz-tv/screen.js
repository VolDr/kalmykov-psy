// Публичный клиент экрана: только read-only запросы. Имена и свободный текст — textContent.
const stage = document.querySelector('#stage');
const path = location.pathname.replace(/\/$/, '');
const storageKey = 'quiz-tv:' + path;
let key = location.hash.slice(1);
try {
	if (key) sessionStorage.setItem(storageKey, key); else key = sessionStorage.getItem(storageKey) || '';
} catch { /* приватный браузер: в памяти вкладки ключ по-прежнему работает */ }
if (location.hash) history.replaceState(null, '', location.pathname);
let state, signature, timer, tick, polling, serial = 0, reviewIndex = -1;
const ABC = 'АБВГДЕ';
function el(tag, value = '', cls = '') {
	const n = document.createElement(tag); n.textContent = value; if (cls) n.className = cls; return n;
}
function list(values, cls = 'people') {
	const ul = el('ul', '', cls); for (const value of values) ul.append(el('li', value)); return ul;
}
function fullscreen() {
	const b = el('button', 'На весь экран'); b.onclick = () => document.documentElement.requestFullscreen?.().catch(()=>{});
	return b;
}
function show(message) {
	state = null; signature = null; timer = null; clearInterval(pageTimer); stage.replaceChildren(el('h1', message));
}
function updateClock() {
	if (timer && state?.deadline) {
		const secs = Math.max(0, Math.ceil((state.deadline - state.now - (performance.now() - tick)) / 1000));
		timer.textContent = state.phase === 'countdown' ? String(secs) : secs + ' сек.';
	}
}
let pageTimer;
function roundDetails(parent, round, paginate=false) {
	parent.append(el('p', 'Правильный ответ: ' + round.key.join(' / '), 'pill'));
	parent.append(el('h2','Кто что ответил'));
	const rows = el('ul','','rows');
	const numPages=paginate ? Math.ceil(round.answers.length / 4) : 1;
	let page=0, label;
	function draw() {
		rows.replaceChildren();
		if(label)label.textContent=(page+1)+' / '+numPages;
		for (const p of (paginate ? round.answers.slice(page*4,page*4+4) : round.answers)) {
		const li = el('li','','answerrow');
		li.append(el('strong', p.name), el('span',p.selected.length ? p.selected.join(' · ') : 'Нет ответа',p.selected.length ? '' : 'skip'));
		rows.append(li);
		}
	}
	parent.append(rows);
	if(numPages>1){
		const tools=el('div','','controls');const prev=el('button','Назад'),next=el('button','Ещё ответы');
		label=el('span','','muted');
		const move=by=>{page=(page+by+numPages)%numPages;draw()};
		prev.onclick=()=>move(-1);next.onclick=()=>move(1);tools.append(prev,label,next);parent.append(tools);
		pageTimer=setInterval(()=>move(1),10000);
	}
	draw();
}
function display(s, force = false) {
	// Все изменения во время вопроса — только в таймере; не пересоздаём DOM каждую секунду.
	const sig = JSON.stringify([s.phase,s.paused,s.index,s.players,s.round,s.history.length]);
	state = s; tick = performance.now();
	if (!force && signature === sig) { updateClock(); return; }
	signature = sig; timer = null; clearInterval(pageTimer); stage.replaceChildren();
	if (s.paused) { stage.append(el('h1','Пауза'),el('p','Продолжим по сигналу ведущего.','muted')); return; }
	if (s.phase === 'lobby') {
		reviewIndex=-1;
		stage.append(el('p','Книжный квиз · Комната','pill'),el('h1',s.title),
			el('p','Откройте на телефоне ' + location.host + '/play и введите код:','muted'),el('p',s.code,'large'),
			el('h2',s.players.length ? 'В игре: ' + s.players.length : 'Ждём участников'),
			list(s.players.map(p=>p.name)),fullscreen());
	} else if (s.phase === 'countdown') {
		stage.append(el('p','Следующий вопрос','pill'),el('h1','Приготовьтесь')); timer=el('p','','large'); stage.append(timer); updateClock();
	} else if (s.phase === 'finished') {
		stage.append(el('p','Финал','pill'),el('h1',s.title),el('h2','Итоговые очки'));
		stage.append(list(s.players.map((p,i,arr)=> (arr.findIndex(v=>v.score===p.score)+1)+'. '+p.name+' · '+p.score)));
		const controls=el('div','','controls');const label=el('label','Разбор вопросов ');const select=el('select');
		for (const [i,title] of ['Выберите вопрос',...s.history.map(r=>'Вопрос '+(r.index+1))].entries()) {
			const opt=el('option',title);opt.value=String(i-1);select.append(opt);
		}
		select.value=String(reviewIndex);select.onchange=()=>{reviewIndex=Number(select.value);display(state,true)};
		label.append(select);controls.append(label,fullscreen());stage.append(controls);
		if(s.history[reviewIndex]) {const r=s.history[reviewIndex];stage.append(el('h2',r.text));roundDetails(stage,r);}
	} else if (s.question) {
		const meta=el('div','','meta');meta.append(el('span','Вопрос '+(s.index+1)+' из '+s.total));
		if (s.phase === 'question') { timer=el('span','','timer');meta.append(timer);updateClock(); }
		else meta.append(el('span','Ответы раунда'));
		stage.append(meta,el('h1',s.question.text));
		if(s.question.image) {const image=el('img');image.alt='Иллюстрация к вопросу';image.src=s.question.image;stage.append(image);}
		if (s.phase === 'reveal' && s.round) {roundDetails(stage, s.round, true);return;}
		if(s.question.kind==='text') stage.append(el('p','Введите ответ на телефоне.','muted'));
		else {
			const ul=el('ul','','options');
			s.question.options.forEach((v,i)=>{const li=el('li');li.append(el('span',ABC[i],'letter'),el('span',v));ul.append(li);}); stage.append(ul);
			if(s.question.kind==='multi')stage.append(el('p','Можно отметить несколько вариантов.','muted'));
		}
	}
}
async function poll() {
	const n=++serial;
	const controller = new AbortController();
	const timeout = setTimeout(()=>controller.abort(),6000);
	try {
		const r = await fetch(path+'/state',{headers:{Authorization:'Bearer '+key}, cache:'no-store', credentials:'omit', referrerPolicy:'no-referrer', signal:controller.signal});
		if (serial!==n) return;
		if (r.status===404) {show('Комната закрыта или ссылка экрана недействительна.');return;}
		if(!r.ok) throw Error('offline');
		display(await r.json());
	} catch {if(serial===n)show('Нет связи. Подключаемся снова…');} finally {clearTimeout(timeout);}
	if(serial===n)polling=setTimeout(poll, state?.phase==='finished' ? 3500 : 700);
}
if (!/^[\da-f]{48}$/.test(key)) show('Откройте отдельную ссылку «Экран ТВ» из комнаты ведущего.');
else {
	poll();setInterval(updateClock,150);
	document.addEventListener('visibilitychange',()=>{if(!document.hidden){clearTimeout(polling);poll();}});
}
