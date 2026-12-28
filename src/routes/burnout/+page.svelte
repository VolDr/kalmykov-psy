<script lang="ts">
	import MainGridNew from '#lib/components/layout/MainGridNew.svelte';
	import PracticeHead from '#lib/components/PracticeHead.svelte';
	import type { PageData } from './$types';

	let { data }: { data: PageData } = $props();
</script>

<PracticeHead kind="burnout" url={data.canonicalUrl} prices={data.prices} />
<MainGridNew prices={data.prices} />
