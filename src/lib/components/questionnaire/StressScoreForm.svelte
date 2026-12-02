<script lang="ts">
	import { onMount, tick } from 'svelte';
	import AssessmentPage from './AssessmentPage.svelte';
	import AssessmentQuestion from './AssessmentQuestion.svelte';
	import AssessmentResult from './AssessmentResult.svelte';
	import AssessmentWizard from './AssessmentWizard.svelte';
	import Button from '#lib/components/ui/Button.svelte';
	import { stressScales, scoreStressScale, type StressScaleId } from '#lib/data/questionnaires/stress.js';
	import { loadAssessmentState, saveAssessmentState } from '#lib/utils/questionnaire/assessmentState.js';

	import { getLicensedStressForm } from '#lib/data/questionnaires/stressItems.js';

	let { id }: { id: StressScaleId } = $props();
	const scale = $derived(stressScales[id]);
	const licensedForm = $derived(getLicensedStressForm(id));
	const options = $derived(scale.labels.map((label, i) => ({ label, value: scale.min + i })));
	const storageKey = $derived('questionnaire-' + id + (licensedForm ? '-licensed-form-v1' : '-source-form-v1'));
	let answers = $state<Record<string, number>>({});
	let currentStep = $state(0);
	let showResults = $state(false);
	let initialized = $state(false);
	let resultSection = $state<HTMLElement>();
	const currentId = $derived('q' + (currentStep + 1));
	const result = $derived(scoreStressScale(id, answers));
	const canGoNext = $derived(options.some(o => o.value === answers[currentId]));

	onMount(() => {
		const stored = loadAssessmentState(storageKey, { answers: {} as Record<string, number>, currentStep: 0, showResults: false });
		answers = stored.answers;
		currentStep = Math.min(stored.currentStep, scale.numbers.length - 1);
		showResults = stored.showResults && scoreStressScale(id, stored.answers) !== null;
		initialized = true;
	});
	$effect(() => {
		if (initialized) saveAssessmentState(storageKey, { answers, currentStep, showResults });
	});
	async function next() {
		if (!canGoNext) return;
		if (currentStep < scale.numbers.length - 1) { currentStep += 1; return; }
		if (!result) {
			const missing = scale.numbers.findIndex((_, i) => !options.some(o => o.value === answers['q' + (i + 1)]));
			if (missing >= 0) currentStep = missing;
			return;
		}
		showResults = true;
		await tick();
		resultSection?.scrollIntoView({ behavior: 'smooth', block: 'start' });
	}
	function reset() {
		answers = {};
		currentStep = 0;
		showResults = false;
		window.scrollTo({ top: 0, behavior: 'smooth' });
	}
</script>

<svelte:head>
	<title>{scale.title} — {licensedForm ? 'опросник онлайн' : 'подсчёт по опубликованному бланку'}</title>
	<meta name="description" content={scale.description} />
	<meta name="robots" content="noindex, follow" />
</svelte:head>

<AssessmentPage title={scale.title} description={scale.description} time={scale.time} questions={scale.numbers.length + ' пунктов'} methodologyKey={id}>
	{#if !licensedForm}
	<div class="mb-5 rounded-xl border border-border p-4 text-[14px] leading-relaxed">
		<p class="font-semibold text-navy">Подсчёт результатов по авторскому бланку</p>
		<p class="mt-2">Откройте <a href={scale.source} target="_blank" rel="noopener noreferrer" class="font-semibold underline">русскоязычную публикацию</a> в соседней вкладке. {scale.location} Выберите ответы на соответствующие пункты. Полные формулировки здесь не воспроизводятся.</p>
	</div>
	{:else}
	<p class="mb-5 text-sm text-foreground/70">Русскоязычная версия: <a href={scale.source} class="underline" target="_blank" rel="noopener noreferrer">{scale.citation}</a></p>
	{/if}
	{#if !showResults || !result}
		<AssessmentWizard step={currentStep + 1} total={scale.numbers.length} instruction={licensedForm?.instruction ?? "Перенесите ответ из опубликованного бланка."} canGoBack={currentStep > 0} {canGoNext} onback={() => { if (currentStep > 0) currentStep -= 1; }} onnext={next} nextLabel={currentStep === scale.numbers.length - 1 ? 'Показать результат' : 'Далее'}>
			<AssessmentQuestion id={currentId} text={licensedForm?.items[currentStep]?.text ?? ('Пункт № ' + scale.numbers[currentStep] + ' в авторском бланке')} {options} value={answers[currentId]} onchange={(value) => { answers = { ...answers, [currentId]: value }; }} />
		</AssessmentWizard>
	{:else}
		<div bind:this={resultSection}>
			<AssessmentResult title={scale.title + ' — результат'} value={result.total} max={result.max} severity={result.severity} tone="neutral" subscales={result.subscales} recommendation={scale.recommendation} note={scale.note}>
				{#snippet actions()}<Button type="button" variant="secondary" onclick={reset}>Пройти заново</Button>{/snippet}
			</AssessmentResult>
		</div>
	{/if}
</AssessmentPage>
