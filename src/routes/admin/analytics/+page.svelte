<script lang="ts">
	import type { PageData } from './$types';
	export let data: PageData;

	const { topGoals, recent, byDay } = data;

	const FUNNEL = [
		'main_pricing_click',
		'main_telegram_click',
		'lead_scroll_50',
		'lead_scroll_75',
		'lead_cta_seen',
		'lead_cta_click',
		'questionnaire_email_submitted',
		'questionnaire_completed',
		'questionnaire_telegram_click',
		'discuss_result_opened'
	];

	const goalMap = Object.fromEntries(topGoals.map((g) => [g.goal, g.total]));
	const first = goalMap[FUNNEL[0]] ?? 1;
</script>

<main class="mx-auto max-w-4xl space-y-10 p-8">
	<h1 class="text-2xl font-bold">Аналитика</h1>

	<section class="space-y-3">
		<h2 class="text-lg font-semibold">Переходы из ИИ за последние 30 дней</h2>
		<p class="text-sm text-gray-600">
			Источник определяем по utm_source или сайту перехода. Один визит длится до 30 минут без
			переходов в той же вкладке. Повторные события внутри визита считаются один раз.
		</p>
		{#if data.ai.length}
			<div class="overflow-x-auto">
				<table class="w-full text-right text-sm whitespace-nowrap">
					<thead
						><tr class="border-b text-gray-600">
							{#each ['Источник', 'Раздел входа', 'Визиты', 'Открыли запись', 'Знакомство', 'Оплатили запись', 'Конверсия'] as title}
								<th class="px-2 py-3 first:text-left">{title}</th>
							{/each}
						</tr></thead
					>
					<tbody
						>{#each data.ai as row}
							<tr class="border-b">
								<td class="px-2 py-3 text-left">{row.source}</td>
								<td class="px-2">{row.page}</td>
								<td class="px-2">{row.visits}</td>
								<td class="px-2">{row.opens}</td>
								<td class="px-2">{row.intro}</td>
								<td class="px-2">{row.paid}</td>
								<td class="px-2"
									>{(row.converted / row.visits).toLocaleString('ru-RU', {
										style: 'percent',
										maximumFractionDigits: 1
									})}</td
								>
							</tr>
						{/each}</tbody
					>
				</table>
			</div>
		{:else}
			<p>За этот период пока нет распознанных переходов из ИИ.</p>
		{/if}
		<p class="text-sm text-gray-600">
			Конверсия — доля визитов с подтверждённым знакомством или оплаченной записью. Оплата
			учитывается при возвращении на сайт после платежа. Переходы без метки и источника не видны.
		</p>
	</section>

	<!-- Воронка -->
	<section>
		<h2 class="mb-4 text-lg font-semibold">Воронка</h2>
		<div class="space-y-2">
			{#each FUNNEL as goal}
				{@const n = goalMap[goal] ?? 0}
				{@const pct = Math.round((n / first) * 100)}
				<div class="flex items-center gap-3">
					<span class="w-52 font-mono text-sm text-gray-600">{goal}</span>
					<div class="h-6 flex-1 overflow-hidden rounded bg-gray-100">
						<div class="h-full bg-blue-500 transition-all" style="width: {pct}%"></div>
					</div>
					<span class="w-16 text-right text-sm">{n}</span>
					<span class="w-10 text-right text-xs text-gray-400">{pct}%</span>
				</div>
			{/each}
		</div>
	</section>

	<!-- Последние события -->
	<section>
		<h2 class="mb-4 text-lg font-semibold">Последние события</h2>
		<table class="w-full text-sm">
			<thead>
				<tr class="border-b text-left text-gray-500">
					<th class="pb-2">Время</th>
					<th class="pb-2">Событие</th>
					<th class="pb-2">Страница</th>
					<th class="pb-2">Параметры</th>
				</tr>
			</thead>
			<tbody>
				{#each recent as e}
					<tr class="border-b hover:bg-gray-50">
						<td class="py-2 whitespace-nowrap text-gray-400">
							{new Date(e.createdAt).toLocaleString('ru')}
						</td>
						<td class="py-2 font-mono">{e.goal}</td>
						<td class="py-2 text-gray-500">{e.page ?? '—'}</td>
						<td class="py-2 text-xs text-gray-500">
							{e.params ? JSON.stringify(e.params) : '—'}
						</td>
					</tr>
				{/each}
			</tbody>
		</table>
	</section>
</main>
