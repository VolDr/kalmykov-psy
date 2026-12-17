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
		'Иногда вместо того, чтобы делать то, что необходимо, я начинаю заниматься посторонними делами',
		'Я часто жалею, что не начал делать что-либо раньше',
		'В моей жизни есть задачи и дела, которые я отложил, хотя знаю, что не должен был',
		'Иногда в конце дня я понимаю, что мог бы провести время лучше',
		'Некоторые дела в моей жизни я откладываю слишком часто',
		'Моя жизнь была бы лучше, если бы я сделал все, что в свое время отложил на неопределенный срок',
		'Иногда я встречаюсь с неприятными последствиями того, что слишком долго медлил с чем-то',
		'Если передо мной стоит крупная задача, я стараюсь приступить к ней как можно быстрее, прежде чем появится множество других мелких дел',
		'Я с умом трачу свое время',
		'Я стараюсь делать все в те сроки, в которые необходимо успеть',
		'Иногда я ловлю себя на том, что делаю второстепенные дела, хотя у меня есть важные задачи',
		'Иногда при выполнении задачи я концентрируюсь на деталях и затягиваю с выполнением главного',
		'Иногда я сдаю работу с большим опозданием',
		'Иногда я ловлю себя на том, что занимаюсь посторонними делами в рабочее время',
		'Часто я откладываю дело до тех пор, пока оно не начнет «давить» на меня',
		'Иногда я понимаю, что выполнил бы задачу лучше, если бы приступил к ней раньше',
		'Иногда я слишком долго откладываю какую-либо задачу',
		'Иногда я затягиваю сроки сдачи работы',
		'Я часто жалею, что начал выполнять конкретную задачу слишком поздно',
		'Я делаю свою работу именно тогда, когда планировал ее сделать',
		'Когда у меня есть ответственная работа, я приступаю к ней как можно раньше',
		'Чаще всего я организую свою работу так, чтобы в каждый конкретный момент заниматься тем, что актуально и важно',
		'Я довольно легко отвлекаюсь, когда занимаюсь учебой',
		'Иногда я ловлю себя на том, что выполняю задания, которые намеревался сделать несколько дней назад',
		'Иногда, когда я готовлюсь к занятиям, я отвлекаюсь на общение, игры или телевизор',
		'Обычно я не сразу приступаю к заданию, которое получил',
		'Я часто сдаю задания на несколько дней раньше, чем должен',
		'Когда я занят учебой, меня мало что способно отвлечь'
	].map((text, index) => ({ id: `q${index + 1}`, text }));
	const reversed = new Set(['q9', 'q10', 'q11', 'q21', 'q22', 'q23', 'q28', 'q29']);

	const questionOrder = questions.map((question) => question.id);
	const storageKey = 'questionnaire-psi-state';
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
		{ from: 29, label: 'Низкий уровень прокрастинации', tone: 'green' },
		{ from: 74, label: 'Средний уровень прокрастинации', tone: 'yellow' },
		{ from: 118, label: 'Высокий уровень прокрастинации', tone: 'red' }
	] as const satisfies readonly ScoreZone[];
	const recommendationIntro =
		'Похожий балл может означать разные привычки. Один человек долго не начинает, другой просиживает полдня над деталями и так и не завершает главное. Сумма не различает эти варианты. Для себя можно проверить, на каком этапе чаще всего теряется время: перед началом, при выборе между делами или перед завершением.';
	const result = $derived.by((): { severity: string; tone: ResultTone; recommendation: string } => {
		if (score <= 73)
			return {
				severity: zones[0].label,
				tone: zones[0].tone,
				recommendation:
					`${recommendationIntro}\n\nЕсли проблема возвращается в одной сфере, начните с неё, а не с попытки изменить привычки во всём.`
			};
		if (score <= 117)
			return {
				severity: zones[1].label,
				tone: zones[1].tone,
				recommendation:
					`${recommendationIntro}\n\nВозьмите одну регулярно откладываемую задачу и посмотрите, на каком этапе начинаются посторонние дела или переделки.`
			};
		return {
			severity: zones[2].label,
			tone: zones[2].tone,
			recommendation:
				`${recommendationIntro}\n\nВыберите для разбора задачу, где привычка уже дорого обходится: срывается договорённость, приходится работать в выходные или дело приходится доделывать ночью.`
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
	<title>Тест на прокрастинацию П. Стила (PSI) онлайн</title>
	<meta
		name="description"
		content="Пройдите шкалу прокрастинации Пирса Стила онлайн: 29 вопросов о том, как вы откладываете дела в учёбе и работе. Бесплатно, без регистрации, результат с уровнем и пояснением."
	/>
	<meta name="robots" content="index, follow" />
</svelte:head>

<AssessmentPage
	title="Шкала прокрастинации П. Стила (PSI)"
	description="Подробная оценка склонности откладывать дела в учёбе и работе"
	time="7–10 минут"
	questions="29 вопросов"
	methodologyKey="psi"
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
				max={145}
				{zones}
				severity={result.severity}
				tone={result.tone}
				recommendation={result.recommendation}
				onrestart={reset}
			/>
		</div>
	{/if}
</AssessmentPage>
