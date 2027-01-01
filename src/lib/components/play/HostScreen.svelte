<script lang="ts">
	import type { RoomAction, RoomView } from '#lib/data/game-room-types.js';
	let {
		view,
		busy,
		offline,
		error,
		send
	}: {
		view: RoomView;
		busy: boolean;
		offline: boolean;
		error: string;
		send: (action: RoomAction) => Promise<boolean>;
	} = $props();
	let frame: HTMLIFrameElement;
	let loaded = $state(false);
	let sound = $state(true);
	let voice = $state(true);
	const url = $derived(`/play/${view.code}/tv#${view.you.screenKey}`);
	function syncSound() {
		frame?.contentWindow?.dispatchEvent(new CustomEvent('quiz-sound', { detail: { effects: sound, voice } }));
	}
	function start() {
		syncSound();
		void send({ type: 'start' });
	}
</script>

<div class="tv-shell">
	<iframe
		title="Экран викторины"
		src={url}
		bind:this={frame}
		allow="autoplay; fullscreen"
		onload={() => {
			loaded = true;
			syncSound();
		}}
	></iframe>
	<footer>
		{#if offline || error}<span role="alert">
				{offline ? 'Восстанавливаем связь…' : error}
			</span>{/if}
		{#if view.phase === 'lobby'}
			<button
				class="primary"
				disabled={!loaded || busy || offline || !view.players.some((p) => p.connected)}
				onclick={start}
			>
				Начать игру
			</button>
		{:else if view.phase === 'finished'}
			<button class="primary" disabled={busy || offline} onclick={() => send({ type: 'restart' })}>
				Сыграть ещё раз
			</button>
			<a href="/play">Другой квиз</a>
		{:else}
			<button
				disabled={busy || offline}
				onclick={() => send({ type: view.paused ? 'resume' : 'pause' })}
			>
				{view.paused ? 'Продолжить' : 'Пауза'}
			</button>
		{/if}
		<button
			aria-pressed={sound}
			onclick={() => {
				sound = !sound;
				syncSound();
			}}
		>
			Эффекты {sound ? 'вкл.' : 'выкл.'}
		</button>
		<button
			aria-pressed={voice}
			onclick={() => {
				voice = !voice;
				syncSound();
			}}
		>
			Голос {voice ? 'вкл.' : 'выкл.'}
		</button>
		<button
			onclick={() =>
				document.fullscreenElement
					? document.exitFullscreen()
					: document.documentElement.requestFullscreen?.().catch(() => {})}
		>
			Во весь экран
		</button>
		{#if view.phase === 'lobby'}<a href={url} target="_blank" rel="noopener noreferrer">
				Отдельный экран
			</a>{/if}
	</footer>
</div>

<style>
	.tv-shell {
		position: fixed;
		inset: 0;
		z-index: 9999;
		background: #000;
		color: white;
		display: flex;
		flex-direction: column;
	}
	iframe {
		flex: 1;
		min-height: 0;
		width: 100%;
		border: 0;
	}
	footer {
		display: flex;
		justify-content: center;
		align-items: center;
		padding: 0.45em;
		flex-wrap: wrap;
		font-size: 1.3vw;
		font-size: clamp(14px, 1.3vw, 26px);
		border-top: 1px solid #252525;
	}
	button,
	a {
		margin: 0.15em 0.32em;
		cursor: pointer;
		background: #18181c;
		border-radius: 2em;
		padding: 0.5em 1.15em;
		color: white;
	}
	.primary {
		background: #ffcf66;
		color: #13100a;
		font-weight: 700;
	}
	button:disabled {
		opacity: 0.5;
	}
	button:focus-visible,
	a:focus-visible {
		outline: 3px solid #aeb8ff;
		outline-offset: 3px;
	}
</style>
