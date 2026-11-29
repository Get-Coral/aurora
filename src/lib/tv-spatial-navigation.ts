/**
 * D-pad navigation for TV mode: the arrow keys move focus to the nearest
 * control in that direction, the way a remote expects.
 *
 * - Every native control takes part (buttons, links, fields, anything with a
 *   tabindex), so new screens work without marking each element. An element
 *   that should be skipped gets `data-tv-skip`.
 * - Only the top-most open layer is navigable: a dialog (`aria-modal="true"`)
 *   or `[data-tv-scope]`. Focus can't wander to the page behind it.
 * - When a layer opens, focus moves into it (`data-tv-autofocus` wins); when
 *   it closes, focus returns to where it was before, also when the layer
 *   moved focus into itself before this module saw it open.
 * - A page that just arrived (`announceTvPage`: a cold start, a navigation,
 *   Back) gets focus on its main control, unless something (a text field, a
 *   dialog) already has it, so the first key press already moves.
 * - A layer with `data-tv-arrows="manual"` (the player) handles the arrow
 *   keys itself; it can call `moveTvFocus` for its own controls.
 * - Left/Right stay on their line: they don't leave a `data-tv-row` or reach
 *   something well above or below, and never go up into the header
 *   (`data-tv-header`). At the end of a row the key does nothing.
 * - Up/Down go to the next row: never past a section (`section`, `header`,
 *   `data-tv-section`) with controls between. Down from the header goes to
 *   the page's main control (`data-tv-entry`) when it's on screen, else the
 *   first control below the header.
 */

export type TvDirection = "left" | "right" | "up" | "down";

const FOCUSABLE_SELECTOR = [
	"button",
	"a[href]",
	'input:not([type="hidden"])',
	"select",
	"textarea",
	'[tabindex]:not([tabindex="-1"])',
	'[data-tv-focusable="true"]',
].join(",");

const SCOPE_SELECTOR = '[aria-modal="true"], [data-tv-scope]';
const AUTOFOCUS_SELECTOR = "[data-tv-autofocus]";

function isTvModeActive() {
	return document.documentElement.classList.contains("tv-mode");
}

function isEditableElement(element: Element | null) {
	if (!(element instanceof HTMLElement)) return false;

	const tagName = element.tagName.toLowerCase();
	return (
		tagName === "input" ||
		tagName === "textarea" ||
		tagName === "select" ||
		element.isContentEditable
	);
}

function isVisibleElement(element: HTMLElement) {
	const rect = element.getBoundingClientRect();
	if (rect.width <= 0 || rect.height <= 0) return false;
	const style = window.getComputedStyle(element);
	return style.visibility !== "hidden" && style.display !== "none";
}

function isNavigable(element: HTMLElement) {
	if (element.matches(":disabled")) return false;
	if (element.closest('[inert], [aria-hidden="true"], [data-tv-skip]')) return false;
	return isVisibleElement(element);
}

/** The layer that owns the remote: the last open dialog, or the page. */
export function getActiveTvScope(): HTMLElement | null {
	const scopes = Array.from(document.querySelectorAll<HTMLElement>(SCOPE_SELECTOR)).filter(
		(scope) => !scope.closest("[inert]") && isVisibleElement(scope),
	);
	return scopes.at(-1) ?? null;
}

export function getTvFocusCandidates(scope: ParentNode = document): HTMLElement[] {
	return Array.from(scope.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)).filter(isNavigable);
}

/**
 * Lower is better; null when the candidate isn't in that direction at all.
 *
 * Candidates that line up with the current element (overlap on the other
 * axis) always beat ones that don't, so Right moves along a row of cards
 * instead of jumping to a nearer card in the row below. Among those, the edge
 * gap counts most and the off-axis distance breaks ties: from the start edge
 * for a candidate that fits within the current element's span (Down from a
 * wide search field lands on the first filter, not the middle one), else
 * from centre to centre.
 *
 * Left/Right don't reach something that is off the line by more than half
 * the current element's height: at the end of a row the key does nothing.
 */
