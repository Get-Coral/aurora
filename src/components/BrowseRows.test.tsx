// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, fireEvent, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { I18nProvider } from "../lib/i18n";
import type { MediaItem } from "../lib/media";
import { type BrowseRowSpec, BrowseRows } from "./BrowseRows";

/** IntersectionObserver for jsdom, which has none: the test says what is near. */
class FakeIntersectionObserver {
	static instances = new Set<FakeIntersectionObserver>();
	readonly elements = new Set<Element>();
	constructor(private readonly callback: IntersectionObserverCallback) {
		FakeIntersectionObserver.instances.add(this);
	}
	observe(element: Element) {
		this.elements.add(element);
	}
	unobserve(element: Element) {
		this.elements.delete(element);
	}
	disconnect() {
		this.elements.clear();
		FakeIntersectionObserver.instances.delete(this);
	}
	takeRecords() {
		return [];
	}
	static bringNear(element: Element) {
		for (const observer of [...FakeIntersectionObserver.instances]) {
			if (!observer.elements.has(element)) continue;
			observer.callback(
				[{ target: element, isIntersecting: true } as IntersectionObserverEntry],
				observer as unknown as IntersectionObserver,
			);
		}
	}
}

function film(row: number, index: number): MediaItem {
	return {
		id: `film-${row}-${index}`,
		source: "iptv",
		type: "movie",
		title: `Film ${row}.${index}`,
		year: 2020,
		rating: 7.5,
		isFavorite: index % 4 === 0,
		genres: [],
		posterUrl: `https://example.test/${row}-${index}.jpg`,
		streamUrl: `/stream/${row}-${index}`,
	};
}

/** The size of the Films page measured on the TV: 18 rows, about 320 cards. */
const ROWS: BrowseRowSpec[] = Array.from({ length: 18 }, (_, row) => ({
	id: `row-${row}`,
	title: `Row ${row}`,
	items: Array.from({ length: 18 }, (_, index) => film(row, index)),
}));

function page() {
	return (
		<QueryClientProvider client={new QueryClient()}>
			<I18nProvider>
				<BrowseRows hero={[]} rows={ROWS} title="Films" />
			</I18nProvider>
		</QueryClientProvider>
	);
}

function counts(container: HTMLElement) {
	return {
		rows: container.querySelectorAll(".browse-row").length,
		cards: container.querySelectorAll(".media-card:not(.media-card-skeleton)").length,
		svgs: container.querySelectorAll("svg").length,
		hiddenActionSvgs: container.querySelectorAll(".card-hover-actions svg, .card-action svg")
			.length,
	};
}

beforeEach(() => {
	globalThis.IntersectionObserver =
		FakeIntersectionObserver as unknown as typeof IntersectionObserver;
});

afterEach(() => {
	cleanup();
	FakeIntersectionObserver.instances.clear();
	document.documentElement.classList.remove("tv-mode");
});

describe("BrowseRows on a TV", () => {
	// Before this test existed the same page rendered, on a TV, all 324 cards
	// and 1,710 SVG icons on its first render, 1,296 of them in actions TV mode
	// hides (the device measured 323 cards and 1,624 SVGs on Films).
	it("renders only the first screen of rows, without the actions TV mode hides", () => {
		document.documentElement.classList.add("tv-mode");
		const view = render(page());

		expect(counts(view.container)).toEqual({
			rows: 18,
			cards: 3 * 18,
			svgs: 0,
			hiddenActionSvgs: 0,
		});
		// Placeholders hold no focusable cards.
		expect(view.container.querySelectorAll(".browse-row-placeholder [tabindex]")).toHaveLength(0);
	});

	it("renders no hidden actions once every row is on screen", () => {
		document.documentElement.classList.add("tv-mode");
		const view = render(page());
		for (const section of view.container.querySelectorAll(".browse-row")) {
			act(() => FakeIntersectionObserver.bringNear(section));
		}
		expect(counts(view.container)).toEqual({
			rows: 18,
			cards: 18 * 18,
			svgs: 0,
			hiddenActionSvgs: 0,
		});
	});

	it("mounts a row when it comes near the screen", () => {
		document.documentElement.classList.add("tv-mode");
		const view = render(page());
		const sections = view.container.querySelectorAll(".browse-row");
		act(() => FakeIntersectionObserver.bringNear(sections[5]));
		expect(sections[5].querySelectorAll(".media-card[data-tv-focusable]")).toHaveLength(18);
		expect(sections[4].querySelector(".media-card[data-tv-focusable]")).toBeNull();
	});

	it("mounts the row below the one that has focus, so Down always has somewhere to go", () => {
		document.documentElement.classList.add("tv-mode");
		const view = render(page());
		const sections = view.container.querySelectorAll(".browse-row");
		expect(sections[3].querySelector(".media-card[data-tv-focusable]")).toBeNull();
		const lastMounted = sections[2].querySelector<HTMLElement>(".media-card");
		act(() => {
			if (lastMounted) fireEvent.focus(lastMounted);
		});
		expect(sections[3].querySelectorAll(".media-card[data-tv-focusable]")).toHaveLength(18);
	});

	it("keeps the card actions on desktop", () => {
		const view = render(page());
		const sections = view.container.querySelectorAll(".browse-row");
		for (const section of sections) act(() => FakeIntersectionObserver.bringNear(section));
		const result = counts(view.container);
		expect(result.cards).toBe(18 * 18);
		// Play, details, My List and the play hint on every card.
		expect(result.hiddenActionSvgs).toBe(18 * 18 * 4);
	});
});
