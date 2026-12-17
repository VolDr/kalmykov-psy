<script lang="ts">
	import type { ScoreZone } from '#lib/utils/questionnaire/scoreZones.js';
	import { tick } from 'svelte';
	import { answersBefore } from '#lib/utils/questionnaire/answerInteraction.js';
	import AssessmentPage from '#lib/components/questionnaire/AssessmentPage.svelte';
	import AssessmentQuestion from '#lib/components/questionnaire/AssessmentQuestion.svelte';
	import AssessmentResult, {
		type ResultTone
	} from '#lib/components/questionnaire/AssessmentResult.svelte';
	import AssessmentWizard from '#lib/components/questionnaire/AssessmentWizard.svelte';
	import Button from '#lib/components/ui/Button.svelte';
	import {
		loadAssessmentState,
		saveAssessmentState
	} from '#lib/utils/questionnaire/assessmentState.js';
	const options = [
		{ label: 'Не согласен', value: 1 },
		{ label: 'Скорее нет', value: 2 },
		{ label: 'Иногда', value: 3 },
		{ label: 'Скорее да', value: 4 },
		{ label: 'Согласен', value: 5 }
	];
	const questions = [
		'Иногда я тяну с выполнением какого-либо дела, даже если это очень неразумно с моей стороны',
		'Я делаю все в те сроки, в которые необходимо успеть',
		'Я часто жалею, что не начал делать что-либо раньше',
		'В моей жизни есть задачи и дела, которые я отложил, хотя знаю, что не должен был',
		'Если передо мной стоит крупная задача, я стараюсь приступить к ней как можно быстрее, прежде чем появится множество других мелких дел',
		'Иногда я встречаюсь с неприятными последствиями того, что слишком долго медлил с чем-то',
		'Иногда в конце дня я понимаю, что мог бы провести время лучше',
		'Я с умом трачу свое время',
		'Иногда вместо того, чтобы делать то, что необходимо, я начинаю заниматься посторонними делами'
	].map((text, index) => ({ id: `q${index + 1}`, text }));
	const reversed = new Set(['q2', 'q5', 'q8']);

	const questionOrder = questions.map((question) => question.id);
	const storageKey = 'questionnaire-ips-state';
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
	const score = $derived(
		questions.reduce(
			(sum, question) =>
				sum +
				(reversed.has(question.id) ? 6 - (answers[question.id] ?? 0) : (answers[question.id] ?? 0)),
			0
		)
	);
	const zones = [
		{ from: 9, label: 'Низкий уровень иррациональной прокрастинации', tone: 'green' },
		{ from: 23, label: 'Средний уровень иррациональной прокрастинации', tone: 'yellow' },
		{ from: 38, label: 'Высокий уровень иррациональной прокрастинации', tone: 'red' }
	] as const satisfies readonly ScoreZone[];
	const result = $derived.by((): { severity: string; tone: ResultTone; recommendation: string } => {
		if (score <= 22)
			return {
				severity: zones[0].label,
				tone: zones[0].tone,
				recommendation:
					'По опубликованным интервалам выраженность иррационального откладывания невысока. Это не исключает отдельных ситуаций, в которых прокрастинация может мешать.'
			};
		if (score <= 37)
			return {
				severity: zones[1].label,
				tone: zones[1].tone,
				recommendation:
					'Откладывание может периодически происходить вопреки пониманию последствий. Полезно обратить внимание на задачи и ситуации, в которых этот паттерн повторяется.'
			};
		return {
			severity: zones[2].label,
			tone: zones[2].tone,
			recommendation:
				'Иррациональное откладывание выражено и может заметно влиять на дела и самочувствие. Результат стоит рассматривать как повод подробнее изучить причины, а не как диагноз.'
		};
	});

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
	function back() {
		if (currentStep === 0) return;
		const target = currentStep - 1;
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
	<title>Тест на иррациональную прокрастинацию IPS онлайн</title>
	<meta
		name="description"
		content="Пройдите шкалу иррациональной прокрастинации П. Стила онлайн: 9 вопросов об откладывании дел вопреки последствиям. Бесплатно, 2–4 минуты, с пояснением."
	/>
	<meta name="robots" content="index, follow" />
</svelte:head>

<AssessmentPage
	title="Шкала иррациональной прокрастинации (IPS)"
	description="Короткая шкала П. Стила о добровольном откладывании дел вопреки ожидаемым последствиям"
	time="2–4 минуты"
	questions="9 вопросов"
	methodologyKey="ips"
>
	{#if !showResults}
		<AssessmentWizard
			step={currentStep + 1}
			total={questions.length}
			instruction="Отметьте, насколько утверждение вас характеризует"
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
				value={score}
				min={questions.length}
				max={45}
				{zones}
				severity={result.severity}
				tone={result.tone}
				recommendation={result.recommendation}
			>
				{#snippet actions()}<Button
						type="button"
						variant="secondary"
						onclick={reset}
						class="bg-primary text-primary-foreground outline-none hover:bg-primary-light"
						>Пройти заново</Button
					>{/snippet}
			</AssessmentResult>
		</div>
	{/if}
</AssessmentPage>