export function getDirectionalScore(
	currentRect: DOMRect,
	candidateRect: DOMRect,
	direction: TvDirection,
): number | null {
	const currentCenterX = currentRect.left + currentRect.width / 2;
	const currentCenterY = currentRect.top + currentRect.height / 2;
	const candidateCenterX = candidateRect.left + candidateRect.width / 2;
	const candidateCenterY = candidateRect.top + candidateRect.height / 2;
	const deltaX = candidateCenterX - currentCenterX;
	const deltaY = candidateCenterY - currentCenterY;

	if (direction === "right" && deltaX <= 8) return null;
	if (direction === "left" && deltaX >= -8) return null;
	if (direction === "down" && deltaY <= 8) return null;
	if (direction === "up" && deltaY >= -8) return null;

	const horizontal = direction === "left" || direction === "right";
	const gap =
		direction === "right"
			? candidateRect.left - currentRect.right
			: direction === "left"
				? currentRect.left - candidateRect.right
				: direction === "down"
					? candidateRect.top - currentRect.bottom
					: currentRect.top - candidateRect.bottom;
	const overlap = horizontal
		? Math.min(currentRect.bottom, candidateRect.bottom) -
			Math.max(currentRect.top, candidateRect.top)
		: Math.min(currentRect.right, candidateRect.right) -
			Math.max(currentRect.left, candidateRect.left);
	if (horizontal && overlap <= 0 && -overlap > currentRect.height / 2) return null;

	const within = horizontal
		? candidateRect.top >= currentRect.top && candidateRect.bottom <= currentRect.bottom
		: candidateRect.left >= currentRect.left && candidateRect.right <= currentRect.right;
	const offAxis = within
		? horizontal
			? candidateRect.top - currentRect.top
			: candidateRect.left - currentRect.left
		: horizontal
			? Math.abs(deltaY)
			: Math.abs(deltaX);

	return (overlap > 0 ? 0 : 1_000_000) + Math.max(0, gap) * 10 + offAxis;
}

/** Focuses `element` the way the remote does, scrolling it (and its row) into view. */
export function focusTvElement(element: HTMLElement) {
	focusElement(element);
}

/** Whether `element` sits in the app's header (`data-tv-header`). */
export function isInTvHeader(element: Element) {
	return element.closest(HEADER_SELECTOR) != null;
}

function focusElement(element: HTMLElement) {
	element.focus({ preventScroll: true });
	// "nearest" keeps the page still when the element is already on screen and
	// also scrolls horizontal rows; scroll-padding keeps it clear of the header.
	element.scrollIntoView?.({ block: "nearest", inline: "nearest" });
	// For a card in a row, bring the whole section into view so its title
	// isn't left under the header.
	const row = element.closest(ROW_SELECTOR);
	const section = row?.closest("section") ?? row;
	section?.scrollIntoView?.({ block: "nearest", inline: "nearest" });
	// Something on the first screen of the page (the menu, the hero's
	// buttons) brings the page back to its top, with the menu showing.
	const top = element.getBoundingClientRect().top + window.scrollY;
	if (window.scrollY > 0 && (element.closest(".app-header") || top < window.innerHeight * 0.75)) {
		window.scrollTo?.({ top: 0 });
	}
}

function getInitialTarget(scope: HTMLElement | null) {
	const root: ParentNode = scope ?? document;
	const preferred = Array.from(root.querySelectorAll<HTMLElement>(AUTOFOCUS_SELECTOR)).find(
		isNavigable,
	);
	if (preferred) return preferred;

	// Then the page's main control (the hero's Play), then the menu's current
	// page, and only then whatever sits top left.
	const candidates = getTvFocusCandidates(root);
	// The menu's current page, not the logo, which links home and counts as
	// current there too.
	const main =
		candidates.find((element) => element.matches("[data-tv-entry]")) ??
		candidates.find((element) => element.matches('.header-nav [aria-current="page"]')) ??
		candidates.find((element) => element.matches('[aria-current="page"]'));
	if (main) return main;

	// A page with neither (Settings, a "See all" grid) starts on its own first
	// control, not on the search button at the top of the header.
	const byPosition = candidates.map((element) => ({
		element,
		rect: element.getBoundingClientRect(),
	}));
	return (
		firstInReadingOrder(byPosition.filter(({ element }) => !element.closest(CHROME_SELECTOR))) ??
		firstInReadingOrder(byPosition)
	);
}

/**
 * Where focus goes on a page that just arrived. Back to a page that was
 * scrolled down (the router restores its scroll), the first control on screen
 * keeps it where it was; otherwise the page's preferred control. `final` is
 * false for a stand-in (the menu's current page while the hero loads).
 */
