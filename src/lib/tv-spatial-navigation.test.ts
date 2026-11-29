// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
	announceTvPage,
	getActiveTvScope,
	getDirectionalScore,
	getTvFocusCandidates,
	installTvSpatialNavigation,
	moveTvFocus,
} from "./tv-spatial-navigation";

function rect(left: number, top: number, width: number, height: number): DOMRect {
	return {
		left,
		top,
		width,
		height,
		right: left + width,
		bottom: top + height,
		x: left,
		y: top,
		toJSON: () => ({}),
	} as DOMRect;
}

/** jsdom has no layout; place each element by hand. */
function place(element: Element, box: DOMRect) {
	(element as HTMLElement).getBoundingClientRect = () => box;
	(element as HTMLElement).getClientRects = () => [box] as unknown as DOMRectList;
}

function button(label: string, box: DOMRect, parent: Element = document.body) {
	const element = document.createElement("button");
	element.textContent = label;
	place(element, box);
	parent.appendChild(element);
	return element;
}

/** The app header, as Header.tsx marks it. */
function header({ tucked }: { tucked: boolean }) {
	const element = document.createElement("header");
	element.dataset.tvHeader = "";
	element.dataset.tvRow = "";
	if (tucked) element.dataset.tvLastResort = "true";
	document.body.appendChild(element);
	return element;
}

function section(parent: Element = document.body) {
	const element = document.createElement("section");
	parent.appendChild(element);
	return element;
}

function row(parent: Element = document.body) {
	const element = document.createElement("div");
	element.dataset.tvRow = "";
	parent.appendChild(element);
	return element;
}

const nextFrame = () => new Promise((resolve) => requestAnimationFrame(() => resolve(null)));

function press(key: string) {
	const event = new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true });
	(document.activeElement ?? document.body).dispatchEvent(event);
	return event;
}

let uninstall: (() => void) | null = null;

beforeEach(() => {
	document.body.innerHTML = "";
	document.documentElement.classList.add("tv-mode");
	place(document.body, rect(0, 0, 1920, 1080));
	uninstall = installTvSpatialNavigation();
});

afterEach(() => {
	uninstall?.();
	document.documentElement.classList.remove("tv-mode");
});

describe("getDirectionalScore", () => {
	const current = rect(0, 0, 100, 100);

	it("ignores candidates in the wrong direction", () => {
		expect(getDirectionalScore(current, rect(-200, 0, 100, 100), "right")).toBeNull();
	});

	it("prefers the next item in the same row over a nearer one in the row below", () => {
		const sameRowFar = getDirectionalScore(current, rect(400, 0, 100, 100), "right");
		const nextRowNear = getDirectionalScore(current, rect(120, 150, 100, 100), "right");
		expect(sameRowFar).not.toBeNull();
		expect(nextRowNear).not.toBeNull();
		expect(sameRowFar!).toBeLessThan(nextRowNear!);
	});

	it("doesn't go sideways to something well above or below the line", () => {
		// More than half the current element's height off the line.
		expect(getDirectionalScore(current, rect(400, -200, 100, 100), "right")).toBeNull();
		expect(getDirectionalScore(current, rect(-400, 160, 100, 100), "left")).toBeNull();
	});
});

