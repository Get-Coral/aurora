// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from "vitest";
import { cursorTime, guideTarget, revealDelta, spanIndexAt } from "./iptv-guide-navigation";

const minute = 60_000;
const from = 0;
const to = 360 * minute;
const now = 75 * minute;

/** A guide row: the heart and channel button, then programmes [start, end] in minutes. */
function row(id: string, programmes: [number, number][]) {
	const element = document.createElement("div");
	element.dataset.guideRow = "";
	element.dataset.channelId = id;
	for (const cell of ["favorite", "channel"]) {
		const button = document.createElement("button");
		button.dataset.guideCell = cell;
		button.textContent = `${id} ${cell}`;
		element.appendChild(button);
	}
	for (const [start, end] of programmes) {
		const button = document.createElement("button");
		button.dataset.guideStart = String(start * minute);
		button.dataset.guideEnd = String(end * minute);
		button.textContent = `${id} ${start}`;
		element.appendChild(button);
	}
	return element;
}

function programme(id: string, start: number) {
	const element = document.querySelector<HTMLElement>(
		`[data-channel-id="${id}"] [data-guide-start="${start * minute}"]`,
	);
	if (!element) throw new Error(`no programme ${id} ${start}`);
	return element;
}

function cell(id: string, name: string) {
	const element = document.querySelector<HTMLElement>(
		`[data-channel-id="${id}"] [data-guide-cell="${name}"]`,
	);
	if (!element) throw new Error(`no ${name} for ${id}`);
	return element;
}

const context = { from, to, now, cursor: null };

beforeEach(() => {
	document.body.innerHTML = "";
	const grid = document.createElement("div");
	grid.append(
		document.createElement("div"), // the time ruler
		row("a", [
			[-30, 30],
			[30, 60],
			[60, 90],
			[90, 270], // a long programme: Darts
			[270, 400],
		]),
		row("b", [
			[0, 70],
			[70, 100],
			[100, 200],
		]),
		row("c", []),
	);
	document.body.appendChild(grid);
});

describe("guide time helpers", () => {
	it("finds the programme airing at a time, else the nearest", () => {
		const spans = [
			{ start: 0, end: 10 },
			{ start: 10, end: 20 },
			{ start: 30, end: 40 },
		];
		expect(spanIndexAt(spans, 15)).toBe(1);
		expect(spanIndexAt(spans, 10)).toBe(1);
		expect(spanIndexAt(spans, 26)).toBe(2);
		expect(spanIndexAt(spans, 99)).toBe(2);
		expect(spanIndexAt([], 5)).toBe(-1);
	});

	it("keeps to now on the programme on now, else to the programme's start", () => {
		expect(cursorTime({ start: 60 * minute, end: 90 * minute }, from, now)).toBe(now);
		expect(cursorTime({ start: 90 * minute, end: 100 * minute }, from, now)).toBe(90 * minute);
		expect(cursorTime({ start: -30 * minute, end: 30 * minute }, from, now)).toBe(from);
	});

	it("scrolls a programme's start clear of the channel column", () => {
		// Visible from 200 (right of the channel column) to 800.
		expect(revealDelta(300, 400, 200, 800)).toBe(0);
		// Hidden under the channel column: back until its start shows.
		expect(revealDelta(150, 400, 200, 800)).toBe(-50);
		// Past the right edge and short: just far enough to show its end.
		expect(revealDelta(700, 900, 200, 800)).toBe(100);
		// Wider than the view: its start goes to the left edge, not its end.
		expect(revealDelta(700, 1500, 200, 800)).toBe(500);
		// A long programme that started under the channel column shows its start.
		expect(revealDelta(-100, 900, 200, 800)).toBe(-300);
		expect(revealDelta(150, 400, 200, 800, 6)).toBe(-56);
	});
});

describe("guideTarget", () => {
	it("steps through a channel's programmes with Left and Right", () => {
		expect(guideTarget(programme("a", 60), "right", context)).toBe(programme("a", 90));
		expect(guideTarget(programme("a", 90), "left", context)).toBe(programme("a", 60));
		// The last one stays put instead of jumping to another channel.
		expect(guideTarget(programme("a", 270), "right", context)).toBe(programme("a", 270));
	});

	it("goes from the first programme to the channel, and from the channel to now", () => {
		expect(guideTarget(programme("a", -30), "left", context)).toBe(cell("a", "channel"));
		expect(guideTarget(cell("a", "channel"), "left", context)).toBe(cell("a", "favorite"));
		expect(guideTarget(cell("a", "favorite"), "left", context)).toBeNull();
		expect(guideTarget(cell("a", "favorite"), "right", context)).toBe(cell("a", "channel"));
		expect(guideTarget(cell("a", "channel"), "right", context)).toBe(programme("a", 60));
		// In a later window, the channel goes to the window's first programme.
		expect(guideTarget(cell("b", "channel"), "right", { ...context, from: 80 * minute, now })).toBe(
			programme("b", 70),
		);
	});

	it("keeps the time going up and down", () => {
		// From what's on now, to what's on now on the next channel.
		expect(guideTarget(programme("a", 60), "down", context)).toBe(programme("b", 70));
		// From a later programme, to what airs at its start.
		expect(guideTarget(programme("a", 90), "down", context)).toBe(programme("b", 70));
		expect(guideTarget(programme("a", 90), "down", { ...context, cursor: 150 * minute })).toBe(
			programme("b", 100),
		);
		expect(guideTarget(programme("b", 0), "up", context)).toBe(programme("a", -30));
		// A channel without programmes in the window: its channel button.
		expect(guideTarget(programme("b", 100), "down", context)).toBe(cell("c", "channel"));
		expect(guideTarget(cell("c", "favorite"), "up", context)).toBe(cell("b", "favorite"));
	});

	it("leaves the grid upwards and stays at the bottom", () => {
		expect(guideTarget(programme("a", 60), "up", context)).toBe("above");
		expect(guideTarget(cell("a", "channel"), "up", context)).toBe("above");
		expect(guideTarget(cell("c", "channel"), "down", context)).toBe(cell("c", "channel"));
	});

	it("leaves anything outside the rows to the spatial navigation", () => {
		const outside = document.createElement("button");
		document.body.appendChild(outside);
		expect(guideTarget(outside, "down", context)).toBeNull();
	});
});
