<script lang="ts">
	import { consultations } from '#lib/data/consultations.js';
	import type { ServicePrices } from '#lib/pricing.js';
	import PracticeHead from './PracticeHead.svelte';
	import MainGridNew from './layout/MainGridNew.svelte';

	type Props = { kind: keyof typeof consultations; url: string; prices: ServicePrices };
	let { kind, url, prices }: Props = $props();
</script>

<PracticeHead {kind} {url} {prices} />
<MainGridNew {prices} topic={consultations[kind]} />