describe("Left/Right at the end of a row", () => {
	it("does nothing on the last card of a row instead of jumping to the header", () => {
		// Home, scrolled down: the tucked header sits above, off screen.
		const menu = header({ tucked: true });
		button("Series", rect(420, -60, 90, 40), menu);
		button("Profile", rect(880, -60, 40, 40), menu);
		const shelf = row();
		const cards = [0, 1, 2].map((i) =>
			button(`card ${i}`, rect(40 + i * 140, 200, 120, 180), shelf),
		);
		const more = document.createElement("a");
		more.href = "/library/movies";
		more.className = "shelf-more-card";
		place(more, rect(460, 200, 120, 180));
		shelf.appendChild(more);
		// The next row: lower, and further to the right.
		button("next row", rect(600, 420, 120, 180));
		more.focus();

		// Handled, so Android's WebView doesn't move focus by its own rules.
		const right = press("ArrowRight");
		expect(right.defaultPrevented).toBe(true);
		expect(document.activeElement).toBe(more);

		cards[0].focus();
		expect(press("ArrowLeft").defaultPrevented).toBe(true);
		expect(document.activeElement).toBe(cards[0]);
	});

	it("doesn't jump from the right-most toolbar button up to the header", () => {
		// /iptv at the top of the page: the header isn't tucked.
		const menu = header({ tucked: false });
		button("My List", rect(560, 20, 80, 36), menu);
		button("Profile", rect(880, 20, 40, 40), menu);
		const search = document.createElement("input");
		place(search, rect(40, 180, 300, 40));
		document.body.appendChild(search);
		const favourites = button("My List filter", rect(700, 180, 120, 40));
		favourites.className = "filter-toggle";
		button("channel", rect(40, 260, 200, 120));
		favourites.focus();

		expect(press("ArrowRight").defaultPrevented).toBe(true);
		expect(document.activeElement).toBe(favourites);
		press("ArrowLeft");
		expect(document.activeElement).toBe(search);
	});

	it("still moves along the header itself", () => {
		const menu = header({ tucked: false });
		const home = button("Home", rect(200, 20, 80, 36), menu);
		const movies = button("Movies", rect(300, 20, 80, 36), menu);
		home.focus();

		press("ArrowRight");
		expect(document.activeElement).toBe(movies);
	});
});

describe("Up/Down between rows", () => {
	/**
	 * /library/movies on a 960×540 TV: the header, the hero's Play and More
	 * info, the toolbar's "All titles", a row of continue watching and one of
	 * new titles with its "See all".
	 */
	function moviesPage({ scrolledBy = 0 } = {}) {
		const y = (top: number) => top - scrolledBy;
		const menu = header({ tucked: false });
		const home = button("Home", rect(260, 20, 80, 36), menu);
		const movies = button("Movies", rect(357, 20, 75, 36), menu);
		movies.setAttribute("aria-current", "page");
		const hero = section();
		hero.id = "spotlight";
		const heroActions = row(hero);
		const play = button("Play now", rect(48, y(330), 122, 40), heroActions);
		play.dataset.tvEntry = "";
		const info = button("More info", rect(180, y(330), 120, 40), heroActions);
		const allTitles = button("All titles", rect(800, y(420), 112, 36));
		const continueRow = row(section());
		const continuing = [0, 1].map((i) =>
			button(`continue ${i}`, rect(48 + i * 262, y(500), 250, 140), continueRow),
		);
		const added = section();
		const seeAll = button("See all", rect(820, y(680), 92, 30), added);
		const addedRow = row(added);
		const newest = [0, 1, 2, 3].map((i) =>
			button(`new ${i}`, rect(48 + i * 141, y(720), 130, 195), addedRow),
		);
		return { home, movies, play, info, allTitles, continuing, seeAll, newest };
	}

	it("goes from the menu to the page's main control, not to a card far below", () => {
		const page = moviesPage();
		page.movies.focus();

		press("ArrowDown");
		expect(document.activeElement).toBe(page.play);

		// Even when More info was the hero's last stop.
		page.info.focus();
		page.home.focus();
		press("ArrowDown");
		expect(document.activeElement).toBe(page.play);
	});

	it("goes from the menu to the first control below it when the main one is off screen", () => {
		const page = moviesPage({ scrolledBy: 450 });
		page.movies.focus();

		press("ArrowDown");
		expect(document.activeElement).toBe(page.continuing[0]);
	});

	it("still moves within the header, into its open menus", () => {
		const page = moviesPage();
		const menu = page.movies.closest("header") as HTMLElement;
		const profile = button("Profile", rect(880, 20, 40, 40), menu);
		const settings = button("Settings", rect(800, 70, 120, 32), menu);
		profile.focus();

		press("ArrowDown");
		expect(document.activeElement).toBe(settings);
	});

	it("never skips a row with controls between", () => {
		const page = moviesPage();
		page.play.focus();

		press("ArrowDown"); // the toolbar, though the continue row lines up
		expect(document.activeElement).toBe(page.allTitles);
		press("ArrowDown");
		expect(page.continuing).toContain(document.activeElement);
		press("ArrowDown"); // the next row's cards, past its own "See all"
		expect(page.newest).toContain(document.activeElement);

		press("ArrowUp");
		expect(page.continuing).toContain(document.activeElement);
		press("ArrowUp");
		expect(document.activeElement).toBe(page.allTitles);
	});

	it("goes up from a row's cards to the row above, not to the row's own See all", () => {
		const page = moviesPage();
		page.newest[0].focus();

		press("ArrowUp");
		expect(document.activeElement).toBe(page.continuing[0]);
	});

	it("goes down from a wide search field to the first filter, not the one in the middle", () => {
		const field = document.createElement("input");
		field.type = "search";
		place(field, rect(48, 120, 864, 48));
		document.body.appendChild(field);
		const filters = ["All", "Movies", "Series", "Channels", "People"].map((label, i) =>
			button(label, rect(48 + i * 110, 190, 100, 32)),
		);
		const results = section();
		[0, 1, 2, 3, 4, 5].map((i) =>
			button(`result ${i}`, rect(48 + i * 141, 260, 130, 195), results),
		);
		field.focus();

		press("ArrowDown");
		expect(document.activeElement).toBe(filters[0]);
	});
});