function getPageTarget(): { element: HTMLElement; final: boolean } | null {
	if (window.scrollY > PAGE_TOP) {
		const header = document.querySelector(HEADER_SELECTOR);
		const headerBottom = Math.max(0, header?.getBoundingClientRect().bottom ?? 0);
		const onScreen = getTvFocusCandidates()
			.filter((element) => !element.closest(CHROME_SELECTOR))
			.map((element) => ({ element, rect: element.getBoundingClientRect() }))
			.filter(
				({ rect }) =>
					rect.top >= headerBottom - 1 &&
					rect.top < window.innerHeight &&
					rect.right > 0 &&
					rect.left < window.innerWidth,
			);
		const first = firstInReadingOrder(onScreen);
		if (first) return { element: first, final: true };
	}
	const element = getInitialTarget(null);
	if (!element) return null;
	return { element, final: element.matches(`${AUTOFOCUS_SELECTOR}, [data-tv-entry]`) };
}

/** Scrolled less than this, a page counts as at its top (the header's tuck point). */
const PAGE_TOP = 48;
/** How long after a page arrives its main control may still take focus. */
const PAGE_SETTLE_MS = 5000;
/**
 * How long a stand-in may wait for the main control. A cold start on a TV
 * can take ten seconds before the hero's Play shows; the stand-in only gives
 * way as long as the viewer hasn't moved focus.
 */
const STAND_IN_WAIT_MS = 30_000;
const PAGE_EVENT = "aurora:tv-page";

/**
 * Tells the remote a new page is showing (call it once a route rendered):
 * if nothing has focus, its main control gets it, as soon as it's there.
 */
export function announceTvPage() {
	window.dispatchEvent(new Event(PAGE_EVENT));
}

/** Puts focus on the layer's preferred control. Returns whether it did. */
export function focusTvScope(scope: HTMLElement | null = getActiveTvScope()) {
	const target = getInitialTarget(scope);
	if (!target) return false;
	focusElement(target);
	return true;
}

/**
 * Moves focus one step in `direction` within `scope` (default: the active
 * layer). Returns whether focus moved, so callers know if the key was used.
 */
export function moveTvFocus(
	direction: TvDirection,
	scope: HTMLElement | null = getActiveTvScope(),
) {
	const root: ParentNode = scope ?? document;
	const active = document.activeElement instanceof HTMLElement ? document.activeElement : null;
	const candidates = getTvFocusCandidates(root);
	if (!candidates.length) return false;

	if (!active || active === document.body || !candidates.includes(active)) {
		return focusTvScope(scope);
	}

	const currentRect = active.getBoundingClientRect();
	const horizontal = direction === "left" || direction === "right";
	const row = active.closest(ROW_SELECTOR);
	let scored: Scored[] = [];
	for (const element of candidates) {
		if (element === active) continue;
		const rect = element.getBoundingClientRect();
		let score = getDirectionalScore(currentRect, rect, direction);
		if (score == null) continue;
		const chrome: Element | null = element.closest(CHROME_SELECTOR);
		if (horizontal) {
			// Left/Right never go up into the header from the page, and don't
			// leave a row for something beside it that isn't on its line: at
			// the end of a row the key does nothing.
			if (chrome && !chrome.contains(active)) continue;
			if (row && !row.contains(element) && !overlapsVertically(currentRect, rect)) continue;
		}
		// A last-resort area (the tucked-away header) is only a stop when
		// nothing else lies in that direction.
		if (element.closest(LAST_RESORT_SELECTOR)) score += LAST_RESORT_PENALTY;
		scored.push({ element, rect, score, chrome: chrome != null });
	}
	if (!horizontal) scored = withoutSkippedRows(active, currentRect, scored, direction);

	let best: Scored | null = null;
	for (const entry of scored) if (!best || entry.score < best.score) best = entry;
	if (!best) return false;

	// Leaving the header downward lands on the page's main control, or the
	// first control under the header, not on whatever lines up with the menu.
	const header = direction === "down" ? active.closest(HEADER_SELECTOR) : null;
	if (header && !header.contains(best.element)) {
		const pageTarget = getPageEntry(scored, header.getBoundingClientRect().bottom);
		if (pageTarget) {
			focusElement(pageTarget);
			return true;
		}
	}

	focusElement(rememberedInRow(best.element, active) ?? best.element);
	return true;
}

interface Scored {
	element: HTMLElement;
	rect: DOMRect;
	score: number;
	/** In the header or a last-resort area: not a row of the page. */
	chrome: boolean;
}

