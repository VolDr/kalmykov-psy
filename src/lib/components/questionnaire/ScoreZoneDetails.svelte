<script lang="ts">
	import { formatZoneNumber, type ScoreZoneGroup } from '#lib/utils/questionnaire/scoreZones.js';
	let { scales }: { scales: readonly ScoreZoneGroup[] } = $props();
	const format = (number: number) => formatZoneNumber.format(number);
</script>

{#if scales.length > 0}
	<details class="rounded-xl border border-border px-4 py-2 text-sm text-navy" data-zone-details>
		<summary
			class="cursor-pointer rounded-sm py-1 font-semibold focus-visible:outline-2 focus-visible:outline-offset-2"
		>
			Точные границы зон
		</summary>
		<dl class="mt-2 space-y-3 pb-2">
			{#each scales as scale (scale.name)}
				<div>
					<dt class="font-semibold">{scale.name}</dt>
					{#each scale.zones as zone (zone.from)}
						<dd>{zone.label}: от {format(zone.from)}.</dd>
					{/each}
				</div>
			{/each}
		</dl>
	</details>
{/if}