describe("moveTvFocus", () => {
	it("moves along a row and down to the next one", () => {
		const a = button("a", rect(0, 0, 100, 100));
		const b = button("b", rect(150, 0, 100, 100));
		const c = button("c", rect(0, 150, 100, 100));
		a.focus();

		expect(press("ArrowRight").defaultPrevented).toBe(true);
		expect(document.activeElement).toBe(b);
		press("ArrowLeft");
		press("ArrowDown");
		expect(document.activeElement).toBe(c);
	});

	it("reaches plain controls without any TV markup", () => {
		const input = document.createElement("input");
		place(input, rect(0, 0, 300, 40));
		document.body.appendChild(input);
		const submit = button("Sign in", rect(0, 80, 300, 40));
		input.focus();

		// Left/Right stay in the field; Down leaves it.
		press("ArrowRight");
		expect(document.activeElement).toBe(input);
		press("ArrowDown");
		expect(document.activeElement).toBe(submit);
	});

	it("skips disabled, hidden and opted-out elements", () => {
		const start = button("start", rect(0, 0, 100, 100));
		const disabled = button("disabled", rect(150, 0, 100, 100));
		disabled.disabled = true;
		const skipped = button("skipped", rect(300, 0, 100, 100));
		skipped.dataset.tvSkip = "";
		const hidden = button("hidden", rect(450, 0, 0, 0));
		const target = button("target", rect(600, 0, 100, 100));

		expect(getTvFocusCandidates()).toEqual([start, target]);
		start.focus();
		moveTvFocus("right");
		expect(document.activeElement).toBe(target);
		expect(hidden).not.toBe(document.activeElement);
	});

	it("stays inside an open dialog", () => {
		const behind = button("behind", rect(0, 0, 100, 100));
		const dialog = document.createElement("div");
		dialog.setAttribute("aria-modal", "true");
		place(dialog, rect(0, 0, 1920, 1080));
		document.body.appendChild(dialog);
		const play = button("play", rect(200, 300, 100, 50), dialog);
		const more = button("more", rect(200, 400, 100, 50), dialog);

		expect(getActiveTvScope()).toBe(dialog);
		play.focus();
		press("ArrowUp");
		expect(document.activeElement).toBe(play); // nothing above inside the dialog
		press("ArrowDown");
		expect(document.activeElement).toBe(more);
		press("ArrowLeft");
		expect(document.activeElement).not.toBe(behind);
	});

	it("starts on a dialog's preferred control when focus is outside it", () => {
		const card = button("card", rect(0, 0, 100, 100));
		const dialog = document.createElement("div");
		dialog.setAttribute("aria-modal", "true");
		place(dialog, rect(0, 0, 1920, 1080));
		document.body.appendChild(dialog);
		button("close", rect(1800, 20, 50, 50), dialog);
		const play = button("play", rect(200, 600, 100, 50), dialog);
		play.dataset.tvAutofocus = "";
		card.focus();

		press("ArrowDown");
		expect(document.activeElement).toBe(play);
	});

	it("leaves the arrows to a layer that handles them itself", () => {
		const player = document.createElement("div");
		player.setAttribute("aria-modal", "true");
		player.dataset.tvArrows = "manual";
		place(player, rect(0, 0, 1920, 1080));
		document.body.appendChild(player);
		const pause = button("pause", rect(0, 900, 50, 50), player);
		button("next", rect(100, 900, 50, 50), player);
		pause.focus();

		expect(press("ArrowRight").defaultPrevented).toBe(false);
		expect(document.activeElement).toBe(pause);
	});

	it("does nothing outside TV mode", () => {
		document.documentElement.classList.remove("tv-mode");
		const a = button("a", rect(0, 0, 100, 100));
		button("b", rect(150, 0, 100, 100));
		a.focus();

		expect(press("ArrowRight").defaultPrevented).toBe(false);
		expect(document.activeElement).toBe(a);
	});

	it("returns to the card last focused in a row when coming back to it", () => {
		const makeRow = (top: number) => {
			const row = document.createElement("div");
			row.dataset.tvRow = "";
			document.body.appendChild(row);
			return [0, 1, 2, 3].map((i) => button(`r${top}-${i}`, rect(i * 150, top, 100, 100), row));
		};
		const first = makeRow(0);
		const second = makeRow(200);

		first[0].focus();
		press("ArrowRight");
		press("ArrowRight");
		press("ArrowRight");
		expect(document.activeElement).toBe(first[3]);

		press("ArrowDown"); // the card below
		expect(document.activeElement).toBe(second[3]);
		press("ArrowLeft");
		press("ArrowLeft");
		press("ArrowLeft");
		expect(document.activeElement).toBe(second[0]);

		press("ArrowUp"); // back to where the first row was left
		expect(document.activeElement).toBe(first[3]);
	});

	it("enters a row for the first time on the control it names as its main one", () => {
		const menu = document.createElement("div");
		menu.dataset.tvRow = "";
		document.body.appendChild(menu);
		button("brand", rect(0, 0, 100, 50), menu);
		const current = button("live", rect(600, 0, 100, 50), menu);
		current.setAttribute("aria-current", "page");
		const hero = document.createElement("div");
		hero.dataset.tvRow = "";
		document.body.appendChild(hero);
		const play = button("play", rect(0, 300, 200, 60), hero);
		play.dataset.tvEntry = "";
		const info = button("info", rect(600, 300, 200, 60), hero);

		current.focus();
		press("ArrowDown"); // "info" sits right below, but Play is the hero's main control
		expect(document.activeElement).toBe(play);
		press("ArrowRight");
		expect(document.activeElement).toBe(info);
		press("ArrowUp"); // into the menu: its current page, not the nearer brand
		expect(document.activeElement).toBe(current);
	});

	it("starts on the page's main control, not on whatever sits top left", () => {
		button("search", rect(800, 0, 50, 50));
		const current = button("movies", rect(300, 10, 100, 40));
		current.setAttribute("aria-current", "page");
		const play = button("play", rect(0, 300, 200, 60));
		play.dataset.tvEntry = "";

		press("ArrowDown");
		expect(document.activeElement).toBe(play);

		play.remove();
		(document.activeElement as HTMLElement | null)?.blur();
		press("ArrowDown"); // no main control: the menu's current page
		expect(document.activeElement).toBe(current);
	});

	it("only stops in a last-resort area when nothing else lies that way", () => {
		const header = document.createElement("header");
		header.dataset.tvLastResort = "true";
		document.body.appendChild(header);
		// Straight above, so it would win on geometry alone.
		const menu = button("menu", rect(0, 300, 100, 50), header);
		const above = button("above", rect(600, 100, 100, 100));
		const below = button("below", rect(0, 400, 100, 100));

		below.focus();
		press("ArrowUp");
		expect(document.activeElement).toBe(above);

		above.remove();
		below.focus();
		press("ArrowUp"); // nothing else above: now the header
		expect(document.activeElement).toBe(menu);
	});
});

