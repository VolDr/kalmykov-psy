<script lang="ts">
	import { resolve } from '$app/paths';

	let {
		stage,
		sourceId,
		reviewId
	}: {
		stage: 'forward' | 'back' | 'review';
		sourceId: number;
		reviewId?: number;
	} = $props();
	const href = $derived.by(() => {
		const query = new URLSearchParams({ stage, sourceId: String(sourceId) });
		if (reviewId !== undefined) query.set('reviewId', String(reviewId));
		return `${resolve('/admin/translations/export.csv')}?${query}`;
	});
</script>

<a
	{href}
	download
	class="inline-flex min-h-11 items-center rounded-lg border border-border px-4 py-2 text-sm font-medium hover:bg-muted/40 focus-visible:outline-2 focus-visible:outline-ring"
>
	Скачать CSV с комментариями
</a>
