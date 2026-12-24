<script lang="ts">
	import TranslationWorkspace from '#lib/components/translate/TranslationWorkspace.svelte';
	import ReconciliationWorkspace from '#lib/components/translate/ReconciliationWorkspace.svelte';
	import ExpertWorkspace from '#lib/components/translate/ExpertWorkspace.svelte';
	import type { PageProps } from './$types';
	let { data }: PageProps = $props();
</script>

{#key data.token}
	{#if data.reconciliation}
		<ReconciliationWorkspace {data} review={data.reconciliation} token={data.token} />
	{:else if data.kind === 'expert' || data.kind === 'expert-admin'}
		<ExpertWorkspace {data} token={data.token} />
	{:else}
		<TranslationWorkspace {data} token={data.token} />
	{/if}
{/key}
