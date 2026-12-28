<script lang="ts">
	import '../app.css';
	import { recordEntry } from '#lib/aiTraffic.js';
	import { reachGoal } from '#lib/metrika.js';
	import Header from '#lib/components/layout/Header.svelte';
	import Affix from '#lib/components/ui/Affix.svelte';
	import Footer from '#lib/components/layout/Footer.svelte';
	import FooterMini from '#lib/components/layout/FooterMini.svelte';
	import { onNavigate, afterNavigate } from '$app/navigation';
	import { createProgress } from '#lib/hooks/useProgress.js';
	import ProgressBar from '#lib/components/ui/ProgressBar.svelte';
	import { Toaster } from '#lib/components/ui/sonner/index.js';
	import TelegramBanner from '#lib/components/TelegramBanner.svelte';
	import { telegramChannel } from '#lib/data/navigation.js';
	import CookieBanner from '#lib/components/CookieBanner.svelte';
	import { page } from '$app/state';
	let { children, data } = $props();
	let { progress, action } = createProgress();

	let isAdminRoute = $derived(data.pathname?.startsWith('/admin'));
	let isquestionnaires = $derived(data.pathname == '/questionnaires');
	let isArticles = $derived(data.pathname == '/articles');
	let isLoginRoute = $derived(data.pathname === '/login');
	let isUsefulRoute = $derived(data.pathname?.startsWith('/useful'));
	let isPlayRoute = $derived(data.pathname?.startsWith('/play'));
	// Закрытая страница перевода опросника: без шапки, подвала, баннеров и Метрики
	let isTranslateRoute = $derived(data.pathname?.startsWith('/translate/'));
	let isInterviewRoute = $derived(
		/^\/(admin\/translations\/interviews|translate\/interview)(\/|$)/.test(data.pathname ?? '')
	);
	let isMeetRoute = $derived(data.pathname?.startsWith('/meet'));
	let isWebinarRoute = $derived(data.pathname?.startsWith('/webinar/'));
	let isAdRoute = $derived(data.pathname?.startsWith('/ads') || data.pathname?.startsWith('/play'));
	let isLegalRoute = $derived(data.pathname === '/oferta' || data.pathname === '/privacy');
	let burnoutQuestionnaireRoute = $derived(data.pathname === '/useful/burnout-questionnaire');

	let isPaymentResult = $derived(
		data.pathname?.startsWith('/payment/success') ||
			data.pathname?.startsWith('/payment/fail') ||
			data.pathname?.startsWith('/booking/success') ||
			data.pathname?.startsWith('/booking/fail')
	);
	// Only hide header/footer for special code pages (like /ABC123), not regular pages
	let isCodeRoute = $derived(
		data.pathname &&
			/^\/[a-zA-Z0-9]+$/.test(data.pathname) &&
			!data.pathname.match(
				/^\/(articles|questionnaires|online-therapy|sos|boom|login|logout|lma|burnout|procrastination)$/
			)
	);

	// Управление overflow для body на странице login
	$effect(() => {
		if (isLoginRoute) {
			document.body.classList.add('overflow-hidden');
		} else {
			document.body.classList.remove('overflow-hidden');
		}

		return () => {
			document.body.classList.remove('overflow-hidden');
		};
	});

	afterNavigate(({ shallow, type, from, to }) => {
		if (to && !shallow) {
			recordEntry(to.url, from ? '' : document.referrer);
			if (to.url.pathname === '/booking') reachGoal('booking_page_open');
		}
		// Первый просмотр уже отправлен при init счётчика.
		if (type === 'enter' || shallow) return;

		if (
			!/^\/(meet|webinar|admin|play|translate)(\/|$)/.test(
				window.location.pathname
			) &&
			typeof window.ym === 'function'
		) {
			window.ym(105424317, 'hit', window.location.href);
		}
	});

	onNavigate((navigation) => {
		if (navigation.shallow && navigation.type === 'goto') return;
		if (!document.startViewTransition) return;
		if (navigation.to?.url.hash) return; // хэш-навигация — transition мешает scroll

		return new Promise((resolve) => {
			document.startViewTransition(async () => {
				resolve();
				await navigation.complete;
			});
		});
	});
</script>

