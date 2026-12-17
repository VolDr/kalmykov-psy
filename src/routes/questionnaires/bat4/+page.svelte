<script lang="ts">
	import { tick } from 'svelte';
	import { answersBefore } from '#lib/utils/questionnaire/answerInteraction.js';
	import AssessmentPage from '#lib/components/questionnaire/AssessmentPage.svelte';
	import AssessmentQuestion from '#lib/components/questionnaire/AssessmentQuestion.svelte';
	import AssessmentResult from '#lib/components/questionnaire/AssessmentResult.svelte';
	import AssessmentWizard from '#lib/components/questionnaire/AssessmentWizard.svelte';
	import {
		loadAssessmentState,
		saveAssessmentState
	} from '#lib/utils/questionnaire/assessmentState.js';
	const options = [
		{ label: 'Никогда', value: 1 },
		{ label: 'Редко', value: 2 },
		{ label: 'Иногда', value: 3 },
		{ label: 'Часто', value: 4 },
		{ label: 'Постоянно', value: 5 }
	];
	const questions = [
		'На работе я чувствую душевную усталость',
		'Мне трудно найти в себе энтузиазм к моей работе',
		'Когда я работаю, мне сложно сконцентрироваться',
		'На работе я могу слишком остро реагировать, сам(а) того не желая'
	].map((text, index) => ({ id: `q${index + 1}`, text }));

	const questionOrder = questions.map((question) => question.id);
	const storageKey = 'questionnaire-bat4-state';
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
	<title>Экспресс-тест на выгорание BAT-4 онлайн</title>
	<meta
		name="description"
		content="Ультракороткая шкала выгорания BAT-4: 4 вопроса об истощении, отстранённости от работы, концентрации и эмоциях. Подходит для опросов команд. Бесплатно, без регистрации."
	/>
	<meta name="robots" content="index, follow" />
</svelte:head>

<AssessmentPage
	title="Опросник выгорания BAT-4"
	description="Ультракороткая форма для группового и организационного скрининга"
	time="1–2 минуты"
	questions="4 вопроса"
	methodologyKey="bat4"
>
	{#if !showResults}
		<AssessmentWizard
			step={currentStep + 1}
			total={questions.length}
			instruction="Как часто вы испытываете это относительно своей работы?"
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
				value={mean}
				min={1}
				max={5}
				decimals={2}
				severity="Средний ответ без индивидуальной категории"
				tone="neutral"
				recommendation={'Средний балл объединяет ответы о частоте четырёх признаков. Одинаковое число может скрывать разные ответы: например, вам может удаваться сосредоточиться, но на работу уже не хватает душевных сил. Или усталость небольшая, а энтузиазм почти пропал. Для общего ориентира достаточно четырёх ответов; чтобы отдельно оценить эти стороны, стоит выбрать полную форму.'}
				onrestart={reset}
			/>
		</div>
	{/if}
</AssessmentPage>