describe("a layer whose preferred control comes later", () => {
	function openLoadingPlayer() {
		button("Hero", rect(100, 600, 200, 60));
		(document.body.lastElementChild as HTMLElement).focus();
		const dialog = document.createElement("div");
		dialog.setAttribute("aria-modal", "true");
		place(dialog, rect(0, 0, 1920, 1080));
		document.body.appendChild(dialog);
		const close = button("Close", rect(1800, 40, 60, 60), dialog);
		return { dialog, close };
	}

	function addPlay(dialog: Element) {
		const play = button("Play", rect(80, 980, 60, 60), dialog);
		play.setAttribute("data-tv-autofocus", "");
		return play;
	}

	it("moves from the stand-in to it once it appears", async () => {
		const { dialog, close } = openLoadingPlayer();
		await nextFrame();
		expect(document.activeElement).toBe(close);

		const play = addPlay(dialog);
		await nextFrame();
		expect(document.activeElement).toBe(play);
	});

	it("also when the stand-in is replaced along with the view it was in", async () => {
		const { dialog, close } = openLoadingPlayer();
		await nextFrame();
		expect(document.activeElement).toBe(close);

		close.remove();
		const play = addPlay(dialog);
		button("Close", rect(1800, 40, 60, 60), dialog);
		await nextFrame();
		expect(document.activeElement).toBe(play);
	});

	it("leaves focus where the viewer moved it in the meantime", async () => {
		const { dialog } = openLoadingPlayer();
		await nextFrame();
		const other = button("Subtitles", rect(1700, 980, 60, 60), dialog);
		other.focus();

		addPlay(dialog);
		await nextFrame();
		expect(document.activeElement).toBe(other);
	});
});

