<script lang="ts">
	import { practiceJsonLd, practicePages, type PracticePage } from '#lib/data/practiceSeo.js';
	import { consultations } from '#lib/data/consultations.js';
	import { sessionFaqJsonLd } from '#lib/data/sessionFaq.js';
	import type { ServicePrices } from '#lib/pricing.js';

	type Props = { kind: PracticePage; url: string; prices: ServicePrices };
	let { kind, url, prices }: Props = $props();
	const meta = $derived(practicePages[kind]);
	const image = $derived(new URL('/header.webp', url).href);
</script>

<svelte:head>
	<title>{meta.title}</title>
	<meta name="description" content={meta.description} />
	<meta name="robots" content="index, follow, max-image-preview:large" />
	<meta property="og:title" content={meta.title} />
	<meta property="og:description" content={meta.description} />
	<meta property="og:type" content="website" />
	<meta property="og:locale" content="ru_RU" />
	<meta property="og:url" content={url} />
	<meta property="og:site_name" content="Андрей Калмыков — Психолог" />
	<meta property="og:image" content={image} />
	<meta name="twitter:card" content="summary_large_image" />
	<meta name="twitter:title" content={meta.title} />
	<meta name="twitter:description" content={meta.description} />
	<meta name="twitter:image" content={image} />
	{@html `<script type="application/ld+json">${practiceJsonLd(kind, url, prices)}</script>`}
	{@html `<script type="application/ld+json">${sessionFaqJsonLd(kind === 'it' || kind === 'procrastination' ? consultations[kind].faq : undefined)}</script>`}
</svelte:head>
