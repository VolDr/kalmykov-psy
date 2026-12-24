<script lang="ts">
	import type { ReviewScale } from '#lib/data/translation-review-groups.js';

	let { scale, number, id, definition, showNotes = true }: {
		scale: ReviewScale;
		number?: number;
		id: string;
		definition?: string;
		showNotes?: boolean;
	} = $props();
</script>

<header class="space-y-3 rounded-xl border border-primary/20 bg-primary/5 p-5 select-text">
	{#if number !== undefined}
		<p class="text-xs font-medium tracking-wide text-muted-foreground uppercase">
			Шкала {number} · пункты {scale.itemKeys.join(', ')}
		</p>
	{/if}
	<h2 {id} tabindex="-1" class={['font-semibold text-navy', number === undefined ? 'text-base' : 'text-xl']}>{scale.title}</h2>
	<p class="leading-relaxed text-foreground">{definition ?? scale.definition}</p>
	{#if showNotes}
		{#each scale.quotes as quote (quote.text)}
			<p class="text-sm leading-relaxed text-muted-foreground">
				<q lang="en">{quote.text}</q> ({quote.year})
			</p>
		{/each}
		<p class="text-sm leading-relaxed text-foreground">
			<span class="font-medium">Высокий балл:</span>
			{scale.highScore}
		</p>
	{/if}
</header>
