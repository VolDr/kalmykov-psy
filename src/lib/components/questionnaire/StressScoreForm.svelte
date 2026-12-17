<script lang="ts">
	import type { ScoreZone } from '#lib/utils/questionnaire/scoreZones.js';
	import { onMount, tick } from 'svelte';
	import { answersBefore } from '#lib/utils/questionnaire/answerInteraction.js';
	import AssessmentPage from './AssessmentPage.svelte';
	import AssessmentQuestion from './AssessmentQuestion.svelte';
	import AssessmentResult from './AssessmentResult.svelte';
	import AssessmentWizard from './AssessmentWizard.svelte';
	import { stressScales, scoreStressScale, type StressScaleId } from '#lib/data/questionnaires/stress.js';
	import { loadAssessmentState, saveAssessmentState } from '#lib/utils/questionnaire/assessmentState.js';

	import { stressForms } from '#lib/data/questionnaires/stressItems.js';

	let { id }: { id: StressScaleId } = $props();
	const scale = $derived(stressScales[id]);
	const form = $derived(stressForms[id]);
	// 10 and 17 are inclusive ends of the existing integer score levels.
	const hardinessZones = [
		{
			from: 0, label: 'Низкая жизнестойкость (скрининг)', tone: 'neutral',
			recommendation: 'По ответам сейчас мало ощущения вовлечённости, влияния или готовности пробовать новое. Посмотрите, какой из этих ресурсов даётся труднее.'
		},
		{
			from: 11, label: 'Сниженная жизнестойкость (скрининг)', tone: 'neutral',
			recommendation: 'Есть признаки сниженной жизнестойкости. Отдельные шкалы помогают понять, где именно условия особенно сужают ваши возможности.'
		},
		{
			from: 18, label: 'Выше порога сниженной жизнестойкости', tone: 'neutral',
			recommendation: 'Результат выше ориентира сниженной жизнестойкости. Отдельные трудности при этом могут оставаться.'
		}
	] as const satisfies readonly (ScoreZone & { recommendation: string })[];

	const seo = {
	'pss10': {
		'title': 'Тест на воспринимаемый стресс онлайн — PSS-10',
		'description': 'Пройдите бесплатно шкалу воспринимаемого стресса PSS-10 на русском языке: 10 вопросов за последний месяц, подсчёт баллов и объяснение результата.',
		'metaDescription': 'Пройдите шкалу воспринимаемого стресса PSS-10 на русском языке: 10 вопросов за последний месяц, подсчёт баллов и объяснение результата. Бесплатно, без регистрации.'
	},
	'brs': {
		'title': 'Тест на резилентность BRS: восстановление после стресса',
		'description': 'Бесплатный тест BRS на русском языке: 6 утверждений о восстановлении после стресса и жизненных трудностей. Подсчёт баллов и научное объяснение результата.',
		'metaDescription': 'Тест BRS на русском языке: 6 утверждений о восстановлении после стресса и жизненных трудностей. Подсчёт баллов и научное объяснение результата. Бесплатно, без регистрации.'
	},
	'hardiness12': {
		'title': 'Тест жизнестойкости онлайн — 12 вопросов Осина',
		'description': 'Пройдите бесплатный скрининговый тест жизнестойкости Осина: 12 вопросов, общий балл и три шкалы — вовлечённость, контроль и принятие риска.',
		'metaDescription': 'Пройдите скрининговый тест жизнестойкости Осина: 12 вопросов, общий балл и три шкалы — вовлечённость, контроль и принятие риска. Бесплатно, без регистрации.'
	}
};
	const metadata = $derived(seo[id]);
	const options = $derived(scale.labels.map((label, i) => ({ label, value: scale.min + i })));
	const storageKey = $derived('questionnaire-' + id + '-published-russian-v1');
	let answers = $state<Record<string, number>>({});
	let currentStep = $state(0);
	let showResults = $state(false);
	let initialized = $state(false);
	let resultSection = $state<HTMLElement>();
	const questionOrder = $derived(scale.numbers.map((_, i) => 'q' + (i + 1)));
	const currentId = $derived(questionOrder[currentStep]);
	const result = $derived(scoreStressScale(id, answers));
	const recommendation = $derived.by(() => {
		const level = id === 'hardiness12' && result
			? hardinessZones.find((zone) => zone.label === result.severity)
			: undefined;
		return level ? `${scale.recommendation}\n\n${level.recommendation}` : scale.recommendation;
	});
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
	function back(stayOnQuestion = false) {
		const target = stayOnQuestion ? currentStep : currentStep - 1;
		if (target < 0) return;
		answers = answersBefore(answers, questionOrder, target);
		currentStep = target;
		showResults = false;
	}
	function reset() {
		answers = {};
		currentStep = 0;
		showResults = false;
		window.scrollTo({ top: 0, behavior: 'smooth' });
	}
</script>

<svelte:head>
	<title>{metadata.title}</title>
	<meta name="description" content={metadata.metaDescription} />
	<meta property="og:type" content="website" />
	<meta property="og:title" content={metadata.title} />
	<meta property="og:description" content={metadata.description} />
	<meta name="twitter:card" content="summary" />
	<meta name="twitter:title" content={metadata.title} />
	<meta name="twitter:description" content={metadata.description} />
	<meta name="robots" content="index, follow" />
</svelte:head>

<AssessmentPage title={scale.title} description={scale.description} time={scale.time} questions={scale.numbers.length + ' пунктов'} methodologyKey={id}>
	{#if !showResults || !result}
		<AssessmentWizard step={currentStep + 1} total={scale.numbers.length} instruction={form.instruction} canGoBack={currentStep > 0} {canGoNext} onback={back} onnext={next} nextLabel={currentStep === scale.numbers.length - 1 ? 'Показать результат' : 'Далее'}>
			<AssessmentQuestion id={currentId} text={form.stem ? form.stem + ' ' + form.items[currentStep].text.replace(/^… /, '') : form.items[currentStep].text} {options} value={answers[currentId]} onchange={(value) => { answers = { ...answers, [currentId]: value }; }} />
		</AssessmentWizard>
	{:else}
		<div bind:this={resultSection}>
			<AssessmentResult title={scale.title + ' — результат'} value={result.total} min={scale.numbers.length * scale.min} max={result.max} severity={result.severity} tone="neutral" zones={id === 'hardiness12' ? hardinessZones : []} subscales={result.subscales} {recommendation} note={'note' in scale ? scale.note : undefined} onrestart={reset} />
		</div>
	{/if}
</AssessmentPage>