describe("closing a layer", () => {
	afterEach(() => {
		Object.defineProperty(window, "scrollY", { value: 0, configurable: true });
	});

	/** /library/movies scrolled down to "Top rated", the hero far above. */
	function scrolledPage() {
		Object.defineProperty(window, "scrollY", { value: 1200, configurable: true });
		const scrollTo = vi.fn();
		window.scrollTo = scrollTo as unknown as typeof window.scrollTo;
		const heroPlay = button("Play now", rect(48, -870, 122, 40), row(section()));
		heroPlay.dataset.tvEntry = "";
		const rated = row(section());
		const cards = [0, 1, 2].map((i) =>
			button(`rated ${i}`, rect(48 + i * 141, 300, 130, 195), rated),
		);
		return { scrollTo, cards };
	}

	/** A layer that puts focus into itself as it opens, as the details do. */
	function openLayer() {
		const layer = document.createElement("div");
		layer.setAttribute("aria-modal", "true");
		place(layer, rect(0, 0, 960, 540));
		document.body.appendChild(layer);
		const play = button("Play", rect(48, 300, 120, 40), layer);
		play.dataset.tvAutofocus = "";
		play.focus();
		return layer;
	}

	it("returns to the card it was opened from, also when it focused itself", async () => {
		const { scrollTo, cards } = scrolledPage();
		cards[1].focus();
		await nextFrame();

		const details = openLayer();
		await nextFrame();
		details.remove(); // Back
		await nextFrame();

		expect(document.activeElement).toBe(cards[1]);
		expect(scrollTo).not.toHaveBeenCalled();
	});

	it("returns to the card when one layer replaced another (details → player)", async () => {
		const { cards } = scrolledPage();
		cards[2].focus();
		await nextFrame();

		const details = openLayer();
		await nextFrame();
		details.remove();
		const player = openLayer();
		await nextFrame();
		player.remove();
		await nextFrame();

		expect(document.activeElement).toBe(cards[2]);
	});
});

