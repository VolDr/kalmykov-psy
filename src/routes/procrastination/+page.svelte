<script lang="ts">
	import ConsultationPage from '#lib/components/ConsultationPage.svelte';
	import type { PageData } from './$types';

	let { data }: { data: PageData } = $props();
</script>

<ConsultationPage kind="procrastination" url={data.canonicalUrl} prices={data.prices} />
