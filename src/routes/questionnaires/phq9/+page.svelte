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

	const title = 'Опросник депрессивных симптомов PHQ-9';
	const description = 'Скрининг выраженности депрессивных симптомов за последние две недели';
	const options = [
		{ label: 'Совсем нет', value: 0 },
		{ label: 'В течение нескольких дней', value: 1 },
		{ label: 'Более чем половину этого времени', value: 2 },
		{ label: 'Почти каждый день', value: 3 }
	];
	// Формулировки — русскоязычная версия А. А. Золотарёвой (2023)
	const questions = [
		{ id: 'q1', text: 'Снижение интереса и удовольствия от привычных дел' },
		{ id: 'q2', text: 'Чувство подавленности или безнадежности' },
		{
			id: 'q3',
			text: 'Проблемы со сном (неспособность заснуть, раннее пробуждение или слишком долгий сон)'
		},
		{ id: 'q4', text: 'Чувство усталости или недостатка энергии' },
		{ id: 'q5', text: 'Плохой аппетит или переедание' },
		{
			id: 'q6',
			text: 'Плохое мнение о себе или чувство, что не смог(ла) оправдать ожиданий моей семьи'
		},
		{
			id: 'q7',
			text: 'Проблемы с концентрацией внимания (например, при чтении газеты или просмотре телевизионной передачи)'
		},
		{
			id: 'q8',
			text: 'Замедленность движений или речи, которая стала заметна другим людям, или, напротив, суетливость, когда движения и речь стали более быстрыми и беспокойными'
		},
		{ id: 'q9', text: 'Мысли о том, что мне бы хотелось умереть или причинить себе боль' }
	];
	const impactOptions = [
		{ label: 'Совсем не затруднили', value: 0 },
		{ label: 'Немного затруднили', value: 1 },
		{ label: 'Сильно затруднили', value: 2 },
		{ label: 'Крайне затруднили', value: 3 }
	];
	const impactQuestion = {
		id: 'impact',
		text: 'Насколько эти проблемы затруднили вашу работу, домашние дела или общение с людьми?'
	};

	const questionOrder = questions.map((question) => question.id);
	const storageKey = 'questionnaire-phq9-state';
	const initialState = loadAssessmentState(storageKey, {
		answers: {} as Record<string, number>,
		currentStep: 0,
		showResults: false
	});
	const initialScore = questions.reduce(
		(sum, question) => sum + (initialState.answers[question.id] ?? 0),
		0
	);
	let answers = $state(initialState.answers);
	let currentStep = $state(Math.min(initialState.currentStep, initialScore > 0 ? 9 : 8));
	let showResults = $state<boolean>(
		initialState.showResults &&
			questions.every((question) => initialState.answers[question.id] !== undefined)
	);
	let resultSection = $state<HTMLElement>();
	const score = $derived(questions.reduce((sum, question) => sum + (answers[question.id] ?? 0), 0));
	const flowQuestions = $derived(score > 0 ? [...questions, impactQuestion] : questions);
	const currentQuestion = $derived(flowQuestions[currentStep]);
	const isImpactQuestion = $derived(currentQuestion.id === 'impact');
	const canGoNext = $derived(isImpactQuestion || answers[currentQuestion.id] !== undefined);
	const hasSafetySignal = $derived((answers.q9 ?? 0) > 0);
	const safetyNotice = {
		title: 'Ответ на пункт 9 требует отдельного внимания',
		text: 'Мысли о смерти или о том, чтобы причинить себе боль, важнее итоговой суммы баллов. Обсудите их со специалистом или человеком, которому доверяете. Если вам сейчас небезопасно,',
		linkLabel: 'откройте контакты срочной помощи',
		href: '/sos'
	};
	const zones = [
		{ from: 0, label: 'Минимальная симптоматика или её отсутствие', tone: 'green' },
		{ from: 5, label: 'Лёгкая депрессивная симптоматика', tone: 'yellow' },
		{ from: 10, label: 'Умеренная депрессивная симптоматика', tone: 'orange' },
		{ from: 15, label: 'Умеренно тяжёлая депрессивная симптоматика', tone: 'red' },
		{ from: 20, label: 'Тяжёлая депрессивная симптоматика', tone: 'red' }
	] as const satisfies readonly ScoreZone[];
	const recommendationIntro =
		'Общий балл показывает, как часто за последние две недели вас беспокоили депрессивные симптомы. Вопрос о том, как они влияли на работу, быт или общение, помогает прочитать результат, но не меняет сумму.';
	const result = $derived.by((): { severity: string; tone: ResultTone; recommendation: string } => {
		if (score <= 4)
			return {
				severity: zones[0].label,
				tone: zones[0].tone,
				recommendation:
					`${recommendationIntro}\n\nВ ответах мало симптомов. Если один из них сильно мешает, его всё равно стоит обсудить.`
			};
		if (score <= 9)
			return {
				severity: zones[1].label,
				tone: zones[1].tone,
				recommendation:
					`${recommendationIntro}\n\nНекоторые симптомы заметны. Посмотрите, какие из них повторяются и что стало труднее делать изо дня в день.`
			};
		if (score <= 14)
			return {
				severity: zones[2].label,
				tone: zones[2].tone,
				recommendation:
					`${recommendationIntro}\n\nСимптомы выражены умеренно. Стоит обсудить результат со специалистом, особенно если привычные дела уже требуют заметно больше усилий.`
			};
		if (score <= 19)
			return {
				severity: zones[3].label,
				tone: zones[3].tone,
				recommendation:
					`${recommendationIntro}\n\nСимптомы умеренно тяжёлые. Лучше не откладывать обращение: опишите специалисту, с чем стало сложнее справляться.`
			};
		return {
			severity: zones[4].label,
			tone: zones[4].tone,
			recommendation:
				`${recommendationIntro}\n\nСимптомы выражены сильно. Обратитесь за профессиональной помощью как можно скорее. Если вы не чувствуете себя в безопасности, попросите близкого побыть рядом и обратитесь за экстренной помощью.`
		};
	});

	$effect(() => {
		saveAssessmentState(storageKey, { answers, currentStep, showResults });
	});

	function setAnswer(id: string, value: number) {
		answers = { ...answers, [id]: value };
	}
	function skipImpactAnswer() {
		const nextAnswers = { ...answers };
		delete nextAnswers.impact;
		answers = nextAnswers;
	}

	async function next() {
		if (!canGoNext) return;
		if (currentStep < flowQuestions.length - 1) {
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
	<title>Тест на депрессию PHQ-9 онлайн — шкала депрессии</title>
	<meta
		name="description"
		content="Пройдите тест PHQ-9 онлайн: 9 вопросов о симптомах депрессии за последние две недели. Бесплатно, без регистрации, 2–4 минуты, результат с пояснением."
	/>
	<meta name="robots" content="index, follow" />
</svelte:head>

<AssessmentPage
	{title}
	{description}
	time="2–4 минуты"
	questions="9 пунктов + вопрос о влиянии"
	methodologyKey="phq9"
>
	{#if !showResults}
		<AssessmentWizard
			step={currentStep + 1}
			total={flowQuestions.length}
			instruction={isImpactQuestion
				? undefined
				: 'Насколько часто это беспокоило вас в течение прошедших двух недель?'}
			canGoBack={currentStep > 0}
			{canGoNext}
			canSkipFinalAnswer={isImpactQuestion}
			onskipfinal={skipImpactAnswer}
			onback={back}
			onnext={next}
			nextLabel={currentStep === flowQuestions.length - 1 ? 'Показать результат' : 'Далее'}
		>
			<AssessmentQuestion
				id={currentQuestion.id}
				text={currentQuestion.text}
				options={isImpactQuestion ? impactOptions : options}
				value={answers[currentQuestion.id]}
				onchange={(value) => setAnswer(currentQuestion.id, value)}
				hint={isImpactQuestion
					? 'Можно пропустить. Ответ помогает понять влияние симптомов на жизнь.'
					: undefined}
			/>
			{#snippet notice()}
				{#if (currentQuestion.id === 'q9' || isImpactQuestion) && hasSafetySignal}
					<div
						class="mt-3 rounded-xl bg-red-50 px-4 py-3 text-[13px] leading-relaxed text-red-900"
						role="alert"
					>
						Этот ответ требует отдельного внимания независимо от общего балла. Если вам сейчас
						небезопасно,
						<a href="/sos" class="font-semibold underline underline-offset-4"
							>откройте контакты срочной помощи</a
						>.
					</div>
				{/if}
			{/snippet}
		</AssessmentWizard>
	{:else}
		<div bind:this={resultSection}>
			{#if hasSafetySignal}
				<div
					class="mb-4 rounded-xl bg-red-50 px-4 py-3 text-[14px] leading-relaxed text-red-900 md:px-5 md:py-4 md:text-[15px]"
					role="alert"
				>
					<p class="font-semibold">{safetyNotice.title}</p>
					<p class="mt-1">
						{safetyNotice.text}
						<a href={safetyNotice.href} class="font-semibold underline underline-offset-4"
							>{safetyNotice.linkLabel}</a
						>.
					</p>
				</div>
			{/if}
			<AssessmentResult
				value={score}
				copyNotice={hasSafetySignal ? safetyNotice : undefined}
				max={27}
				{zones}
				severity={result.severity}
				tone={result.tone}
				recommendation={result.recommendation}
				onrestart={reset}
			/>
		</div>
	{/if}
</AssessmentPage>