describe("a page that just arrived", () => {
	afterEach(() => {
		Object.defineProperty(window, "scrollY", { value: 0, configurable: true });
	});

	function menu() {
		const element = header({ tucked: false });
		const home = button("Home", rect(260, 20, 80, 36), element);
		home.setAttribute("aria-current", "page");
		return home;
	}

	it("gets focus on its main control after a cold start, once that has loaded", async () => {
		const home = menu();
		await nextFrame();
		// The hero is still loading: the menu's current page stands in.
		expect(document.activeElement).toBe(home);

		const play = button("Play now", rect(48, 330, 122, 40), section());
		play.dataset.tvEntry = "";
		await nextFrame();
		expect(document.activeElement).toBe(play);
	});

	it("stands in with the menu's current page, not the logo that links home", async () => {
		const element = header({ tucked: false });
		const logo = button("Aurora", rect(65, 31, 96, 35), element);
		logo.setAttribute("aria-current", "page");
		const nav = document.createElement("nav");
		nav.className = "header-nav";
		element.appendChild(nav);
		const home = button("Home", rect(283, 31, 66, 35), nav);
		home.setAttribute("aria-current", "page");
		await nextFrame();
		expect(document.activeElement).toBe(home);
	});

	it("keeps waiting when the page is announced again after the stand-in took focus", async () => {
		const home = menu();
		await nextFrame();
		expect(document.activeElement).toBe(home);

		announceTvPage();
		await nextFrame();
		const play = button("Play now", rect(48, 330, 122, 40), section());
		play.dataset.tvEntry = "";
		await nextFrame();
		expect(document.activeElement).toBe(play);
	});

	it("still moves to the main control when it takes a TV ten seconds to load", async () => {
		const now = vi.spyOn(performance, "now");
		try {
			now.mockReturnValue(1_000);
			const home = menu();
			await nextFrame();
			expect(document.activeElement).toBe(home);

			now.mockReturnValue(13_000);
			const play = button("Play now", rect(48, 330, 122, 40), section());
			play.dataset.tvEntry = "";
			await nextFrame();
			expect(document.activeElement).toBe(play);
		} finally {
			now.mockRestore();
		}
	});

	it("leaves focus where the viewer has moved it meanwhile", async () => {
		const home = menu();
		const movies = button("Movies", rect(357, 20, 75, 36), home.parentElement as HTMLElement);
		await nextFrame();
		movies.focus();

		const play = button("Play now", rect(48, 330, 122, 40), section());
		play.dataset.tvEntry = "";
		await nextFrame();
		expect(document.activeElement).toBe(movies);
	});

	it("doesn't take focus from a text field or an open dialog", async () => {
		const field = document.createElement("input");
		place(field, rect(48, 120, 600, 48));
		document.body.appendChild(field);
		field.focus();
		menu();
		await nextFrame();
		expect(document.activeElement).toBe(field);

		field.remove();
		const dialog = document.createElement("div");
		dialog.setAttribute("aria-modal", "true");
		place(dialog, rect(0, 0, 960, 540));
		document.body.appendChild(dialog);
		const close = button("Close", rect(880, 20, 40, 40), dialog);
		announceTvPage();
		await nextFrame();
		expect(document.activeElement).toBe(close);
	});

	it("keeps the place Back restored: the first control on screen, not the hero far above", async () => {
		await nextFrame();
		menu();
		const scrollTo = vi.fn();
		window.scrollTo = scrollTo as unknown as typeof window.scrollTo;
		Object.defineProperty(window, "scrollY", { value: 900, configurable: true });
		const play = button("Play now", rect(48, -570, 122, 40), section());
		play.dataset.tvEntry = "";
		const rated = row(section());
		const cards = [0, 1, 2].map((i) =>
			button(`rated ${i}`, rect(48 + i * 141, 160, 130, 195), rated),
		);
		(document.activeElement as HTMLElement | null)?.blur();

		announceTvPage(); // Back rendered the page again
		await nextFrame();
		expect(document.activeElement).toBe(cards[0]);
		expect(scrollTo).not.toHaveBeenCalled();
	});
});

