// @vitest-environment jsdom
import { act, cleanup, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { useTvResultsFocus } from "./useTvResultsFocus";

function element<K extends keyof HTMLElementTagNameMap>(tag: K, parent: Element = document.body) {
	const node = document.createElement(tag);
	parent.appendChild(node);
	return node;
}

/** /search?q=…: the header with its search button, the page's field, the results. */
function searchPage() {
	const header = element("header");
	header.dataset.tvHeader = "";
	const openSearch = element("button", header);
	const field = element("input");
	const results = element("main");
	const topPlay = element("button", results);
	topPlay.dataset.tvEntry = "";
	const card = element("div", results);
	card.tabIndex = 0;
	return { openSearch, field, topPlay, card };
}

function renderResultsFocus(
	page: ReturnType<typeof searchPage>,
	initial: { query: string; ready: boolean },
) {
	return renderHook(
		({ query, ready }) =>
			useTvResultsFocus({
				query,
				ready,
				field: { current: page.field },
				findTarget: () => page.topPlay,
			}),
		{ initialProps: initial },
	);
}

beforeEach(() => {
	document.body.innerHTML = "";
	localStorage.setItem("aurora-tv-mode", "1");
	document.documentElement.classList.add("tv-mode");
});

afterEach(() => {
	cleanup();
	document.documentElement.classList.remove("tv-mode");
	localStorage.clear();
});

describe("useTvResultsFocus", () => {
	it("moves from the header's search to the top result once the results are in", () => {
		const page = searchPage();
		page.openSearch.focus();
		const hook = renderResultsFocus(page, { query: "alien", ready: false });
		expect(document.activeElement).toBe(page.openSearch);

		hook.rerender({ query: "alien", ready: true });
		expect(document.activeElement).toBe(page.topPlay);

		// Once per query: going back up to the header stays there.
		page.openSearch.focus();
		hook.rerender({ query: "alien", ready: true });
		expect(document.activeElement).toBe(page.openSearch);
	});

	it("waits while the field is typed in, and goes to the results on Enter", () => {
		const page = searchPage();
		page.field.focus();
		const hook = renderResultsFocus(page, { query: "alien", ready: true });
		expect(document.activeElement).toBe(page.field);

		act(() => hook.result.current());
		expect(document.activeElement).toBe(page.topPlay);
	});

	it("leaves focus in the results when the viewer is already there", () => {
		const page = searchPage();
		const hook = renderResultsFocus(page, { query: "alien", ready: false });
		page.card.focus();

		hook.rerender({ query: "alien", ready: true });
		expect(document.activeElement).toBe(page.card);
	});

	it("does nothing outside TV mode", () => {
		localStorage.setItem("aurora-tv-mode", "0");
		document.documentElement.classList.remove("tv-mode");
		const page = searchPage();
		page.openSearch.focus();
		const hook = renderResultsFocus(page, { query: "alien", ready: false });

		hook.rerender({ query: "alien", ready: true });
		expect(document.activeElement).toBe(page.openSearch);
	});
});
