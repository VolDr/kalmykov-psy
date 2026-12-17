import { scoreBarPosition } from './scoreBarPosition.js';

const palette = {
	neutral: { track: '#e5ddd0', alternate: '#c4b8a5', fill: '#776c5c' },
	green: { track: '#b5c3a9', alternate: '#99b391', fill: '#547753' },
	yellow: { track: '#dfca95', alternate: '#d2bd85', fill: '#987225' },
	orange: { track: '#ddba97', alternate: '#cfa080', fill: '#a65e41' },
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

	const used = zones.slice(0, active + 1);
	const fill = used.every(({ tone }) => tone === used[0].tone)
		? palette[used[0].tone].fill
		: `linear-gradient(to right, ${used
				.map(({ tone }, i) => {
					const previous = zones[i - 1]?.tone;
					const at = i === 0 ? 0 : i === active ? 100 : (cutoffs[i] / width) * 100;
					// Keep repeated categories (e.g. both reds in PHQ-9) in the same colour family.
					const color = previous === tone && tone === 'red' ? '#94433f' : palette[tone].fill;
					return `${color} ${at}%`;
				})
				.join(', ')})`;

	return { width, active, track: `linear-gradient(to right, ${track.join(', ')})`, fill };
}
