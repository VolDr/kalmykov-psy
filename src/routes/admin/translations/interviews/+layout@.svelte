<script lang="ts">
	import { resolve } from '$app/paths';
	import Button from '#lib/components/ui/Button.svelte';
	import type { LayoutProps } from './$types';

	let { children }: LayoutProps = $props();

	async function handleLogout() {
		await fetch('/logout', { method: 'POST' });
		window.location.href = resolve('/login');
	}
</script>

<header class="border-b border-border bg-card">
	<div
		class="mx-auto flex w-full max-w-5xl min-w-0 items-center justify-between gap-3 px-3 py-2.5 sm:px-5"
	>
		<a href={resolve('/admin/translations')} class="rounded-md py-2 text-sm font-medium underline"
			>← Переводы</a
		>
		<Button onclick={handleLogout} variant="secondary">Выйти</Button>
	</div>
</header>
<div class="w-full min-w-0">{@render children()}</div>
