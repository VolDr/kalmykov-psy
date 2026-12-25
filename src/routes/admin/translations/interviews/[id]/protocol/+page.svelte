<script lang="ts">
	import { page } from '$app/state';
	import ProtocolWorkspace from './ProtocolWorkspace.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
</script>

{#key page.params.id}
	<ProtocolWorkspace {data} />
{/key}
