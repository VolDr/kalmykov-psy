<script lang="ts">
	import type { ScoreZone } from '#lib/utils/questionnaire/scoreZones.js';
	import { tick } from 'svelte';
	import { answersBefore } from '#lib/utils/questionnaire/answerInteraction.js';
	import AssessmentPage from '#lib/components/questionnaire/AssessmentPage.svelte';
	import AssessmentQuestion from '#lib/components/questionnaire/AssessmentQuestion.svelte';
	import AssessmentResult, {
		type ResultSubscale,
		type ResultTone
	} from '#lib/components/questionnaire/AssessmentResult.svelte';
	import AssessmentWizard from '#lib/components/questionnaire/AssessmentWizard.svelte';
	import {
		loadAssessmentState,
		saveAssessmentState
	} from '#lib/utils/questionnaire/assessmentState.js';

	type Question = { id: string; text: string };
	type Zone = { severity: string; tone: ResultTone };
	const options = [
		{ label: 'Никогда', value: 1 },
		{ label: 'Редко', value: 2 },
		{ label: 'Иногда', value: 3 },
		{ label: 'Часто', value: 4 },
		{ label: 'Постоянно', value: 5 }
	];
	const questions: Question[] = [
		'На работе я чувствую душевную усталость',
		'Всё, что я делаю на работе, требует от меня больших усилий',
		'После рабочего дня мне трудно восстановить свои силы',
		'На работе я чувствую физическую усталость',
		'Просыпаясь утром, я чувствую нехватку сил для нового рабочего дня',
		'Я хочу быть активным(ой) на работе, но почему-то мне это не удаётся',
		'Когда я прилагаю усилия к работе, я быстро устаю',
		'В конце рабочего дня я чувствую себя внутренне опустошённым(ой) и выжатым(ой)',
		'Мне трудно найти в себе энтузиазм к моей работе',
		'На работе я не задумываюсь о том, что делаю, работаю на автопилоте',
		'Я чувствую сильное отвращение к моей работе',
		'Я чувствую, что моя работа мне безразлична',
		'Я сомневаюсь, что моя работа имеет для кого-то значение',
		'На работе мне сложно оставаться собранным(ой)',
		'Во время работы мне с трудом удается мыслить ясно',
		'На работе я забывчив(а) и рассеян(на)',
		'Когда я работаю, мне сложно сконцентрироваться',
		'Я делаю ошибки в процессе работы, потому что думаю о других вещах',
		'На работе я чувствую, что не способен(а) контролировать свои эмоции',
		'Я не узнаю себя в том, как я эмоционально реагирую на работе',
		'Во время работы я раздражаюсь, если дела идут не так, как я хочу',
		'Я расстраиваюсь и огорчаюсь на работе, сам(а) не зная, почему',
		'На работе я могу слишком остро реагировать, сам(а) того не желая'
	].map((text, index) => ({ id: `w${index + 1}`, text }));
	const groups = [
		{ name: 'Истощение', ids: questions.slice(0, 8).map((q) => q.id), orange: 3.06, red: 3.31 },
		{
			name: 'Внутреннее дистанцирование',
			ids: questions.slice(8, 13).map((q) => q.id),
			orange: 2.1,
			red: 3.3
		},
		{
			name: 'Когнитивные затруднения',
			ids: questions.slice(13, 18).map((q) => q.id),
			orange: 2.7,
			red: 3.1
		},
		{
			name: 'Эмоциональные затруднения',
			ids: questions.slice(18, 23).map((q) => q.id),
			orange: 2.3,
			red: 2.9
		}
	];
	const questionOrder = questions.map((question) => question.id);
	const storageKey = 'questionnaire-bat23-state';
	const initialState = loadAssessmentState(storageKey, {
		answers: {} as Record<string, number>,
		currentStep: 0,
		showResults: false
	});
	let answers = $state(initialState.answers);
	let currentStep = $state(Math.min(initialState.currentStep, questions.length - 1));
	let showResults = $state<boolean>(
		initialState.showResults &&
			questions.every((question) => initialState.answers[question.id] !== undefined)
	);
	let resultSection = $state<HTMLElement>();
	const currentQuestion = $derived(questions[currentStep]);
	const canGoNext = $derived(answers[currentQuestion.id] !== undefined);
	const mean = $derived(
		questions.reduce((sum, question) => sum + (answers[question.id] ?? 0), 0) / questions.length
	);

	function zones(orange: number, red: number): readonly ScoreZone[] {
		return [
			{ from: 1, label: 'Зелёная зона', tone: 'green' },
			{ from: orange, label: 'Оранжевая зона', tone: 'orange' },
			{ from: red, label: 'Красная зона', tone: 'red' }
		];
	}

	const totalZones = zones(2.59, 3.02);
	function zone(value: number, orange: number, red: number): Zone {
		if (value >= red) return { severity: 'Красная зона', tone: 'red' };
		if (value >= orange) return { severity: 'Оранжевая зона', tone: 'orange' };
		return { severity: 'Зелёная зона', tone: 'green' };
	}

	const recommendationIntro =
		'Общий балл показывает, насколько часто вы сталкиваетесь с признаками выгорания на работе. По отдельным шкалам видно, что выражено сильнее: истощение, отстранённость от работы, трудности с концентрацией или с управлением эмоциями. Зона отдельной шкалы может отличаться от общей.';
	const totalResult = $derived.by(() => {
		const current = zone(mean, 2.59, 3.02);
		const recommendation =
			current.tone === 'green'
				? 'По ответам эти признаки встречаются редко. Посмотрите, не выделяется ли какая-то одна шкала на фоне остальных.'
				: current.tone === 'orange'
					? 'Признаки уже заметны. Начните с той стороны, которую сильнее всего замечаете в рабочие дни.'
					: 'Признаки выражены сильно. Если захотите обсудить результат с психологом, на консультации можно начать с той шкалы, которая ближе всего к вашим трудностям на работе.';
		return { ...current, recommendation: `${recommendationIntro}\n\n${recommendation}` };
	});
	const subscales = $derived(
		groups.map((group): ResultSubscale => {
			const value = group.ids.reduce((sum, id) => sum + (answers[id] ?? 0), 0) / group.ids.length;
			const current = zone(value, group.orange, group.red);
			return {
				name: group.name,
				value,
				max: 5,
				severity: current.severity,
				tone: current.tone,
				zones: zones(group.orange, group.red)
			};
		})
	);

	$effect(() => {
		saveAssessmentState(storageKey, { answers, currentStep, showResults });
	});

	function setAnswer(id: string, value: number) {
		answers = { ...answers, [id]: value };
	}
	async function next() {
		if (!canGoNext) return;
		if (currentStep < questions.length - 1) {
			currentStep += 1;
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
	<title>Тест на выгорание BAT-23 онлайн — полная версия</title>
	<meta
		name="description"
		content="Пройдите полную официальную русскую форму BAT-23: 23 вопроса об истощении, отстранённости, концентрации и эмоциях на работе. Бесплатно, без регистрации, итог по четырём шкалам."
	/>
	<meta name="robots" content="index, follow" />
</svelte:head>

<AssessmentPage
	title="Опросник выгорания BAT-23: полная форма"
	description="Официальная русская версия для работающих"
	time="6–10 минут"
	questions="23 вопроса"
	methodologyKey="bat23"
>
	{#if !showResults}
		<AssessmentWizard
			step={currentStep + 1}
			total={questions.length}
			instruction="Насколько часто это утверждение соответствует вашим ощущениям?"
			canGoBack={currentStep > 0}
			{canGoNext}
			onback={back}
			onnext={next}
			nextLabel={currentStep === questions.length - 1 ? 'Показать результат' : 'Далее'}
		>
			<AssessmentQuestion
				id={currentQuestion.id}
				text={currentQuestion.text}
				{options}
				value={answers[currentQuestion.id]}
				onchange={(value) => setAnswer(currentQuestion.id, value)}
			/>
		</AssessmentWizard>
	{:else}
		<div bind:this={resultSection}>
			<AssessmentResult
				title="Результат BAT-23"
				value={mean}
				max={5}
				decimals={2}
				zones={totalZones}
				severity={totalResult.severity}
				tone={totalResult.tone}
				recommendation={totalResult.recommendation}
				{subscales}
				onrestart={reset}
			/>
		</div>
	{/if}
</AssessmentPage>