/** Sections of a page: Up/Down don't pass one with controls in it. */
const SECTION_SELECTOR = "section, header, [data-tv-section]";

function sectionOf(element: Element) {
	return element.closest(SECTION_SELECTOR) ?? element;
}

/**
 * Up/Down go to the next row. A candidate that lines up with the current
 * element still loses to a nearer one if reaching it would pass over another
 * section's controls entirely (the hero's buttons, a toolbar, a whole row
 * of cards). Controls of the current section or the target's own (a row's
 * "See all" above its cards) don't count, nor does the header. The nearest
 * candidate never passes anything, so one always remains.
 */
function withoutSkippedRows(
	active: HTMLElement,
	currentRect: DOMRect,
	scored: Scored[],
	direction: TvDirection,
) {
	const fromSection = sectionOf(active);
	const sections = new Map(scored.map((entry) => [entry, sectionOf(entry.element)]));
	const between = (other: Scored, target: Scored) =>
		direction === "down"
			? other.rect.top >= currentRect.bottom - 1 && other.rect.bottom <= target.rect.top + 1
			: other.rect.bottom <= currentRect.top + 1 && other.rect.top >= target.rect.bottom - 1;

	return scored.filter((target) => {
		const targetSection = sections.get(target);
		return !scored.some((other) => {
			if (other === target || other.chrome) return false;
			const section = sections.get(other);
			if (section === targetSection || section === fromSection) return false;
			return between(other, target);
		});
	});
}

/**
 * Where Down from the header goes: the page's main control when it's on
 * screen, else the first control below the header (top-most, then
 * left-most).
 */
function getPageEntry(scored: Scored[], headerBottom: number) {
	const onScreen = scored.filter(
		({ rect, chrome }) =>
			!chrome &&
			rect.bottom > headerBottom &&
			rect.top < window.innerHeight &&
			rect.right > 0 &&
			rect.left < window.innerWidth,
	);
	const entry = onScreen.find(({ element }) => element.matches("[data-tv-entry]"));
	if (entry) return entry.element;
	return firstInReadingOrder(onScreen.filter(({ rect }) => rect.top >= headerBottom - 1));
}

/** The top-most element, then the left-most among those on its line. */
/** Scrolls the layer (or the page) a step when focus has nowhere to go. */
function scrollAlong(direction: "up" | "down", scope: HTMLElement | null) {
	const step = Math.round(window.innerHeight * 0.4) * (direction === "down" ? 1 : -1);
	let scroller: Element | null =
		document.activeElement instanceof HTMLElement ? document.activeElement : scope;
	while (scroller && scroller !== document.body) {
		const style = window.getComputedStyle(scroller);
		if (/(auto|scroll)/.test(style.overflowY) && scroller.scrollHeight > scroller.clientHeight)
			break;
		scroller = scroller.parentElement;
	}
	if (scroller && scroller !== document.body)
		scroller.scrollBy?.({ top: step, behavior: "smooth" });
	else window.scrollBy?.({ top: step, behavior: "smooth" });
}

function firstInReadingOrder(entries: { element: HTMLElement; rect: DOMRect }[]) {
	let top: { element: HTMLElement; rect: DOMRect } | undefined;
	for (const entry of entries) if (!top || entry.rect.top < top.rect.top) top = entry;
	if (!top) return undefined;
	const lineEnd = top.rect.top + top.rect.height / 2;
	let first = top;
	for (const entry of entries) {
		if (entry.rect.top < lineEnd && entry.rect.left < first.rect.left) first = entry;
	}
	return first.element;
}

function overlapsVertically(a: DOMRect, b: DOMRect) {
	return Math.min(a.bottom, b.bottom) > Math.max(a.top, b.top);
}

const ROW_SELECTOR = "[data-tv-row]";
const LAST_RESORT_SELECTOR = "[data-tv-last-resort]";
/** The app's header: Down from it goes to the page's main control. */
const HEADER_SELECTOR = "[data-tv-header]";
/** The header and other last-resort areas: Left/Right never move into them. */
const CHROME_SELECTOR = `${HEADER_SELECTOR}, ${LAST_RESORT_SELECTOR}`;
const LAST_RESORT_PENALTY = 100_000_000;
/** The last focused element of each row, for coming back to it. */
const lastFocusedInRow = new WeakMap<Element, HTMLElement>();