<svelte:head>
	<meta charset="utf-8" />
	<meta name="viewport" content="width=device-width, initial-scale=1" />
	{#if !isInterviewRoute}<link rel="canonical" href={data.canonicalUrl} />{/if}
	<link rel="icon" href="/favicon.ico" sizes="any" type="image/svg+xml" />
	<link rel="mask-icon" href="/logo.svg" color="#B8A98A" />
	<meta name="theme-color" content="#f7f5f0" />

	<link rel="preload" href="/Caveat.woff2" as="font" type="font/woff2" crossorigin="anonymous" />

	<link rel="preload" href="/Aeonik.woff2" as="font" type="font/woff2" crossorigin="anonymous" />

	<script type="text/javascript">
		// Счётчик не грузим на локальных адресах (включая дев-сервер, открытый по IP
		// в локальной сети для проверки с телефона) и в админке: собственные сессии
		// разработки и работы с CRM попадали в ту же статистику, на которой учатся
		// стратегии Директа. То же для /play: игра с друзьями — не посетители сайта, а
		// вебвизор не должен записывать имена и ответы игроков.
		// Для /translate — тем более: вебвизор записывал бы набор перевода.
		// window.ym остаётся undefined — reachGoal тихо no-op.
		//
		// Проверка именно такая — «исключаем локальное», а не «разрешаем прод»:
		// при любой ошибке в условии счётчик продолжит работать. Обратная логика
		// однажды уже молча убила сбор данных на всём сайте.
		var mtHost = window.location.hostname;
		var mtIsLocal =
			mtHost === 'localhost' ||
			mtHost === '127.0.0.1' ||
			mtHost === '[::1]' ||
			mtHost.endsWith('.local') ||
			/^192\.168\./.test(mtHost) ||
			/^10\./.test(mtHost) ||
			/^172\.(1[6-9]|2\d|3[01])\./.test(mtHost);

		if (
			!mtIsLocal &&
			!/^\/(admin|play|translate|meet|webinar)(\/|$)/.test(window.location.pathname)
		) {
			(function (m, e, t, r, i, k, a) {
				m[i] =
					m[i] ||
					function () {
						(m[i].a = m[i].a || []).push(arguments);
					};
				m[i].l = 1 * new Date();
				for (var j = 0; j < document.scripts.length; j++) {
					if (document.scripts[j].src === r) {
						return;
					}
				}
				((k = e.createElement(t)),
					(a = e.getElementsByTagName(t)[0]),
					(k.async = 1),
					(k.src = r),
					a.parentNode.insertBefore(k, a));
			})(window, document, 'script', 'https://mc.yandex.ru/metrika/tag.js?id=105424317', 'ym');

			ym(105424317, 'init', {
				ssr: true,
				webvisor: true,
				clickmap: true,
				ecommerce: 'dataLayer',
				accurateTrackBounce: true,
				trackLinks: true
			});
		}
	</script>
</svelte:head>

{#if !isInterviewRoute}
	<noscript
		><div>
			<img
				src="https://mc.yandex.ru/watch/105424317"
				style="position:absolute; left:-9999px;"
				alt="Yandex.Metrika counter"
			/>
		</div></noscript
	>
{/if}

{#if isMeetRoute}
	<Header initialMenuColor="black" compactUntilXl />
{:else if !isAdminRoute && !isCodeRoute && !isLoginRoute && !burnoutQuestionnaireRoute && !isUsefulRoute && !isAdRoute && !isPaymentResult && !isTranslateRoute && !isWebinarRoute}
	{#if page.url.pathname !== '/test-landing'}
		<Header initialMenuColor="white" compactUntilXl />
	{/if}

	<Affix />
{/if}
{#if !isAdminRoute && !isCodeRoute && !isLoginRoute && !isquestionnaires && !isArticles && !burnoutQuestionnaireRoute && !isPaymentResult}
	<ProgressBar progress={$progress} />
{/if}
<Toaster position="top-right" />
{#if !isUsefulRoute && !isPlayRoute && !isTranslateRoute && !isMeetRoute && !isWebinarRoute}
	<CookieBanner inline={isInterviewRoute && isAdminRoute && data.pathname?.endsWith('/protocol')} />
{/if}

<main use:action class={isLoginRoute ? 'overflow-hidden' : ''}>
	{@render children()}
</main>

{#if !isAdminRoute && !isCodeRoute && !isLoginRoute && !burnoutQuestionnaireRoute && !isPaymentResult && !isUsefulRoute && !isAdRoute && !isTranslateRoute && !isMeetRoute && !isWebinarRoute}
	<TelegramBanner link={telegramChannel.link} text={telegramChannel.text} />
{/if}
{#if isMeetRoute || (!isAdminRoute && !isCodeRoute && !isLoginRoute && !isPaymentResult && !isAdRoute && !isLegalRoute && !isTranslateRoute && !isWebinarRoute)}
	<Footer />
{/if}
{#if isAdRoute || isLegalRoute}
	<FooterMini />
{/if}