describe("on-screen keyboard", () => {
	function field(box: DOMRect, parent: Element = document.body) {
		const input = document.createElement("input");
		input.type = "search";
		place(input, box);
		parent.appendChild(input);
		return input;
	}

	it("keeps it closed on a field reached with the remote until OK is pressed", () => {
		const above = button("above", rect(0, 0, 100, 50));
		const search = field(rect(0, 100, 300, 50));
		above.focus();

		press("ArrowDown");
		expect(document.activeElement).toBe(search);
		expect(search.readOnly).toBe(true);

		const ok = press("Enter");
		expect(ok.defaultPrevented).toBe(true);
		expect(document.activeElement).toBe(search);
		expect(search.readOnly).toBe(false);
	});

	it("moves on with Left/Right from a quiet field and makes it editable again", () => {
		const search = field(rect(0, 100, 300, 50));
		const next = button("next", rect(400, 100, 100, 50));
		search.focus();

		expect(press("ArrowRight").defaultPrevented).toBe(true);
		expect(document.activeElement).toBe(next);
		expect(search.readOnly).toBe(false);
	});

	it("leaves fields that are read-only of their own alone", () => {
		const fixed = field(rect(0, 100, 300, 50));
		fixed.readOnly = true;
		fixed.focus();
		button("elsewhere", rect(0, 300, 100, 50)).focus();

		expect(fixed.readOnly).toBe(true);
		expect(fixed.hasAttribute("data-tv-keyboard-held")).toBe(false);
	});

	it("opens it straight away where a field asks for that, and outside TV mode", () => {
		const wrapper = document.createElement("div");
		wrapper.dataset.tvKeyboard = "open";
		document.body.appendChild(wrapper);
		const panelSearch = field(rect(0, 0, 300, 50), wrapper);
		panelSearch.focus();
		expect(panelSearch.readOnly).toBe(false);

		document.documentElement.classList.remove("tv-mode");
		const plain = field(rect(0, 100, 300, 50));
		plain.focus();
		expect(plain.readOnly).toBe(false);
	});
});

describe("keys with nowhere to go", () => {
	it("scrolls a long page instead of letting the WebView move focus", () => {
		const scrollBy = vi.fn();
		const original = window.scrollBy;
		window.scrollBy = scrollBy as typeof window.scrollBy;
		try {
			const only = button("Only", rect(40, 100, 200, 40));
			only.focus();
			const down = press("ArrowDown");
			expect(down.defaultPrevented).toBe(true);
			expect(document.activeElement).toBe(only);
			expect(scrollBy).toHaveBeenCalledWith(expect.objectContaining({ top: expect.any(Number) }));
		} finally {
			window.scrollBy = original;
		}
	});
});

describe("a page without a main control", () => {
	it("starts on its own first control, not on the header's search button", async () => {
		const element = header({ tucked: false });
		button("Open search", rect(798, 28, 40, 40), element);
		const language = button("Language", rect(164, 255, 150, 30), section());
		await nextFrame();
		expect(document.activeElement).toBe(language);
	});
});