function rememberRowFocus(element: Element | null) {
	if (!(element instanceof HTMLElement)) return;
	const row = element.closest(ROW_SELECTOR);
	if (row) lastFocusedInRow.set(row, element);
}

/**
 * Entering a row from outside it (Up/Down from another row) returns to the
 * card that was focused there last, as Plex and Jellyfin do, instead of the
 * card that happens to sit under the current one.
 */
function rememberedInRow(target: HTMLElement, from: HTMLElement): HTMLElement | null {
	const row = target.closest(ROW_SELECTOR);
	if (!row || row.contains(from)) return null;
	const remembered = lastFocusedInRow.get(row);
	if (remembered && remembered !== target && row.contains(remembered) && isNavigable(remembered)) {
		return remembered;
	}
	// A row seen for the first time starts on its main control, if it names
	// one (the hero's Play, the menu's current page), not on whichever is
	// nearest.
	const entry = row.querySelector<HTMLElement>('[data-tv-entry], [aria-current="page"]');
	return entry && entry !== target && isNavigable(entry) ? entry : null;
}

const TEXT_INPUT_TYPES = new Set([
	"",
	"text",
	"search",
	"url",
	"email",
	"password",
	"tel",
	"number",
]);
/** Marks a field made read-only while the on-screen keyboard is held back. */
const KEYBOARD_HELD = "data-tv-keyboard-held";

function isTextField(
	element: EventTarget | null,
): element is HTMLInputElement | HTMLTextAreaElement {
	if (!(element instanceof HTMLInputElement || element instanceof HTMLTextAreaElement))
		return false;
	if (element.readOnly && !element.hasAttribute(KEYBOARD_HELD)) return false;
	return (
		element instanceof HTMLTextAreaElement ||
		TEXT_INPUT_TYPES.has(element.getAttribute("type") ?? "")
	);
}

function isKeyboardHeld(element: EventTarget | null) {
	return element instanceof HTMLElement && element.hasAttribute(KEYBOARD_HELD);
}

/**
 * On a TV, focusing a text field opens the on-screen keyboard, which then
 * takes the D-pad: moving down a page would get stuck in every search box.
 * A field reached with the remote stays read-only, so the keyboard stays
 * closed and OK and the arrows still reach the page, until OK is pressed on
 * it, as native TV apps do. (Android swallows OK on an editable field, so
 * inputmode="none" isn't enough.) A field inside `data-tv-keyboard="open"`
 * opens the keyboard straight away.
 */
function holdKeyboard(field: HTMLInputElement | HTMLTextAreaElement) {
	if (field.hasAttribute(KEYBOARD_HELD)) return;
	field.setAttribute(KEYBOARD_HELD, "");
	field.readOnly = true;
}

function releaseKeyboard(field: HTMLInputElement | HTMLTextAreaElement) {
	if (!field.hasAttribute(KEYBOARD_HELD)) return false;
	field.removeAttribute(KEYBOARD_HELD);
	field.readOnly = false;
	return true;
}

function directionForKey(key: string): TvDirection | null {
	switch (key) {
		case "ArrowLeft":
			return "left";
		case "ArrowRight":
			return "right";
		case "ArrowUp":
			return "up";
		case "ArrowDown":
			return "down";
		default:
			return null;
	}
}

