import { scoreBarPosition } from './scoreBarPosition.js';

const palette = {
	neutral: { track: '#e5ddd0', alternate: '#c4b8a5', fill: '#776c5c' },
	green: { track: '#b5c3a9', alternate: '#99b391', fill: '#547753' },
	yellow: { track: '#dfca95', alternate: '#d2bd85', fill: '#987225' },
	orange: { track: '#ddba97', alternate: '#cfa080', fill: '#b46827' },
	red: { track: '#d1a69f', alternate: '#bd8b83', fill: '#a54d44' },
	darkred: { track: '#bd8b83', alternate: '#ac7775', fill: '#854049' }
} as const;

export type ScoreZone = { from: number; label: string; tone: keyof typeof palette };
export type ScoreZoneGroup = { name: string; zones: readonly ScoreZone[] };

export const formatZoneNumber = new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 2 });

export function scoreZonesFromRanges(
	ranges: readonly { min: number; severity: string; color: ScoreZone['tone'] }[]
): ScoreZone[] {
	return ranges.map(({ min, severity, color }) => ({ from: min, label: severity, tone: color }));
}

export function zoneGradients(value: number, max: number, zones: readonly ScoreZone[]) {
	const min = zones[0].from;
	const width = scoreBarPosition(value, min, max);
	const active = zones.reduce((index, zone, i) => (value >= zone.from ? i : index), 0);
	const cutoffs = [...zones.map(({ from }) => scoreBarPosition(from, min, max)), 100];

	const track = zones.map(({ tone }, i) => {
		const previous = zones[i - 1]?.tone;
		const alternate = i > 0 && (tone === 'neutral' ? i % 2 === 1 : previous === tone);
		const color = alternate ? palette[tone].alternate : palette[tone].track;
		// Neutral thresholds keep their names and shape without assigning severity colours.
		const neutralEnd = tone === 'neutral' && i === 2 ? '#d5cab8' : color;
		return `${neutralEnd} ${cutoffs[i]}% ${cutoffs[i + 1]}%`;
	});

	const first = palette[zones[0].tone].fill;
	const stops = [`${first} 0%`];
	let current = first;
	for (let i = 1; i <= active; i += 1) {
		const { tone } = zones[i];
		const next = zones[i - 1].tone === tone && tone === 'red' ? '#94433f' : palette[tone].fill;
		if (current === next) continue;

		// Blend just before a reached boundary, in coordinates of the whole scale.
		// Leave a little of the attained colour visible even at the exact cutoff.
		const span = cutoffs[i] - cutoffs[i - 1];
		const end = cutoffs[i] - Math.min(1.25, span * 0.125);
		const start = end - Math.min(2.5, span * 0.25);

		// The CSS gradient is painted on the filled portion, not the whole track.
		stops.push(`${current} ${(start / width) * 100}%`, `${next} ${(end / width) * 100}%`);
		current = next;
	}
	const fill =
		stops.length === 1
			? current
			: `linear-gradient(to right, ${[...stops, `${current} 100%`].join(', ')})`;

	return { width, active, track: `linear-gradient(to right, ${track.join(', ')})`, fill };
}
