/**
 * Remote control in the TV guide. The generic spatial navigation picks the
 * nearest control on screen, which in a timeline jumps around: a long
 * programme's centre can lie far off screen, and Left from a programme half
 * under the channel column lands on that column. The guide moves by time
 * instead, as TV guides do:
 *
 * - Left and Right step to the previous and next programme on the channel.
 *   Left from the first one goes to the channel; Right from the channel goes
 *   to what is on now.
 * - Up and Down keep the time: they go to what airs on the next channel at the
 *   time of the programme the viewer moved to last.
 *
 * Rows are `[data-guide-row]`, the channel's own controls `[data-guide-cell]`
 * (in order, left to right) and programmes carry `data-guide-start` and
 * `data-guide-end`.
 */

export type GuideDirection = "left" | "right" | "up" | "down";

export interface TimeSpan {
	start: number;
	end: number;
}

const ROW = "[data-guide-row]";
const CELL = "[data-guide-cell]";
const PROGRAMME = "[data-guide-start]";

/** The span airing at `time`, else the nearest one; -1 when there is none. */
export function spanIndexAt(spans: readonly TimeSpan[], time: number): number {
	let best = -1;
	let bestDistance = Number.POSITIVE_INFINITY;
	spans.forEach((span, index) => {
		const distance =
			time < span.start ? span.start - time : time >= span.end ? time - span.end + 1 : 0;
		if (distance < bestDistance) {
			best = index;
			bestDistance = distance;
		}
	});
	return best;
}

/**
 * The time a programme stands for when moving up or down from it: now for
 * the programme on now, otherwise its start (or the window's, for one that
 * began earlier).
 */
export function cursorTime(span: TimeSpan, from: number, now: number) {
	return span.start <= now && now < span.end ? now : Math.max(span.start, from);
}

/**
 * How far to scroll so that [start, end] shows within [visibleStart,
 * visibleEnd]: its start always, and as much of the rest as fits. Negative
 * scrolls back.
 */
export function revealDelta(
	start: number,
	end: number,
	visibleStart: number,
	visibleEnd: number,
	padding = 0,
) {
	const first = visibleStart + padding;
	const last = visibleEnd - padding;
	if (start < first) return start - first;
	if (end > last) return Math.min(start - first, end - last);
	return 0;
}

export function programmeSpan(element: HTMLElement): TimeSpan {
	return { start: Number(element.dataset.guideStart), end: Number(element.dataset.guideEnd) };
}

function programmesIn(row: Element) {
	return Array.from(row.querySelectorAll<HTMLElement>(PROGRAMME)).sort(
		(a, b) => Number(a.dataset.guideStart) - Number(b.dataset.guideStart),
	);
}

function cellsIn(row: Element) {
	return Array.from(row.querySelectorAll<HTMLElement>(CELL));
}

function siblingRow(row: Element, direction: "up" | "down") {
	let sibling = direction === "down" ? row.nextElementSibling : row.previousElementSibling;
	while (sibling && !sibling.matches(ROW)) {
		sibling = direction === "down" ? sibling.nextElementSibling : sibling.previousElementSibling;
	}
	return sibling;
}

function programmeAt(row: Element, time: number) {
	const programmes = programmesIn(row);
	return programmes[spanIndexAt(programmes.map(programmeSpan), time)];
}

export interface GuideNavigationContext {
	/** The window's start and end. */
	from: number;
	to: number;
	now: number;
	/** The time Up and Down keep to; null to take the current programme's. */
	cursor: number | null;
}

/**
 * Where `direction` goes from `current`: a control in the guide, `"above"`
 * when Up leaves the first row, or null when the guide doesn't handle it
 * (the spatial navigation does). Returns `current` itself at the guide's
 * ends, so focus stays put rather than jumping elsewhere.
 */
export function guideTarget(
	current: HTMLElement,
	direction: GuideDirection,
	context: GuideNavigationContext,
): HTMLElement | "above" | null {
	const row = current.closest(ROW);
	if (!row) return null;
	const isProgramme = current.matches(PROGRAMME);
	const cells = cellsIn(row);
	if (!isProgramme && !cells.includes(current)) return null;

	if (direction === "left" || direction === "right") {
		if (isProgramme) {
			const programmes = programmesIn(row);
			const index = programmes.indexOf(current);
			if (direction === "right") return programmes[index + 1] ?? current;
			return programmes[index - 1] ?? cells.at(-1) ?? current;
		}
		const index = cells.indexOf(current);
		if (direction === "left") return cells[index - 1] ?? null;
		if (cells[index + 1]) return cells[index + 1] ?? null;
		const reference = Math.min(Math.max(context.now, context.from), context.to - 1);
		return programmeAt(row, reference) ?? current;
	}

	const next = siblingRow(row, direction);
	if (!next) return direction === "up" ? "above" : current;
	if (isProgramme) {
		const time = context.cursor ?? cursorTime(programmeSpan(current), context.from, context.now);
		return programmeAt(next, time) ?? cellsIn(next).at(-1) ?? current;
	}
	const nextCells = cellsIn(next);
	return nextCells[cells.indexOf(current)] ?? nextCells[0] ?? current;
}