export function installTvSpatialNavigation() {
	// The field the user asked to type in (OK or a tap): its focus opens the
	// keyboard instead of holding it back.
	let typingIn: HTMLElement | null = null;

	function openKeyboard(field: HTMLInputElement | HTMLTextAreaElement) {
		if (!releaseKeyboard(field)) return;
		// Android shows the keyboard when a field gains focus, so focus it anew.
		typingIn = field;
		field.blur();
		field.focus({ preventScroll: true });
	}

	function handleKeyDown(event: KeyboardEvent) {
		if (event.defaultPrevented || !isTvModeActive()) return;
		if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;

		if (event.key === "Enter" && isTextField(event.target) && isKeyboardHeld(event.target)) {
			event.preventDefault();
			openKeyboard(event.target);
			return;
		}

		const direction = directionForKey(event.key);
		if (!direction) return;

		// Left/Right move the caret in a field being typed in; Up/Down leave
		// it, since a remote has no other way out.
		if (
			isEditableElement(event.target as Element | null) &&
			!isKeyboardHeld(event.target) &&
			(direction === "left" || direction === "right")
		) {
			return;
		}

		const scope = getActiveTvScope();
		if (scope?.dataset.tvArrows === "manual") return;

		// The key is ours either way. Left unhandled, Android's WebView moves
		// focus by its own rules: from the end of a row up into the header.
		event.preventDefault();
		if (moveTvFocus(direction, scope)) return;
		// Nothing more that way: Up and Down still reveal the rest of a long
		// page or dialog (text, a list's end), as the WebView did.
		if (direction === "up" || direction === "down") scrollAlong(direction, scope);
	}

	// Focus follows the layers: into a dialog when it opens, back to where it
	// came from when it closes.
	let currentScope: HTMLElement | null = getActiveTvScope();
	const returnFocus = new WeakMap<HTMLElement, HTMLElement>();
	let frame = 0;
	/**
	 * A layer that opened before its preferred control existed (the player
	 * while the stream loads has only its close button) got focus on a stand-in.
	 * It moves to the preferred control once that appears, unless the viewer
	 * has moved on: otherwise OK on the stand-in would close the player.
	 */
	let standIn: { scope: HTMLElement; element: HTMLElement } | null = null;
	/** Frames left to keep looking for a control after focus was lost in a layer. */
	let recoveryFrames = 0;
	/** The last few focused elements, most recent last. */
	const recentFocus: HTMLElement[] = [];

	function rememberFocus(element: EventTarget | null) {
		if (!(element instanceof HTMLElement)) return;
		const index = recentFocus.indexOf(element);
		if (index >= 0) recentFocus.splice(index, 1);
		recentFocus.push(element);
		if (recentFocus.length > 8) recentFocus.shift();
	}

	/** The control focused last outside `scope`: where it was opened from. */
	function lastFocusedOutside(scope: HTMLElement) {
		for (let index = recentFocus.length - 1; index >= 0; index--) {
			const element = recentFocus[index];
			if (element.isConnected && !scope.contains(element)) return element;
		}
		return undefined;
	}

	function focusNewScope(scope: HTMLElement) {
		focusTvScope(scope);
		const active = document.activeElement instanceof HTMLElement ? document.activeElement : null;
		standIn =
			active && scope.contains(active) && !active.matches(AUTOFOCUS_SELECTOR)
				? { scope, element: active }
				: null;
	}

	function upgradeStandIn() {
		if (!standIn) return;
		const active = document.activeElement;
		// The stand-in can also be swapped out with the view it was in (the
		// player's loading screen), which leaves focus on the page itself.
		const stillThere =
			active === standIn.element ||
			(!standIn.element.isConnected && (!active || active === document.body));
		if (standIn.scope !== currentScope || !stillThere) {
			standIn = null;
			return;
		}
		const preferred = Array.from(
			standIn.scope.querySelectorAll<HTMLElement>(AUTOFOCUS_SELECTOR),
		).find(isNavigable);
		if (!preferred) return;
		standIn = null;
		focusElement(preferred);
	}

	/**
	 * A page that just arrived, while it may still take focus. Its stand-in
	 * (focused while the main control was still loading) gives way to the
	 * main control once that appears, unless the viewer moved on.
	 */
	let page: { until: number; standInUntil: number; standIn: HTMLElement | null } | null = null;

	function expectPage() {
		const now = performance.now();
		// Announced again while a stand-in still holds focus (the app announces
		// its first page twice: on install and once it rendered): keep it, or
		// it would look like a place the viewer chose and never give way.
		const standIn = page?.standIn && document.activeElement === page.standIn ? page.standIn : null;
		page = { until: now + PAGE_SETTLE_MS, standInUntil: now + STAND_IN_WAIT_MS, standIn };
		if (!frame) frame = requestAnimationFrame(syncScope);
	}

	function settlePage() {
		if (!page) return;
		const now = performance.now();
		if (now > (page.standIn ? page.standInUntil : page.until)) {
			page = null;
			return;
		}
		if (!isTvModeActive()) return;
		// A layer is open: focus is its business.
		if (currentScope) {
			page = null;
			return;
		}
		const active = document.activeElement;
		const lost =
			!(active instanceof HTMLElement) || active === document.body || !active.isConnected;
		// Something has focus already (a text field, the menu the viewer came
		// from, a control the page focused itself): leave it there.
		if (!lost && active !== page.standIn) {
			page = null;
			return;
		}
		const target = getPageTarget();
		if (!target) return;
		if (target.element !== active) focusElement(target.element);
		if (target.final) page = null;
		else page.standIn = target.element;
	}

	function syncScope() {
		frame = 0;
		syncLayers();
		settlePage();
	}

	function syncLayers() {
		const nextScope = getActiveTvScope();
		if (nextScope === currentScope) {
			if (!isTvModeActive()) return;
			upgradeStandIn();
			// The focused control went away inside an open layer (its view was
			// replaced): pick up again on the layer's preferred control rather
			// than leaving the remote with nothing focused.
			const isLost = () => !document.activeElement || document.activeElement === document.body;
			if (nextScope && isLost()) {
				focusNewScope(nextScope);
				// Its controls may still be on their way (rendered in steps): look
				// again on the next frames, for up to about a second.
				if (isLost()) {
					recoveryFrames = recoveryFrames > 0 ? recoveryFrames - 1 : 60;
					if (recoveryFrames > 0 && !frame) frame = requestAnimationFrame(syncScope);
				} else recoveryFrames = 0;
			}
			return;
		}
		standIn = null;
		const previousScope = currentScope;
		currentScope = nextScope;
		if (!isTvModeActive()) return;

		const active = document.activeElement instanceof HTMLElement ? document.activeElement : null;
		const previousClosed = previousScope != null && !previousScope.isConnected;

		if (nextScope) {
			// Where to come back to when it closes. One layer that replaced
			// another (details → player) goes back to where the first one was
			// opened from. Otherwise it's the control focused last outside it,
			// also when the layer already put focus into itself before this
			// frame (the details focus Play straight away when they're cached).
			if (!returnFocus.has(nextScope)) {
				const from = previousClosed
					? returnFocus.get(previousScope)
					: lastFocusedOutside(nextScope);
				if (from && !nextScope.contains(from)) returnFocus.set(nextScope, from);
			}
			if (nextScope.contains(active)) return;
			// A newly opened layer gets focus; one that was underneath gets
			// its origin back if that lives inside it.
			const origin = previousClosed ? returnFocus.get(previousScope) : undefined;
			if (origin?.isConnected && nextScope.contains(origin)) focusElement(origin);
			else focusNewScope(nextScope);
			return;
		}

		if (!nextScope && previousScope) {
			const origin = returnFocus.get(previousScope);
			if (origin?.isConnected && isNavigable(origin)) focusElement(origin);
			else if (!active || active === document.body || !active.isConnected) focusTvScope(null);
		}
	}

	const observer = new MutationObserver(() => {
		// Wait a frame so the new layer has laid out and its controls are
		// visible to the candidate filter.
		if (!frame) frame = requestAnimationFrame(syncScope);
	});
	observer.observe(document.body, {
		childList: true,
		subtree: true,
		attributes: true,
		attributeFilter: ["aria-modal", "data-tv-scope", "inert", "data-tv-autofocus"],
	});

	const handleFocusIn = (event: FocusEvent) => {
		rememberFocus(event.target);
		rememberRowFocus(event.target as Element | null);
		const field = event.target;
		if (!isTvModeActive() || !isTextField(field)) return;
		if (field === typingIn) typingIn = null;
		// A field opened on purpose (the search panel) types right away.
		else if (!field.closest('[data-tv-keyboard="open"]')) holdKeyboard(field);
	};
	const handleFocusOut = (event: FocusEvent) => {
		if (isTextField(event.target)) releaseKeyboard(event.target);
	};
	// A tap means typing, so the keyboard comes up as usual.
	const handlePointerDown = (event: PointerEvent) => {
		const field = event.target;
		if (!isTvModeActive() || !isTextField(field)) return;
		if (document.activeElement === field) openKeyboard(field);
		else typingIn = field;
	};

	// The app just started: its first page is on its way.
	expectPage();
	window.addEventListener(PAGE_EVENT, expectPage);
	window.addEventListener("keydown", handleKeyDown);
	document.addEventListener("focusin", handleFocusIn);
	document.addEventListener("focusout", handleFocusOut);
	document.addEventListener("pointerdown", handlePointerDown, true);

	return () => {
		observer.disconnect();
		if (frame) cancelAnimationFrame(frame);
		window.removeEventListener(PAGE_EVENT, expectPage);
		window.removeEventListener("keydown", handleKeyDown);
		document.removeEventListener("focusin", handleFocusIn);
		document.removeEventListener("focusout", handleFocusOut);
		document.removeEventListener("pointerdown", handlePointerDown, true);
	};
}
