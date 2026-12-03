<script lang="ts">
	// @ts-nocheck
	import { onMount } from 'svelte';
	import { Camera, CameraOff, Mic, MicOff, MonitorUp, PhoneOff, ShieldCheck, Copy, Check, ArrowRight, AlertCircle, MessageCircle, Send, X, Users, Video, RefreshCw, Sparkles, Settings2, Volume2, Hand, UserX, Trash2, Lock, LockOpen } from '@lucide/svelte';
	import { ServerConnection } from '#lib/galene/protocol.js';
	import { createBackgroundBlur, type BlurSession, type BlurStrength } from '#lib/meet/background-blur.js';

	let { inviteRoom = '', inviteTokenValue = '', inviteCode = '' }: { inviteRoom?: string; inviteTokenValue?: string; inviteCode?: string } = $props();

	let localVideo: HTMLVideoElement | null = $state(null);
	let localStream: MediaStream | null = $state(null);
	let displayStream: MediaStream | null = $state(null);
	type BlurMode = 'off' | 'light' | 'strong' | 'max';
	const BLUR_STORAGE_KEY = 'kalmykov-meet-blur-mode';
	const BLUR_OPTIONS: { mode: BlurMode; label: string }[] = [
		{ mode: 'off', label: 'Без размытия' },
		{ mode: 'light', label: 'Легкое' },
		{ mode: 'strong', label: 'Сильное' },
		{ mode: 'max', label: 'Максимальное' }
	];
	let blurMode = $state<BlurMode>('off');
	let blurMenuOpen = $state(false);
	let blurBusy = $state(false);
	let blurSession: BlurSession | null = null;
	let blurInput: MediaStream | null = null;
	let blurVersion = 0;
	let screenStream: MediaStream | null = $state(null);
	let outgoing: any = null;
	let screenOutgoing: any = null;
	let connection: any = null;
	let cameraEnabled = $state(true);
	let micEnabled = $state(true);
	let loading = $state(false);

	let error = $state('');
	const DEVICE_STORAGE_PREFIX = 'kalmykov-meet-device-';
	let cameras: MediaDeviceInfo[] = $state([]);
	let microphones: MediaDeviceInfo[] = $state([]);
	let speakers: MediaDeviceInfo[] = $state([]);
	let selectedCameraId = $state('');
	let selectedMicId = $state('');
	let selectedSpeakerId = $state('');
	let speakerOutputSupported = $state(false);
	let speakerPermissionSupported = $state(false);
	let devicesOpen = $state(false);
	let deviceSwitching = $state(false);
	let mediaRequestVersion = 0;

	const DISPLAY_NAME_KEY = 'kalmykov-meet-display-name';
	let name = $state('');
	let inviteToken = $state('');
	let room = $state('');
	let copied = $state(false);
	let state = $state<'preview'|'connecting'|'connected'|'kicked'>('preview');
	let kickedReason = $state('Ведущий исключил вас из встречи.');
	let participants: { id: string; source: string; name: string; stream: MediaStream | null; label: string; mediaStatus: string }[] = $state([]);
	let remoteUsers: { id: string; name: string; raised: boolean; raisedAt: number | null }[] = $state([]);
	let userCount = $state(1);
	let canPresent = $state(false);
	let isModerator = $state(false);
	let roomLocked = $state(false);
	let roomLockPending = $state(false);
	let myHandRaised = $state(false);
	let myHandRaisedAt = $state<number | null>(null);
	let handPending = $state(false);
	let handSoundContext: AudioContext | null = null;
	let membersOpen = $state(false);
	let chatOpen = $state(false);
	let chatText = $state('');

	let messages: { id: string; source: string; name: string; text: string; self: boolean }[] = $state([]);
	// Galene user data carries a UTC timestamp when the hand is raised, so all clients
	// (including late joiners) reconstruct the same queue instead of relying on
	// local arrival order of asynchronous WebSocket events.
	const handQueue = $derived.by(() => {
		const entries = [
			...(myHandRaised ? [{ id: '__self__', name: 'Вы', at: myHandRaisedAt ?? Number.MAX_SAFE_INTEGER }] : []),
			...remoteUsers.filter(u => u.raised).map(u => ({ id: u.id, name: u.name, at: u.raisedAt ?? Number.MAX_SAFE_INTEGER }))
		];
		return entries.sort((a, b) => a.at - b.at || a.id.localeCompare(b.id));
	});
	const handPosition = (id: string) => handQueue.findIndex(u => u.id === id) + 1;
	const tileOrder = (id: string, label = '') => {
		const inQueue = handPosition(id);
		const streamOffset = label === 'screenshare' ? 1 : 0;
		if (inQueue) return inQueue * 10 + streamOffset;
		if (id === '__self__') return 10000;
		const index = remoteUsers.findIndex(u => u.id === id);
		return 10010 + (index === -1 ? remoteUsers.length : index) * 10 + streamOffset;
	};
	const orderedRemoteUsers = $derived([...remoteUsers].sort((a, b) => tileOrder(a.id) - tileOrder(b.id)));
	const streamAction = (node: HTMLVideoElement, value: MediaStream | null) => {
		node.srcObject = value;
		node.play().catch(() => {});
		return { update(next: MediaStream | null) { node.srcObject = next; if (next) node.play().catch(() => {}); }, destroy() { node.srcObject = null; } };
	};

	// Output selection applies only to incoming media, never to the self-preview.
	const sinkAction = (node: HTMLVideoElement, sinkId: string) => {
		const apply = (id: string) => {
			if (typeof node.setSinkId !== 'function') return;
			void node.setSinkId(id).catch(() => {
				if (id) error = 'Не удалось выбрать динамики. Проверьте разрешение браузера.';
			});
		};
		apply(sinkId);
		return { update: apply };
	};
	async function refreshDevices() {
		if (!navigator.mediaDevices?.enumerateDevices) return;
		try {
			const devices = await navigator.mediaDevices.enumerateDevices();
			cameras = devices.filter(d => d.kind === 'videoinput' && d.deviceId && d.deviceId !== 'default');
			microphones = devices.filter(d => d.kind === 'audioinput' && d.deviceId && d.deviceId !== 'default');
			speakers = devices.filter(d => d.kind === 'audiooutput' && d.deviceId && d.deviceId !== 'default');
		} catch { /* Browsers may restrict device enumeration before permission. */ }
	}
	function saveDeviceChoice(kind: 'camera' | 'mic' | 'speaker', id: string) {
		try {
			if (id) localStorage.setItem(DEVICE_STORAGE_PREFIX + kind, id);
			else localStorage.removeItem(DEVICE_STORAGE_PREFIX + kind);
		} catch {}
	}
	async function switchInputDevice(kind: 'camera' | 'mic', id: string) {
		if (deviceSwitching) return;
		const previous = kind === 'camera' ? selectedCameraId : selectedMicId;
		if (id === previous) return;
		if (kind === 'camera') selectedCameraId = id;
		else selectedMicId = id;
		// A disabled input remains disabled; store its selection for when it is enabled.
		if ((kind === 'camera' && !cameraEnabled) || (kind === 'mic' && !micEnabled)) {
			saveDeviceChoice(kind, id);
			return;
		}
		deviceSwitching = true;
		const ok = await preview();
		if (ok) {
			const actual = kind === 'camera' ? selectedCameraId : selectedMicId;
			saveDeviceChoice(kind, actual);
			if (actual !== id) error = 'Выбранное устройство недоступно. Используется устройство по умолчанию.';
		}
		else {
			if (kind === 'camera') selectedCameraId = previous;
			else selectedMicId = previous;
			// A failed getUserMedia request does not replace the active stream.
			error = 'Не удалось переключить устройство. Проверьте, подключено ли оно.';
		}
		deviceSwitching = false;
	}
	async function switchSpeakerDevice(id: string) {
		if (id === selectedSpeakerId) return;
		if (id && !speakerOutputSupported) {
			error = 'Ваш браузер не поддерживает выбор устройства вывода звука.';
			return;
		}
		const previous = selectedSpeakerId;
		const nodes = Array.from(document.querySelectorAll<HTMLVideoElement>('.call .tile video:not(.self-video)'));
		try {
			await Promise.all(nodes.map(node => node.setSinkId(id)));
			selectedSpeakerId = id;
			saveDeviceChoice('speaker', id);
			if (handSoundContext && typeof (handSoundContext as any).setSinkId === 'function') {
				void (handSoundContext as any).setSinkId(id).catch(() => {});
			}
		} catch {
			await Promise.allSettled(nodes.map(node => node.setSinkId(previous)));
			error = 'Не удалось переключить динамики. Выберите устройство в настройках браузера или разрешите доступ к нему.';
		}
	}
	async function requestSpeakerAccess() {
		if (!navigator.mediaDevices?.selectAudioOutput) return;
		try {
			// Must be called directly from a click for browsers that require activation.
			const chosen = await navigator.mediaDevices.selectAudioOutput();
			await refreshDevices();
			await switchSpeakerDevice(chosen.deviceId);
		} catch (e) {
			if ((e as DOMException)?.name !== 'NotAllowedError') error = 'Не удалось получить доступ к динамикам.';
		}
	}
	function toggleDeviceSettings() {
		devicesOpen = !devicesOpen;
		if (devicesOpen) {
			blurMenuOpen = false;
			void refreshDevices();
		}
	}
	const stop = (media: MediaStream | null) => media?.getTracks().forEach(t => t.stop());
	const cleanRemote = () => {
		participants = []; remoteUsers = []; userCount = 1; myHandRaised = false; myHandRaisedAt = null;
		handPending = false; membersOpen = false; messages = [];
	};
	function closeConnection() {
		const old = connection;
		connection = null;
		// Stop any RTC receiver still referenced by Galene, including streams not yet rendered.
		try { Object.values(old?.down ?? {}).forEach((down: any) => stop(down?.stream ?? null)); } catch {}
		try { old?.close(); } catch {}
		outgoing = null; screenOutgoing = null;
		stop(screenStream); screenStream = null;
		// Stop inbound tracks immediately, even if the WebSocket close event is delayed.
		participants.forEach(p => stop(p.stream));
		cleanRemote();
		isModerator = false;
		roomLocked = false;
		roomLockPending = false;
	}

	function kickStorageKey() { return 'kalmykov-meet-kicked:' + (inviteCode || room); }
	function disconnectKicked(reason?: string) {
		if (state === 'kicked') return;
		kickedReason = reason?.trim() || 'Ведущий исключил вас из встречи.';
		try { window.localStorage.setItem(kickStorageKey(), '1'); } catch {}
		mediaRequestVersion++;
		blurVersion++;
		blurSession?.stop(); blurSession = null; blurInput = null;
		closeConnection();
		if (displayStream !== localStream) stop(displayStream);
		stop(localStream);
		localStream = null; displayStream = null;
		canPresent = false; chatOpen = false; blurMenuOpen = false; devicesOpen = false;
		state = 'kicked';
	}
	function enableHandSound() {
		try {
			if (!handSoundContext) {
				handSoundContext = new window.AudioContext();
				if (selectedSpeakerId && typeof (handSoundContext as any).setSinkId === 'function') {
					void (handSoundContext as any).setSinkId(selectedSpeakerId).catch(() => {});
				}
			}
			void handSoundContext.resume().catch(() => {});
		} catch { /* Sound is optional when the browser blocks audio. */ }
	}
	function playHandSound() {
		const audio = handSoundContext;
		if (!audio || audio.state !== 'running') return;
		try {
			const start = audio.currentTime;
			const oscillator = audio.createOscillator();
			const gain = audio.createGain();
			oscillator.type = 'sine';
			oscillator.frequency.setValueAtTime(660, start);
			oscillator.frequency.setValueAtTime(880, start + 0.11);
			gain.gain.setValueAtTime(0.0001, start);
			gain.gain.exponentialRampToValueAtTime(0.09, start + 0.02);
			gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.29);
			oscillator.connect(gain);
			gain.connect(audio.destination);
			oscillator.start(start);
			oscillator.stop(start + 0.30);
		} catch { /* Browser audio may be unavailable. */ }
	}

	async function preview(): Promise<boolean> {
		if (!navigator.mediaDevices?.getUserMedia) { error = 'Для доступа к камере нужен HTTPS.'; return false; }
		const ticket = ++mediaRequestVersion;
		loading = true;
		error = '';
		let next: MediaStream | null = null;
		try {
			const audio: MediaTrackConstraints | boolean = micEnabled
				? (selectedMicId ? { deviceId: { exact: selectedMicId } } : true) : false;
			const video: MediaTrackConstraints | boolean = cameraEnabled
				? (selectedCameraId ? { deviceId: { exact: selectedCameraId } } : true) : false;
			// getUserMedia({ audio:false, video:false }) throws, so don't request it.
			if (audio || video) {
				try {
					next = await navigator.mediaDevices.getUserMedia({ audio, video });
				} catch (cause) {
					// A previously selected device may have been unplugged since last visit.
					// Fall back to system defaults only for device-not-found errors.
					const missingDevice = ['OverconstrainedError', 'NotFoundError'].includes((cause as Error)?.name);
					if (!missingDevice || !(selectedCameraId || selectedMicId)) throw cause;
					next = await navigator.mediaDevices.getUserMedia({ audio: Boolean(audio), video: Boolean(video) });
					if (ticket === mediaRequestVersion) {
						if (video && selectedCameraId) { selectedCameraId = ''; saveDeviceChoice('camera', ''); }
						if (audio && selectedMicId) { selectedMicId = ''; saveDeviceChoice('mic', ''); }
					}
				}
			}
			if (ticket !== mediaRequestVersion || state === 'kicked') { stop(next); return false; }
			const previous = localStream;
			blurVersion++;
			blurSession?.stop(); blurSession = null; blurInput = null;
			blurBusy = false;
			localStream = next;
			displayStream = next;
			showLocalStream(next);
			stop(previous);
			if (blurMode !== 'off' && next?.getVideoTracks().length) await applyBackgroundBlur();
			else if (state === 'connected' && canPresent) {
				if (next) publishLocalMedia(next);
				else { outgoing?.close(); outgoing = null; }
			}
			void refreshDevices();
			return true;
		} catch {
			stop(next);
			if (ticket === mediaRequestVersion) error = 'Не удалось открыть выбранную камеру или микрофон. Проверьте подключение и разрешения браузера.';
			return false;
		} finally {
			if (ticket === mediaRequestVersion) loading = false;
		}
	}
	async function toggleCamera() {
		cameraEnabled = !cameraEnabled;
		const track = localStream?.getVideoTracks()[0];
		if (track) track.enabled = cameraEnabled;
		else if (cameraEnabled) await preview();
	}
	async function toggleMic() {
		micEnabled = !micEnabled;
		const track = localStream?.getAudioTracks()[0];
		if (track) track.enabled = micEnabled;
		else if (micEnabled) await preview();
	}
	function publish(media: MediaStream, label: string) {
		if (!connection || !canPresent) return null;
		const c = connection.newUpStream();
		c.label = label;
		c.setStream(media);
		c.onerror = (e: unknown) => { error = 'Ошибка передачи видео: ' + String(e); };
		c.onstatus = (status: string) => {
			if (status === 'failed') error = 'Не удалось установить медиасоединение для отправки видео. Проверьте TURN и UDP-порты.';
		};
		// Follow Galene's reference client: explicit send-only transceivers ensure
		// that each upstream track is negotiated in both joining orders.
		media.getTracks().forEach(t => c.pc.addTransceiver(t, {
			direction: 'sendonly',
			streams: [media]
		}));
		return c;
	}
	function showLocalStream(stream: MediaStream | null) {
		if (!localVideo || state === 'connected') return;
		localVideo.srcObject = stream;
		if (stream) void localVideo.play().catch(() => {});
	}
	function saveBlurPreference() {
		try { window.localStorage.setItem(BLUR_STORAGE_KEY, blurMode); } catch {}
	}
	async function applyBackgroundBlur() {
		const ticket = ++blurVersion;
		const camera = localStream;
		if (blurMode === 'off' || !camera?.getVideoTracks().length) {
			blurSession?.stop();
			blurSession = null;
			blurInput = null;
			blurBusy = false;
			displayStream = camera;
			showLocalStream(camera);
			if (camera && state === 'connected' && canPresent) publishLocalMedia(camera);
			return;
		}

		blurBusy = true;
		// Longpipe uses discrete blur-pyramid depths: 0.5 is one level below 1.0 (maximum).
		const strength: BlurStrength = blurMode === 'light' ? 0.2 : blurMode === 'max' ? 1.0 : 0.5;
		let newSession: BlurSession | null = null;
		try {
			if (blurSession && blurInput === camera) {
				// The resulting MediaStream and WebRTC sender stay unchanged.
				await blurSession.setStrength(strength);
				return;
			}
			newSession = await createBackgroundBlur(camera, strength, (message) => {
				if (blurInput !== camera || blurMode === 'off') return;
				error = 'Размытие фона отключено: ' + message;
				blurMode = 'off';
				saveBlurPreference();
				void applyBackgroundBlur();
			});
			// Do not publish a temporary unfiltered output while downloading
			// weights or initializing the GPU model.
			await newSession.ready;
			if (ticket !== blurVersion || localStream !== camera) return;
			blurSession?.stop();
			blurSession = newSession;
			blurInput = camera;
			displayStream = newSession.stream;
			showLocalStream(displayStream);
			if (state === 'connected' && canPresent) publishLocalMedia(displayStream);
			newSession = null; // now owned by blurSession
		} catch (cause) {
			if (ticket !== blurVersion) return;
			blurSession?.stop();
			blurSession = null;
			blurInput = null;
			blurMode = 'off';
			saveBlurPreference();
			displayStream = camera;
			showLocalStream(camera);
			if (camera && state === 'connected' && canPresent) publishLocalMedia(camera);
			error = 'Не удалось включить Longpipe: ' +
				(cause instanceof Error ? cause.message : String(cause));
		} finally {
			newSession?.stop();
			if (ticket === blurVersion) blurBusy = false;
		}
	}
	function chooseBlurMode(value: BlurMode) {
		if (blurBusy) return;
		blurMode = value;
		blurMenuOpen = false;
		saveBlurPreference();
		void applyBackgroundBlur();
	}
	function publishLocalMedia(stream: MediaStream) {
		if (!connection || !canPresent) return;
		try {
			outgoing?.close();
			outgoing = publish(stream, 'camera');
		} catch (e) {
			error = 'Не удалось передать видео: ' + (e instanceof Error ? e.message : String(e));
		}
	}
	async function join() {
		if (!name.trim() || !room.trim() || (!inviteCode && !inviteToken) || state !== 'preview') return;
		// Unlock Web Audio in the click gesture, before awaiting credentials or WebSocket.
		enableHandSound();
		try { window.localStorage.setItem(DISPLAY_NAME_KEY, name.trim()); } catch {}
		state = 'connecting'; error = '';
		try {
			// One invitation URL for everyone. Privileges come from the site's
			// authenticated admin session and are selected only on the server.
			let credential = inviteToken;
			if (inviteCode) {
				const access = await fetch('/api/meet/join', {
					method: 'POST',
					headers: { 'Content-Type': 'application/json' },
					body: JSON.stringify({ code: inviteCode }),
					cache: 'no-store',
					credentials: 'same-origin'
				});
				if (!access.ok) {
					const problem = await access.json().catch(() => null);
					throw new Error(problem?.error || 'Не удалось получить доступ к комнате.');
				}
				const accessData = await access.json();
				credential = accessData.token;
			}
			const response = await fetch('/api/meet/status?room=' + encodeURIComponent(room), {
				cache: 'no-store'
			});
			if (!response.ok) {
				const details = await response.json().catch(() => null);
				throw new Error(details?.error || 'Комната не найдена или сервер недоступен (' + response.status + ').');
			}
			const info = await response.json();
			const sc = new ServerConnection();
			connection = sc;
			sc.onconnected = () => { sc.join(info.name, name.trim(), { type: 'token', token: credential }).catch((e: Error) => { error = e.message; leave(); }); };
			sc.onerror = (e: unknown) => { error = 'Ошибка соединения: ' + String(e); };
			sc.onclose = (_code: number, reason: string) => {
				if (connection !== sc) return;
				if (/kicked|исключ/i.test(reason || '')) { disconnectKicked('Ведущий исключил вас из встречи.'); return; }
				closeConnection();
				state = 'preview';
			};
			sc.onjoined = (kind: string, group: string, perms: string[], status: unknown, _data: unknown, code: string, message: string) => {
				if (kind === 'join' || kind === 'change') {
					// Galene broadcasts authoritative group status after a lock/unlock.
					if (status && typeof status === 'object') {
						roomLocked = (status as { locked?: boolean }).locked === true;
						roomLockPending = false;
					}
				}
				if (kind === 'fail') { error = message || code || 'Не удалось войти в комнату.'; leave(); return; }
				if (kind === 'join') {
					try { window.localStorage.setItem(DISPLAY_NAME_KEY, name.trim()); } catch {}
					state = 'connected';
					canPresent = perms.includes('present');
					isModerator = perms.includes('op');
					sc.request({ '': ['audio', 'video'] });
					if (displayStream && canPresent) publishLocalMedia(displayStream);
					if (!canPresent) error = 'У аккаунта нет права трансляции (present).';
				}
				if (kind === 'change') {
					canPresent = perms.includes('present');
					isModerator = perms.includes('op');
				}
			};
			sc.onuser = (id: string, kind: string) => {
				if (connection !== sc || state === 'kicked') return;
				const oldRaised = remoteUsers.find(u => u.id === id)?.raised === true;
				remoteUsers = Object.entries(sc.users)
					.filter(([userId]) => userId !== sc.id)
					.map(([userId, user]) => ({
						id: userId,
						name: (user as { username?: string }).username || 'Участник',
						raised: (user as { data?: { raisehand?: boolean } }).data?.raisehand === true,
						raisedAt: Number.isFinite((user as { data?: { raisedAt?: number } }).data?.raisedAt) &&
							(user as { data?: { raisedAt?: number } }).data!.raisedAt! > 0
							? (user as { data: { raisedAt: number } }).data.raisedAt : null
					}));
				if (kind === 'change' && id !== sc.id && state === 'connected' &&
					!oldRaised && remoteUsers.find(u => u.id === id)?.raised) playHandSound();
				myHandRaised = sc.users[sc.id]?.data?.raisehand === true;
				myHandRaisedAt = myHandRaised && Number.isFinite(sc.users[sc.id]?.data?.raisedAt)
					? sc.users[sc.id].data.raisedAt : null;
				if (id === sc.id) handPending = false;
				userCount = remoteUsers.length + 1;
				// Re-request tracks when a later participant begins presenting.
				// Without this, the first person in the room can miss the
				// stream that appeared after their initial track request.
				if (id !== sc.id && sc.group && (kind === 'add' || kind === 'change')) {
					sc.request({ '': ['audio', 'video'] });
				}
			};
			sc.ondownstream = (down: any) => {
				if (connection !== sc || state === 'kicked') { stop(down.stream ?? null); return; }
				const update = (media: MediaStream | null, mediaStatus: string) => {
					if (connection !== sc || state === 'kicked') { stop(media); return; }
					const previous = participants.find(p => p.id === down.id);
					participants = [
						...participants.filter(p => p.id !== down.id),
						{
							id: down.id,
							source: down.source || '',
							name: down.username || previous?.name || 'Участник',
							stream: media || previous?.stream || null,
							label: down.label || 'camera',
							mediaStatus
						}
					];
				};
				// Show the participant immediately, even before the first
				// WebRTC track arrives, and surface a media connection failure.
				update(down.stream || null, 'connecting');
				down.ondowntrack = (_track: MediaStreamTrack, _transceiver: unknown, media: MediaStream) => {
					update(media, 'connected');
				};
				down.onnegotiationcompleted = () => {
					update(down.stream || null, down.stream ? 'connected' : 'connecting');
				};
				down.onstatus = (status: string) => {
					if (status === 'failed' || status === 'disconnected') {
						update(down.stream || null, status);
					}
				};
				down.onclose = () => { participants = participants.filter(p => p.id !== down.id); };
				down.onerror = (e: unknown) => {
					console.warn('Galene receive stream', e);
					update(down.stream || null, 'failed');
				};
			};
			sc.onchat = (id: string, source: string, _dest: string, username: string, _time: Date, _privileged: boolean, _history: boolean, kind: string, value: string) => {
				if (kind === 'caption') return;
				messages = [...messages.slice(-99), { id: id || crypto.randomUUID(), source: source || '', name: username || 'Участник', text: value, self: source === sc.id }];
			};
			sc.onusermessage = (_id: string, _dest: string, _username: string, _time: Date, privileged: boolean, kind: string, operationError: string, value: unknown) => {
				if (operationError) { roomLockPending = false; handPending = false; error = 'Galene: ' + operationError; return; }
				if (kind === 'kicked' && privileged) { disconnectKicked('Ведущий исключил вас из встречи.'); return; }
				if (kind === 'mute' && privileged) {
					micEnabled = false;
					// The sender's audio track must be disabled, not just the UI icon.
					localStream?.getAudioTracks().forEach(track => { track.enabled = false; });
					displayStream?.getAudioTracks().forEach(track => { track.enabled = false; });
					error = 'Ведущий выключил ваш микрофон. Включить его обратно можете только вы.';
					return;
				}
				if (kind === 'error' && privileged) {
					roomLockPending = false; handPending = false;
					error = 'Galene: ' + String(value || 'Команда не выполнена.');
					return;
				}
				if (kind === 'clearchat' && privileged) {
					const filter = value && typeof value === 'object' ? value as { id?: string; userId?: string } : null;
					if (!filter) messages = [];
					else messages = messages.filter(m => !((!filter.id || m.id === filter.id) && (!filter.userId || m.source === filter.userId)));
				}
			};
			sc.connect(info.endpoint);
		} catch (e) { error = e instanceof Error ? e.message : String(e); leave(); }
	}
	function leave() { closeConnection(); state = 'preview'; canPresent = false; }
	async function shareScreen() {
		if (screenStream) {
			screenOutgoing?.close(); screenOutgoing = null;
			stop(screenStream); screenStream = null; return;
		}
		try {
			const media = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: false });
			screenStream = media;
			screenOutgoing = publish(media, 'screenshare');
			media.getVideoTracks()[0].addEventListener('ended', () => {
				screenOutgoing?.close(); screenOutgoing = null;
				stop(screenStream); screenStream = null;
			}, { once: true });
		} catch (e) { if ((e as Error)?.name !== 'NotAllowedError') error = 'Не удалось показать экран.'; }
	}
	function toggleHand() {
		if (!connection || state !== 'connected' || handPending) return;
		enableHandSound();
		handPending = true;
		const isRaising = !myHandRaised;
		try {
			connection.userAction('setdata', connection.id, {
				raisehand: isRaising ? true : null,
				raisedAt: isRaising ? Date.now() : null
			});
			if (isRaising) playHandSound();
		} catch {
			handPending = false;
			error = 'Не удалось изменить статус поднятой руки.';
		}
	}
	function kickUser(id: string, username: string) {
		if (!isModerator || !connection || id === connection.id || !remoteUsers.some(user => user.id === id)) return;
		if (!window.confirm('Исключить участника «' + username + '» из встречи?')) return;
		try { connection.userAction('kick', id); }
		catch { error = 'Не удалось исключить участника.'; }
	}
	function muteUser(id: string, username: string) {
		if (!isModerator || !connection || state !== 'connected' ||
			id === connection.id || !remoteUsers.some(user => user.id === id)) return;
		try {
			connection.userMessage('mute', id);
		} catch {
			error = 'Не удалось выключить микрофон участника «' + username + '».';
		}
	}
	function toggleRoomLock() {
		if (!isModerator || !connection || state !== 'connected' || roomLockPending) return;
		const next = !roomLocked;
		if (next && !window.confirm('Закрыть комнату для новых участников? Уже подключенные останутся в звонке.')) return;
		roomLockPending = true;
		try {
			connection.groupAction(next ? 'lock' : 'unlock', next ? 'Ведущий закрыл вход в комнату.' : '');
			// State is updated only after Galene sends joined(change) with status.
			// Recover the button if the server does not confirm the command.
			window.setTimeout(() => { roomLockPending = false; }, 5000);
		} catch {
			roomLockPending = false;
			error = 'Не удалось изменить доступ в комнату.';
		}
	}
	function clearChat(message?: { id: string; source: string; name: string }) {
		if (!isModerator || !connection) return;
		const prompt = message ? 'Удалить сообщение участника «' + message.name + '» для всех?' : 'Очистить историю чата для всех участников?';
		if (!window.confirm(prompt)) return;
		try {
			if (message) {
				if (!message.id || !message.source) throw new Error('Нет идентификатора сообщения.');
				connection.groupAction('clearchat', { id: message.id, userId: message.source });
			} else connection.groupAction('clearchat');
		} catch { error = 'Не удалось удалить сообщение или очистить чат.'; }
	}
	function sendChat() {
		const value = chatText.trim();
		if (!value || !connection) return;
		try { connection.chat('', '', value); chatText = ''; } catch { error = 'Сообщение не отправлено.'; }
	}
	async function copyLink() {
		try {
			await navigator.clipboard.writeText(window.location.href);
			copied = true; window.setTimeout(() => copied = false, 1800);
		} catch { error = 'Не удалось скопировать ссылку.'; }
	}
	onMount(() => {
		speakerOutputSupported = typeof HTMLMediaElement !== 'undefined' && typeof HTMLMediaElement.prototype.setSinkId === 'function';
		speakerPermissionSupported = typeof navigator.mediaDevices?.selectAudioOutput === 'function';
		try {
			selectedCameraId = localStorage.getItem(DEVICE_STORAGE_PREFIX + 'camera') || '';
			selectedMicId = localStorage.getItem(DEVICE_STORAGE_PREFIX + 'mic') || '';
			selectedSpeakerId = localStorage.getItem(DEVICE_STORAGE_PREFIX + 'speaker') || '';
		} catch {}
		const handleDeviceChange = () => { void refreshDevices(); };
		navigator.mediaDevices?.addEventListener?.('devicechange', handleDeviceChange);
		void refreshDevices();
		const params = new URLSearchParams(window.location.search);
		room = inviteRoom || params.get('room') || '';
		const invite = new URLSearchParams(window.location.hash.replace(/^#/, ''));
		inviteToken = inviteTokenValue || invite.get('token') || '';
		try { name = window.localStorage.getItem(DISPLAY_NAME_KEY) || ''; } catch { name = ''; }
		try {
			const savedBlur = window.localStorage.getItem(BLUR_STORAGE_KEY);
			blurMode = savedBlur === 'light' || savedBlur === 'strong' || savedBlur === 'max' ? savedBlur : 'off';
		} catch { blurMode = 'off'; }
		try { if (window.localStorage.getItem(kickStorageKey()) === '1') state = 'kicked'; } catch {}
		if (state !== 'kicked') preview();
		return () => { navigator.mediaDevices?.removeEventListener?.('devicechange', handleDeviceChange); mediaRequestVersion++; void handSoundContext?.close().catch(() => {}); handSoundContext = null; blurVersion++; blurSession?.stop(); blurSession = null; blurInput = null; closeConnection(); stop(localStream); };
	});
</script>

<svelte:head>
	<title>Видеовстреча — Андрей Калмыков</title>
	<meta name="robots" content="noindex, nofollow" />
	<meta name="referrer" content="no-referrer" />
	<meta name="description" content="Защищенное пространство для онлайн-встреч." />
</svelte:head>


{#snippet deviceSettings()}
	<div class="device-popover" role="group" aria-label="Настройки устройств">
		<div class="device-heading"><strong>Устройства</strong><button type="button" onclick={() => devicesOpen = false} aria-label="Закрыть настройки"><X size={18}/></button></div>
		<label for="meet-camera-device">Камера</label>
		<select id="meet-camera-device" value={selectedCameraId} disabled={deviceSwitching} onchange={(e) => void switchInputDevice('camera', e.currentTarget.value)}>
			<option value="">По умолчанию</option>
			{#each cameras as device, i (device.deviceId)}<option value={device.deviceId}>{device.label || 'Камера ' + (i + 1)}</option>{/each}
		</select>
		<label for="meet-mic-device">Микрофон</label>
		<select id="meet-mic-device" value={selectedMicId} disabled={deviceSwitching} onchange={(e) => void switchInputDevice('mic', e.currentTarget.value)}>
			<option value="">По умолчанию</option>
			{#each microphones as device, i (device.deviceId)}<option value={device.deviceId}>{device.label || 'Микрофон ' + (i + 1)}</option>{/each}
		</select>
		<label for="meet-speaker-device">Динамики / наушники</label>
		{#if speakerOutputSupported}
			<select id="meet-speaker-device" value={selectedSpeakerId} onchange={(e) => void switchSpeakerDevice(e.currentTarget.value)}>
				<option value="">Системный вывод</option>
				{#each speakers as device, i (device.deviceId)}<option value={device.deviceId}>{device.label || 'Устройство вывода ' + (i + 1)}</option>{/each}
			</select>
			{#if speakerPermissionSupported}<button type="button" class="device-request" onclick={requestSpeakerAccess}><Volume2 size={15}/> Выбрать другие динамики…</button>{/if}
			<small class="device-help">Звук собеседников воспроизводится на выбранном устройстве. Системный вывод используется по умолчанию.</small>
		{:else}
			<small class="device-help">Этот браузер не поддерживает выбор динамиков на сайте. Настройте вывод звука в системе или браузере.</small>
		{/if}
		<button type="button" class="device-refresh" onclick={refreshDevices}><RefreshCw size={14}/> Обновить список устройств</button>
	</div>
{/snippet}

<div class="meet">
	<header class="header">
		<a class="brand" href="/"><span class="brand-name">Андрей Калмыков</span><small>психолог-консультант</small></a>
		<div class="private"><ShieldCheck size={17}/> Видеовстречи</div>
	</header>
	{#if state === 'kicked'}
		<section class="kicked-view" role="status">
			<div class="kicked-panel">
				<UserX size={45}/>
				<h1>Вы исключены из встречи</h1>
				<p>{kickedReason}</p>
				<p>Связь и видеопотоки отключены. Для повторного доступа обратитесь к организатору.</p>
				<a href="/">Вернуться на сайт</a>
			</div>
		</section>
	{:else if state !== 'connected'}
		<section class="prejoin">
			<section class="intro">
				<div class="eyebrow">Онлайн-встреча</div>
				<h1>Подготовка к встрече</h1>
				<p>Устройтесь поудобнее. Проверьте камеру и микрофон перед встречей.</p>
				<div class="notice"><ShieldCheck size={20}/><div><strong>Вход по приглашению</strong><span>Перед входом проверьте, как вас видно и слышно.</span></div></div>
			</section>
			<section class="panel">
				<div class="video">
					<video bind:this={localVideo} autoplay muted playsinline class:hidden={!cameraEnabled || !localStream}></video>
					{#if !cameraEnabled || !localStream}<div class="placeholder"><div class="avatar"><Video size={31}/></div>{loading ? 'Подключаем камеру…' : cameraEnabled ? 'Предпросмотр камеры' : 'Камера выключена'}</div>{/if}
					<div class="userlabel">Вы</div>
					<div class="video-buttons">
						<button onclick={toggleMic} class:off={!micEnabled} title={micEnabled ? 'Выключить микрофон' : 'Включить микрофон'} aria-label={micEnabled ? 'Выключить микрофон' : 'Включить микрофон'} aria-pressed={micEnabled}>{#if micEnabled}<Mic size={21}/>{:else}<MicOff size={21}/>{/if}</button>
						<button onclick={toggleCamera} class:off={!cameraEnabled} title={cameraEnabled ? 'Выключить камеру' : 'Включить камеру'} aria-label={cameraEnabled ? 'Выключить камеру' : 'Включить камеру'} aria-pressed={cameraEnabled}>{#if cameraEnabled}<Camera size={21}/>{:else}<CameraOff size={21}/>{/if}</button>

						<button onclick={() => void preview()} title="Обновить устройства" aria-label="Обновить устройства"><RefreshCw size={20}/></button>
						<button type="button" onclick={toggleDeviceSettings} aria-expanded={devicesOpen} title="Выбор устройств" aria-label="Выбор устройств"><Settings2 size={20}/></button>
					</div>
				</div>
				{#if devicesOpen}{@render deviceSettings()}{/if}
				<div class="fields">
					<div class="invitation-label"><ShieldCheck size={18}/><span>{inviteCode || inviteToken ? 'Доступ по ссылке на комнату' : 'Требуется ссылка-приглашение'}</span></div>
					<div class="invitation-info"><span>Комната</span><strong>{room || 'Не указана'}</strong></div>
					<label for="meet-name">Ваше имя перед входом</label><input id="meet-name" type="text" bind:value={name} placeholder="Введите имя" autocomplete="nickname" maxlength="60" required />
					<fieldset class="blur-prejoin" disabled={blurBusy || !cameraEnabled}>
						<legend><Sparkles size={15}/> Размытие фона {#if blurBusy}<span>— загружаем модель…</span>{/if}</legend>
						<div class="blur-choices">
							{#each BLUR_OPTIONS as choice (choice.mode)}
								<button type="button"
									class:selected={blurMode === choice.mode}
									aria-pressed={blurMode === choice.mode}
									onclick={() => chooseBlurMode(choice.mode)}>
									<span>{choice.label}</span>
								</button>
							{/each}
						</div>
					</fieldset>
					{#if !inviteCode && !inviteToken}<p class="invite-warning">Запросите личную ссылку у организатора встречи. Вход только по приглашению.</p>{/if}
					<button class="primary" onclick={join} disabled={(!inviteCode && !inviteToken) || !name.trim() || !room.trim() || state === 'connecting'}>{state === 'connecting' ? 'Подключаемся…' : 'Присоединиться ко встрече'}<ArrowRight size={19}/></button>
					<p class="hint">Без регистрации и установки приложений</p>
				</div>
			</section>
		</section>
	{:else}
		<section class="call">
			<div class="call-top"><div><strong>Встреча</strong><span>{room}</span></div><div class="call-meta">
					{#if isModerator}
						<span class="role-indicator moderator" title="Права ведущего подтверждены сервером Galene"><ShieldCheck size={15}/>Ведущий</span>
						<button type="button" class="room-lock-button" class:locked={roomLocked}
							disabled={roomLockPending}
							onclick={toggleRoomLock}
							title={roomLocked ? 'Открыть комнату для новых участников' : 'Закрыть комнату для новых участников'}
								aria-label={roomLocked ? 'Разблокировать комнату' : 'Заблокировать комнату'}
								aria-pressed={roomLocked}>
							{#if roomLocked}<Lock size={15}/>Закрыта{:else}<LockOpen size={15}/>Открыта{/if}
						</button>
					{:else if roomLocked}
						<span class="room-locked-label" title="Ведущий ограничил новые подключения"><Lock size={15}/>Вход закрыт</span>
					{/if}
					<button type="button" class="members-trigger" onclick={() => { membersOpen = !membersOpen; if (membersOpen) chatOpen = false; }} aria-label="Список участников" aria-expanded={membersOpen}><Users size={17}/>{userCount}{#if handQueue.length}<Hand size={15}/>{/if}</button> <button onclick={copyLink} title="Скопировать свою ссылку" aria-label="Скопировать ссылку">{#if copied}<Check size={17}/>{:else}<Copy size={17}/>{/if}</button></div></div>
			<div class="call-main">
				<div class="tiles">
					<div class="tile" style:order={tileOrder('__self__')}><video use:streamAction={displayStream || localStream} autoplay muted playsinline class="self-video" class:dim={!cameraEnabled}></video>{#if myHandRaised}<div class="hand-indicator"><Hand size={16}/> Рука поднята</div>{/if}<div class="tile-label">Вы {#if isModerator} · Ведущий{/if} {#if !micEnabled}<MicOff size={14}/>{/if}</div></div>
					{#each participants as peer (peer.id)}
						<div class="tile" style:order={tileOrder(peer.source, peer.label)}>
							<video use:streamAction={peer.stream} use:sinkAction={selectedSpeakerId} autoplay playsinline></video>
							{#if remoteUsers.some(user => user.id === peer.source && user.raised)}<div class="hand-indicator"><Hand size={16}/> Рука поднята</div>{/if}
							{#if !peer.stream || peer.mediaStatus === 'failed' || peer.mediaStatus === 'disconnected'}
								<div class="peer-loading">
									{peer.mediaStatus === 'failed' ? 'Не удалось получить видео. Проверьте соединение.' : peer.mediaStatus === 'disconnected' ? 'Видеосвязь прервана. Пробуем восстановить…' : 'Подключаем видео…'}
								</div>
							{/if}
							<div class="tile-label">{peer.name}{peer.label === 'screenshare' ? ' · Экран' : ''}</div>
						</div>
					{/each}
					{#each orderedRemoteUsers.filter(user => !participants.some(peer => peer.source === user.id)) as user (user.id)}
						<div class="empty-tile" style:order={tileOrder(user.id)}>{#if user.raised}<Hand size={30}/>{:else}<Users size={36}/>{/if}<strong>{user.name}</strong><p>{user.raised ? 'Поднял руку' : 'Участник подключился, ожидаем его видео'}</p></div>
					{/each}
					{#if participants.length === 0 && remoteUsers.length === 0}<div class="empty-tile"><Users size={36}/><strong>Ожидаем собеседника</strong><p>Другой участник войдет по общей ссылке на комнату</p></div>{/if}
				</div>
				{#if membersOpen}
					<aside class="chat members-panel">
						<div class="chat-heading">Участники ({userCount}) <button onclick={() => membersOpen = false} aria-label="Закрыть список"><X size={19}/></button></div>
						<div class="members-list">
							<div class="member-row" style:order={tileOrder('__self__')}>
								<span>Вы {#if myHandRaised}<Hand size={17} aria-label="Рука поднята"/>{/if}</span>{#if isModerator}<small>Ведущий</small>{/if}
							</div>
							{#each orderedRemoteUsers as user (user.id)}
								<div class="member-row" style:order={tileOrder(user.id)}>
									<span>{user.name} {#if user.raised}<Hand size={17} aria-label="Рука поднята"/>{/if}</span>
									{#if isModerator}
										<div class="member-tools">
											<button type="button" class="mute-action" onclick={() => muteUser(user.id, user.name)} title="Выключить микрофон участника" aria-label={'Выключить микрофон у ' + user.name}><MicOff size={16}/></button>
											<button type="button" class="kick-action" onclick={() => kickUser(user.id, user.name)} title="Исключить участника" aria-label={'Исключить ' + user.name}><UserX size={16}/></button>
										</div>
									{/if}
								</div>
							{/each}
						</div>
					</aside>
				{:else if chatOpen}
					<aside class="chat">
						<div class="chat-heading">Сообщения
							<div class="chat-heading-actions">
								{#if isModerator && messages.length}<button title="Очистить весь чат" aria-label="Очистить весь чат" onclick={() => clearChat()}><Trash2 size={17}/></button>{/if}
								<button onclick={() => chatOpen = false} aria-label="Закрыть чат"><X size={19}/></button>
							</div>
						</div>
						<div class="chat-messages">
							{#each messages as message (message.id)}
								<div class="message">
									<div class="message-head"><strong>{message.self ? 'Вы' : message.name}</strong>
										{#if isModerator && message.source && message.id}
											<button class="delete-message" type="button" title="Удалить сообщение у всех" aria-label={'Удалить сообщение от ' + message.name} onclick={() => clearChat(message)}><Trash2 size={14}/></button>
										{/if}
									</div>
									<p>{message.text}</p>
								</div>
							{/each}
						</div>
						<form onsubmit={(e) => { e.preventDefault(); sendChat(); }}><input bind:value={chatText} placeholder="Написать сообщение" aria-label="Сообщение"/><button type="submit" aria-label="Отправить сообщение"><Send size={19}/></button></form>
					</aside>
				{/if}
			</div>
			<div class="toolbar">
				<button onclick={toggleDeviceSettings} aria-expanded={devicesOpen} type="button" title="Выбор устройств" aria-label="Выбор устройств"><Settings2 size={22}/></button>
				{#if devicesOpen}{@render deviceSettings()}{/if}
				<button onclick={toggleMic} class:off={!micEnabled} title="Микрофон" aria-label={micEnabled ? 'Выключить микрофон' : 'Включить микрофон'} aria-pressed={micEnabled}>{#if micEnabled}<Mic size={22}/>{:else}<MicOff size={22}/>{/if}</button>
				<button onclick={toggleCamera} class:off={!cameraEnabled} title="Камера" aria-label={cameraEnabled ? 'Выключить камеру' : 'Включить камеру'} aria-pressed={cameraEnabled}>{#if cameraEnabled}<Camera size={22}/>{:else}<CameraOff size={22}/>{/if}</button>
				<button onclick={shareScreen} class:active={!!screenStream} disabled={!canPresent} title="Показать экран" aria-label="Показать экран" aria-pressed={!!screenStream}><MonitorUp size={22}/></button>
				<button type="button" onclick={toggleHand} class:active={myHandRaised} disabled={handPending} aria-pressed={myHandRaised} title={myHandRaised ? 'Опустить руку' : 'Поднять руку'} aria-label={myHandRaised ? 'Опустить руку' : 'Поднять руку'}><Hand size={22}/></button>
				<div class="blur-toolbar">
					<button type="button" class:active={blurMode !== 'off'} disabled={!cameraEnabled}
						onclick={() => blurMenuOpen = !blurMenuOpen}
						aria-label="Настройки размытия фона"
						aria-expanded={blurMenuOpen}
						title="Размытие фона">
						<Sparkles size={22}/>
					</button>
					{#if blurMenuOpen}
						<div class="blur-popover" role="group" aria-label="Выбор размытия">
							<strong>Размытие фона</strong>
							{#each BLUR_OPTIONS as choice (choice.mode)}
								<button type="button"
									class:selected={blurMode === choice.mode}
									aria-pressed={blurMode === choice.mode}
									disabled={blurBusy}
									onclick={() => chooseBlurMode(choice.mode)}>
									<span>{choice.label}</span>
								</button>
							{/each}
							{#if blurBusy}<p>Применяем эффект…</p>{/if}
						</div>
					{/if}
				</div>
				<button onclick={() => { chatOpen = !chatOpen; if (chatOpen) membersOpen = false; }} class:active={chatOpen} title="Чат" aria-label="Чат" aria-expanded={chatOpen}><MessageCircle size={22}/></button>
				<button class="hangup" onclick={leave} title="Завершить звонок" aria-label="Завершить звонок"><PhoneOff size={23}/></button>
			</div>
		</section>
	{/if}
	{#if error}<div class="error" role="alert"><AlertCircle size={18}/>{error}<button onclick={() => error = ''} aria-label="Закрыть сообщение"><X size={16}/></button></div>{/if}
	<footer class="footer"><span>© Андрей Калмыков</span><span>Онлайн-встречи</span></footer>
</div>

<style>
	
	.meet {
		/* Use the active site theme; video is the only intentionally dark surface. */
		--meet-page: var(--card);
		--meet-surface: var(--popover);
		--meet-border: var(--border);
		--meet-selected: color-mix(in oklch, var(--primary) 23%, var(--meet-surface));
		--meet-accent-text: var(--foreground);
		--meet-video: oklch(0.23 0.008 81);
		--meet-video-control: oklch(0.39 0.01 81);
		--meet-video-text: oklch(0.95 0.005 81);
		--meet-video-overlay: oklch(0.16 0.005 81 / 85%);
		--meet-danger-text: oklch(0.40 0.14 27);
		--meet-danger-bg: color-mix(in oklch, var(--destructive) 9%, var(--meet-surface));
		--meet-danger-border: color-mix(in oklch, var(--destructive) 35%, var(--meet-border));
		min-height: 100svh;
		background: var(--meet-page);
		color: var(--foreground);
		font-family: var(--font-aeonik), system-ui, sans-serif;
		display: flex;
		flex-direction: column;
		font-size: 15px;
		line-height: 1.5;
	}
	.header{height:86px;padding:0 clamp(20px,5vw,85px);display:flex;align-items:center;justify-content:space-between}
		.brand{color:inherit;text-decoration:none;display:flex;flex-direction:column;justify-content:center;min-height:44px;line-height:1.15}.brand-name{font-family:var(--font-caveat),system-ui,sans-serif;font-size:28px;font-weight:700;color:var(--navy)}.brand small{font-size:11px;letter-spacing:.14em;color:var(--muted-foreground);margin-top:3px}.private{display:flex;align-items:center;gap:8px;color:var(--muted-foreground);font-size:14px}
	.prejoin{flex:1;max-width:1200px;width:calc(100% - 48px);margin:auto;display:grid;grid-template-columns:1fr 1.02fr;align-items:center;gap:clamp(32px,5vw,80px);padding:32px 0 64px}
	.eyebrow{font-size:15px;color:var(--muted-foreground);font-weight:500;margin-bottom:12px}
	.intro h1{font-size:clamp(2rem,4vw,3rem);font-weight:600;line-height:1.2;letter-spacing:-.02em;margin:0 0 16px}.intro>p{font-size:clamp(1.125rem,1.5vw,1.375rem);line-height:1.75;max-width:420px;color:var(--muted-foreground)}.notice{border-top:1px solid var(--meet-border);margin-top:32px;padding-top:24px;display:flex;gap:13px;color:var(--muted-foreground)}.notice strong{color:var(--foreground);display:block;font-size:13px}.notice span{color:var(--muted-foreground);display:block;font-size:12px;margin-top:6px;line-height:1.5}
	.panel{position:relative;background:var(--meet-surface);border:1px solid var(--meet-border);border-radius:16px;padding:16px 16px 24px;width:100%;max-width:580px}
	.video{height:auto;aspect-ratio:1.42;background:var(--meet-video);border-radius:10px;overflow:hidden;position:relative}
	.video video,.tile video{width:100%;height:100%;object-fit:cover}.video>video,.tile video.self-video{transform:scaleX(-1)}.hidden{visibility:hidden}.placeholder{position:absolute;inset:0;color:var(--meet-video-text);display:flex;align-items:center;justify-content:center;flex-direction:column;gap:16px;font-size:13px}.avatar{background:var(--meet-video-control);border-radius:10px;width:77px;height:77px;display:grid;place-items:center}.userlabel,.tile-label{position:absolute;bottom:18px;left:19px;background:var(--meet-video-overlay);color:var(--meet-video-text);border-radius:8px;padding:8px 12px;font-size:12px;display:flex;gap:9px;align-items:center}
	.video-buttons{position:absolute;bottom:15px;right:17px;display:flex;gap:9px}.video-buttons button,.toolbar button{border:0;color:var(--meet-video-text);background:var(--meet-video-control);display:grid;place-items:center;cursor:pointer;width:44px;height:44px;border-radius:10px}.video-buttons button.off,.toolbar button.off{background:var(--destructive)}.video-buttons button.active{background:var(--meet-selected);color:var(--foreground)}.video-buttons button:hover,.toolbar button:hover{filter:none;background:var(--meet-video-control)}
	.fields{padding:21px 23px 0}.fields label{display:block;font-size:12px;font-weight:600;margin:11px 0 7px}.fields input,.chat input{width:100%;box-sizing:border-box;padding:12px 14px;border:1px solid var(--meet-border);border-radius:9px;background:var(--meet-surface);font:inherit;font-size:16px;color:var(--foreground);outline:none}.fields input:focus,.chat input:focus{border-color:var(--primary);}
	.invitation-label{display:flex;align-items:center;gap:10px;margin:5px 0 17px;color:var(--foreground);font-size:13px;font-weight:650}
	.invitation-info{display:flex;justify-content:space-between;gap:12px;align-items:center;border-top:1px solid var(--meet-border);padding:13px 1px;font-size:13px}.invitation-info span{color:var(--muted-foreground)}.invitation-info strong{color:var(--foreground);font-weight:650;overflow-wrap:anywhere;text-align:right}.invite-warning{font-size:12px;line-height:1.6;color:var(--meet-danger-text);margin:14px 0}
	.blur-prejoin{margin:18px 0 4px;border:0;padding:0;min-width:0}.blur-prejoin legend{display:flex;gap:7px;align-items:center;font-size:12px;font-weight:650;color:var(--foreground);padding:0 0 9px}.blur-prejoin legend span{color:var(--muted-foreground);font-weight:400}
	.blur-choices{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:6px}.blur-choices button{background:var(--muted);border:1px solid var(--meet-border);border-radius:8px;min-height:52px;padding:8px 5px;display:flex;flex-direction:column;gap:4px;align-items:center;justify-content:center;color:var(--foreground);cursor:pointer}.blur-choices button span{font-size:12px}.blur-choices button.selected{background:var(--meet-selected);border-color:var(--primary);color:var(--foreground)}.blur-choices button:disabled{opacity:.55;cursor:not-allowed}
	.blur-toolbar{position:relative;display:flex;align-items:center}.blur-popover{position:absolute;z-index:15;bottom:64px;left:50%;transform:translateX(-50%);width:205px;border-radius:13px;border:1px solid var(--meet-border);background:var(--meet-surface);box-shadow:0 8px 30px rgb(0 0 0 / 6%);padding:11px;display:flex;flex-direction:column;gap:4px;color:var(--foreground)}.blur-popover>strong{padding:5px 7px 8px;font-size:12px}.toolbar .blur-popover button{width:100%;height:auto;min-height:44px;border-radius:7px;background:var(--meet-surface);color:var(--foreground);padding:8px 9px;display:flex;flex-direction:row;align-items:center;justify-content:space-between;gap:8px;text-align:left;font-size:12px}.toolbar .blur-popover button.selected{background:var(--meet-selected);color:var(--foreground)}.blur-popover p{margin:4px;font-size:11px;color:var(--muted-foreground)}
	.primary{margin-top:17px;width:100%;border:0;border-radius:10px;min-height:49px;display:flex;align-items:center;justify-content:center;gap:12px;background:var(--primary);color:var(--foreground);font:inherit;font-size:14px;font-weight:650;cursor:pointer}.primary:disabled{opacity:.5;cursor:not-allowed}.hint{text-align:center;color:var(--muted-foreground);font-size:14px;margin:12px 0 0}
	.call{flex:1;min-height:0;display:flex;flex-direction:column;padding:0 clamp(12px,3vw,50px) 18px;gap:17px}.call-top{display:flex;justify-content:space-between;align-items:center;padding:5px 10px}.call-top strong{font-size:16px;display:block}.call-top span{color:var(--muted-foreground);font-size:12px}.call-meta{display:flex;align-items:center;gap:9px;color:var(--muted-foreground)}.call-meta button,.chat button{border:0;background:transparent;color:inherit;cursor:pointer}.role-indicator{display:inline-flex;align-items:center;gap:5px;border:1px solid var(--meet-border);border-radius:8px;color:var(--muted-foreground);background:var(--muted);padding:6px 9px;font-size:11px}.role-indicator.moderator{border-color:var(--primary);background:var(--meet-selected);color:var(--foreground);font-weight:650}
	.call-main{display:flex;gap:16px;flex:1;min-height:350px}.tiles{flex:1;display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,320px),1fr));gap:14px;align-content:center}.tile{position:relative;min-height:240px;aspect-ratio:16/10;background:var(--meet-video);overflow:hidden;border-radius:16px}.tile video.dim{visibility:hidden}.empty-tile{border:1px dashed var(--meet-border);border-radius:16px;min-height:240px;display:flex;align-items:center;justify-content:center;flex-direction:column;color:var(--muted-foreground);gap:12px}.empty-tile strong{color:var(--foreground)}.empty-tile p{font-size:13px;margin:0}.empty-tile button{background:var(--meet-surface);border:1px solid var(--meet-border);border-radius:9px;padding:10px 15px;display:flex;gap:8px;cursor:pointer;color:var(--foreground)}
	.peer-loading{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;padding:24px;text-align:center;color:var(--meet-video-text);font-size:13px;pointer-events:none}
	.toolbar{display:flex;align-items:center;justify-content:center;gap:12px;padding:12px}.toolbar button{width:52px;height:52px;background:var(--muted);color:var(--foreground)}.toolbar button.active{background:var(--meet-selected)}.toolbar button.hangup{background:var(--destructive);color:var(--meet-video-text);border-radius:10px;width:73px}.toolbar button:disabled{opacity:.4;cursor:not-allowed}
	.hand-indicator{position:absolute;top:14px;left:14px;display:flex;gap:7px;align-items:center;padding:7px 11px;background:var(--meet-selected);color:var(--meet-accent-text);border-radius:9px;font-weight:700;font-size:12px}
	.member-row[style*="order"]{transition:background .16s}
	.kicked-view{flex:1;display:grid;place-items:center;padding:48px 18px}.kicked-panel{width:min(100%,500px);text-align:center;background:var(--meet-surface);border:1px solid var(--meet-border);border-radius:16px;padding:48px 30px;}.kicked-panel>svg{color:var(--destructive)}.kicked-panel h1{font-size:clamp(1.5rem,3vw,2.25rem);font-weight:600;line-height:1.3;color:var(--foreground);margin:20px 0}.kicked-panel p{color:var(--muted-foreground);font-size:14px;line-height:1.65}.kicked-panel a{display:inline-flex;margin-top:18px;background:var(--primary);color:var(--foreground);text-decoration:none;border-radius:10px;padding:12px 18px;font-size:14px}
	.call-meta .members-trigger{display:inline-flex;gap:6px;align-items:center;font-size:12px;padding:6px;border-radius:8px}.call-meta .members-trigger:hover{background:var(--muted)}
	.members-list{display:flex;flex-direction:column;padding:8px 14px;gap:2px;overflow-y:auto}.member-row{display:flex;align-items:center;justify-content:space-between;padding:11px 7px;border-bottom:1px solid var(--meet-border);gap:8px;min-width:0}.member-row>span{display:flex;align-items:center;gap:7px;font-size:13px;overflow-wrap:anywhere}.member-row>span svg{color:var(--primary);flex-shrink:0}.member-row small{font-size:11px;color:var(--foreground)}.member-tools{display:flex;align-items:center;gap:5px;flex-shrink:0}.mute-action{background:none;border:0;color:var(--muted-foreground);cursor:pointer;padding:4px}.mute-action:hover{color:var(--muted-foreground)}.room-lock-button,.room-locked-label{display:inline-flex;align-items:center;gap:5px;padding:7px 9px;border:1px solid var(--meet-border);border-radius:9px;background:var(--muted);color:var(--foreground);font-size:12px}.room-lock-button{cursor:pointer}.room-lock-button.locked,.room-locked-label{background:var(--meet-danger-bg);color:var(--meet-danger-text);border-color:var(--meet-danger-border)}.room-lock-button:disabled{opacity:.6;cursor:wait}.kick-action,.delete-message{background:none;border:0;color:var(--meet-danger-text);cursor:pointer;padding:4px}.kick-action:hover,.delete-message:hover{color:var(--destructive)}.message-head{display:flex;align-items:center;justify-content:space-between;gap:10px}.chat-heading-actions{display:flex;gap:8px;align-items:center}
	.chat{width:300px;background:var(--meet-surface);border:1px solid var(--meet-border);border-radius:16px;display:flex;flex-direction:column;overflow:hidden}.chat-heading{padding:20px;font-weight:700;display:flex;justify-content:space-between}.chat-messages{flex:1;overflow:auto;padding:12px 20px}.message{padding:8px 0}.message strong{font-size:12px;color:var(--foreground)}.message p{font-size:13px;margin:5px 0;overflow-wrap:anywhere}.chat form{border-top:1px solid var(--meet-border);padding:10px;display:flex;align-items:center;gap:5px}.chat input{border:0}

	.device-popover{position:fixed;left:50%;top:50%;transform:translate(-50%,-50%);width:min(360px,calc(100vw - 28px));max-height:85dvh;overflow:auto;z-index:60;background:var(--meet-surface);border:1px solid var(--meet-border);box-shadow:0 8px 30px rgb(0 0 0 / 6%);border-radius:16px;box-sizing:border-box;padding:18px;color:var(--foreground);font-size:13px;text-align:left}
	.device-heading{display:flex;justify-content:space-between;align-items:center;margin-bottom:14px}.device-heading strong{font-size:15px}.device-heading button{display:grid;place-items:center;width:44px;height:44px;border:0;border-radius:8px;background:var(--muted);color:var(--foreground);cursor:pointer}
	.device-popover label{display:block;margin:11px 0 5px;font-size:12px;font-weight:650;color:var(--foreground)}.device-popover select{display:block;box-sizing:border-box;width:100%;padding:9px 10px;font:inherit;border:1px solid var(--meet-border);border-radius:8px;background:var(--meet-surface);color:var(--foreground);min-width:0}.device-popover select:disabled{opacity:.55}.device-popover .device-help{display:block;font-size:11px;color:var(--muted-foreground);margin-top:6px;line-height:1.5}
	.device-popover .device-request,.device-popover .device-refresh{width:100%;margin-top:11px;padding:9px;border-radius:8px;background:var(--muted);border:1px solid var(--meet-border);color:var(--foreground);font:inherit;font-size:12px;cursor:pointer}
	.error{position:fixed;z-index:20;bottom:85px;left:50%;transform:translateX(-50%);max-width:min(600px,90vw);background:var(--meet-danger-bg);color:var(--meet-danger-text);display:flex;align-items:center;gap:12px;padding:13px 17px;border:1px solid var(--meet-danger-border);border-radius:10px;box-shadow:0 8px 30px rgb(0 0 0 / 6%);font-size:13px}.error button{background:none;border:0;color:inherit;cursor:pointer}
	.footer{display:flex;justify-content:space-between;gap:15px;padding:21px clamp(20px,5vw,85px);border-top:1px solid var(--meet-border);color:var(--muted-foreground);font-size:11px}
	@media(max-width:850px){.header{height:74px}.prejoin{max-width:550px;grid-template-columns:1fr;padding:30px 0 60px;gap:32px}.intro h1{font-size:clamp(1.875rem,5vw,2.5rem)}.notice{margin-top:16px;padding-top:16px}.call-main{flex-direction:column}.chat{width:100%;height:250px}.tiles{grid-template-columns:1fr 1fr}.tile{min-height:170px}}
	@media(max-width:520px){.private{font-size:12px}.prejoin{width:calc(100% - 28px);padding:12px 0 35px}.intro h1{font-size:1.875rem}.video{aspect-ratio:1.28}.panel{box-sizing:border-box;padding:8px 8px 18px}.fields{padding:16px 13px 0}.tiles{grid-template-columns:1fr}.tile{aspect-ratio:16/10}.call{padding:0 8px}.toolbar{gap:8px}.toolbar button{width:45px;height:45px}.footer{flex-direction:column;gap:5px}}

	/* Shared visual rhythm, legible controls, and clear interactive states. */
	.meet button, .meet input, .meet select { font-family: inherit; }
	.meet button, .meet a, .meet input, .meet select { transition: background-color 200ms var(--ease-out-quart), border-color 200ms var(--ease-out-quart), color 200ms var(--ease-out-quart); }
	.meet button:focus-visible, .meet a:focus-visible, .meet input:focus-visible, .meet select:focus-visible { outline: 2px solid var(--foreground); outline-offset: 3px; }
	.meet button:disabled { opacity: .5; cursor: not-allowed; }
	.meet button :global(svg), .notice :global(svg), .private :global(svg) { flex-shrink: 0; }
	.header { min-height: 74px; height: auto; padding-block: 16px; gap: 16px; }
	.panel { box-sizing: border-box; }
	.fields { padding: 24px 8px 0; }
	.fields label, .blur-prejoin legend, .device-popover label { font-size: 15px; font-weight: 500; }
	.invitation-label, .invitation-info, .notice strong, .notice span, .invite-warning, .blur-choices button span { font-size: 14px; }
	.invitation-label { font-weight: 500; }
	.invitation-info strong { min-width: 0; }
	.blur-choices button { min-height: 44px; padding: 8px; }
	.blur-choices button:not(:disabled):hover, .toolbar .blur-popover button:not(:disabled):hover { background: var(--muted); }
	.blur-choices button.selected:not(:disabled):hover, .toolbar .blur-popover button.selected:not(:disabled):hover { background: var(--meet-selected); }
	.primary { background: var(--primary); color: var(--foreground); font-size: 15px; font-weight: 600; padding: 12px 24px; }
	.primary:not(:disabled):hover, .kicked-panel a:hover { background: var(--primary-light); }
	.kicked-panel a { background: var(--primary); color: var(--foreground); min-height: 44px; align-items: center; }
	.kicked-panel p { font-size: 16px; }
	.video-buttons button:not(.off):hover { background: oklch(0.47 0.01 81); }
	.video-buttons button:focus-visible { outline-color: var(--meet-video-text); }
	.toolbar { flex-wrap: wrap; }
	.toolbar button:not(.off):not(.hangup):not(:disabled):hover { background: var(--meet-selected); }
	.video-buttons button.off, .toolbar button.off, .toolbar button.hangup { background: var(--destructive); color: white; }
	.toolbar button.off:not(:disabled):hover, .toolbar button.hangup:hover, .video-buttons button.off:hover { background: color-mix(in oklch, var(--destructive) 85%, var(--foreground)); }
	.call-top { flex-wrap: wrap; gap: 8px; }
	.call-top > div:first-child { min-width: 0; overflow-wrap: anywhere; }
	.call-meta { flex-wrap: wrap; }
	.call-meta button, .chat button, .error button { min-width: 44px; min-height: 44px; display: inline-flex; align-items: center; justify-content: center; }
	.call-meta button:hover, .chat button:hover { background: var(--muted); border-radius: 10px; }
	.call-meta .room-lock-button { border: 1px solid var(--meet-border); background: var(--muted); }
	.call-meta .room-lock-button.locked { background: var(--meet-danger-bg); border-color: var(--meet-danger-border); color: var(--meet-danger-text); }
	.chat .kick-action, .chat .delete-message { color: var(--meet-danger-text); }
	.chat input { border: 1px solid var(--meet-border); min-width: 0; }
	.chat { min-width: 0; }
	.empty-tile { text-align: center; padding: 16px; overflow-wrap: anywhere; }
	.device-popover { padding: 24px; }
	.device-popover select { min-height: 44px; font-size: 16px; }
	.device-popover .device-request, .device-popover .device-refresh { min-height: 44px; font-size: 14px; display: flex; align-items: center; justify-content: center; gap: 8px; }
	.device-popover .device-help { font-size: 14px; }
	.error { width: max-content; overflow-wrap: anywhere; }
	.footer { font-size: 13px; }
	@media(max-width:520px) {
		.header { padding-inline: 14px; gap: 8px; }
		.brand-name { font-size: 24px; }
		.brand small { letter-spacing: .06em; }
		.private { gap: 4px; }
		.panel { padding: 12px 12px 20px; }
		.fields { padding: 16px 4px 0; }
		.video-buttons { right: 8px; bottom: 8px; gap: 5px; }
		.userlabel { left: 8px; bottom: 60px; }
		.toolbar { gap: 8px; padding: 8px 0; }
		.blur-popover { left: auto; right: 0; transform: none; max-width: calc(100vw - 32px); }
		.device-popover { padding: 16px; }
		.member-row { flex-wrap: wrap; }
	}
	@media(prefers-reduced-motion: reduce) {
		.meet button, .meet a, .meet input, .meet select, .member-row[style*="order"] { transition: none; }
	}
</style>