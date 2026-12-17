<script lang="ts">
	import {
		formatZoneNumber,
		scoreZoneAppearance,
		type ScoreZone
	} from '#lib/utils/questionnaire/scoreZones.js';

	let {
		value,
		max,
		zones,
		tone,
		showEndpoints = true
	}: {
		value: number;
		max: number;
		zones: readonly ScoreZone[];
		tone: ScoreZone['tone'];
		showEndpoints?: boolean;
	} = $props();
	const chart = $derived(scoreZoneAppearance(value, max, zones, tone));
	const format = (number: number) => formatZoneNumber.format(number);
	const accessibleLabel = $derived(
		`Шкала от ${format(zones[0].from)} до ${format(max)}. Балл: ${format(value)}. Границы зон: ${zones
			.map(({ from, label }) => `${label} от ${format(from)}`)
			.join('; ')}.`
	);
</script>

<div role="img" aria-label={accessibleLabel} class="space-y-1.5" data-score-zones={zones.length}>
	<div
		class="h-[5px] w-full rounded-full"
		style:background={chart.track}
		aria-hidden="true"
		data-zone-track
	></div>
	<div class="h-[12px] w-full overflow-hidden rounded-full bg-[#e6dfd0]" aria-hidden="true">
		<div
			class="h-full rounded-full motion-safe:transition-[width] motion-safe:duration-500"
			style:width={`${chart.width}%`}
			style:background-color={chart.fill}
			data-zone-fill
		></div>
	</div>
</div>
{#if showEndpoints}
	<div aria-hidden="true" class="mt-1 flex justify-between text-xs text-foreground/65">
		<span>{format(zones[0].from)}</span>
		<span>{format(max)}</span>
	</div>
{/if}
