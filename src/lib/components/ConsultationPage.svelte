<script lang="ts">
	import { consultations } from '#lib/data/consultations.js';
	import { formatRubles, type ServicePrices } from '#lib/pricing.js';
	import { reachGoal } from '#lib/metrika.js';
	import PracticeHead from './PracticeHead.svelte';
	import ButtonSvg from './ui/ButtonSvg.svelte';

	type Props = { kind: keyof typeof consultations; url: string; prices: ServicePrices };
	let { kind, url, prices }: Props = $props();
	const copy = $derived(consultations[kind]);
</script>

<PracticeHead {kind} {url} {prices} />
<article class="text-[17px] leading-[1.75] text-foreground/85 md:text-lg">
	<header
		data-hero
		class="mx-auto grid max-w-6xl items-center gap-8 px-5 pt-28 pb-14 md:grid-cols-[1.65fr_1fr] lg:pt-36"
	>
		<div>
			<h1 class="font-caveat text-[42px] leading-[1.08] font-bold text-navy lg:text-[64px]">
				{copy.heading}
			</h1>
			<p class="mt-6 text-xl leading-relaxed">{copy.lead}</p>
			<p class="my-5">{copy.intro}</p>
			<ButtonSvg
				href="/booking?acquaintance"
				variant="3"
				mobileWidth="280px"
				onclick={() => reachGoal('service_intro_click')}>Познакомиться бесплатно</ButtonSvg
			>
			<a
				href="#pricing"
				class="inline-flex min-h-11 items-center px-3 font-semibold text-navy underline underline-offset-4"
				>Стоимость</a
			>
		</div>
		<img
			src="/2.webp"
			alt="Андрей Калмыков"
			width="505"
			height="720"
			fetchpriority="high"
			class="order-first aspect-square w-28 rounded-full object-cover object-top md:order-last md:aspect-[4/5] md:w-full md:rounded-2xl"
		/>
	</header>
	<section class="bg-card">
		<div class="mx-auto max-w-6xl px-5 py-12">
			<h2 class="font-caveat text-4xl font-bold text-navy">С чем можно прийти</h2>
			<div class="mt-7 grid gap-8 md:grid-cols-3">
				{#each copy.situations as [title, text]}
					<div>
						<h3 class="mb-2 text-xl leading-snug font-bold text-navy">{title}</h3>
						<p>{text}</p>
					</div>
				{/each}
			</div>
		</div>
	</section>
	<section class="mx-auto max-w-3xl space-y-5 px-5 py-14">
		<h2 class="font-caveat text-4xl font-bold text-navy md:text-5xl">{copy.example}</h2>
		{#each copy.paragraphs as paragraph}<p>{paragraph}</p>{/each}
		<h2 class="pt-6 text-2xl leading-snug font-bold text-navy">{copy.question}</h2>
		<p>{copy.answer}</p>
		<a
			class="inline-flex min-h-11 items-center font-semibold text-navy underline underline-offset-4"
			href="/online-therapy">Как проходят консультации →</a
		>
	</section>
	<section id="pricing" class="scroll-mt-24 bg-card">
		<div class="mx-auto max-w-3xl space-y-5 px-5 py-12">
			<h2 class="font-caveat text-4xl font-bold text-navy">Стоимость и запись</h2>
			<p>
				Встреча-знакомство длится 20–25 минут. Вы сможете задать вопросы и решить, хотите ли
				продолжить работу. Консультации проходят онлайн.
			</p>
			<ButtonSvg
				href="/booking?acquaintance"
				mobileWidth="280px"
				onclick={() => reachGoal('service_intro_click')}>Познакомиться бесплатно</ButtonSvg
			>
			{#each [['Одна встреча, 50 минут', formatRubles(prices.single), '/booking'], ['Четыре встречи', formatRubles(prices.package), '/booking?type=package']] as [label, price, href]}
				<a
					{href}
					onclick={() => reachGoal('service_booking_click')}
					class="flex min-h-12 flex-wrap items-center justify-between gap-2 border-t border-border pt-3 font-semibold text-navy"
					><span>{label}</span><span class="underline underline-offset-4">{price} →</span></a
				>
			{/each}
		</div>
	</section>
	<nav aria-label="По теме" class="mx-auto flex max-w-3xl flex-col items-start px-5 py-12">
		{#each copy.related as [label, href]}<a
				{href}
				class="inline-flex min-h-11 items-center text-navy underline underline-offset-4">{label}</a
			>{/each}
	</nav>
</article>
