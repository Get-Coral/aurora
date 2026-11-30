/**
 * Fired on window before the Android back button does anything else. A
 * listener that handles the press itself (closing a picker inside an overlay)
 * calls preventDefault() to stop the default: closing the top overlay, then
 * going back in history.
 */
export const AURORA_BACK_EVENT = "aurora:back";

/** Returns true when a listener has handled the back press. */
export function dispatchAuroraBack(): boolean {
	const event = new Event(AURORA_BACK_EVENT, { cancelable: true });
	return !window.dispatchEvent(event);
}

/**
 * The close button of the top-most open overlay. Overlays mark theirs with
 * `data-aurora-overlay-close`; the last visible one in the document is the
 * one on top, so a dialog opened over another closes first.
 */
export function findTopOverlayClose(): HTMLElement | null {
	const candidates = Array.from(
		document.querySelectorAll<HTMLElement>("[data-aurora-overlay-close]"),
	).filter((element) => element.getClientRects().length > 0);
	return candidates.at(-1) ?? null;
}

/**
 * On the home screen in TV mode, Back first returns to the top: scroll up and
 * put focus on the menu. Only a Back from there leaves (or exits) the app, so
 * a press deep in a row never closes Aurora by surprise. Returns whether it
 * handled the press.
 */
export function returnToTopOfHome(): boolean {
	if (!document.documentElement.classList.contains("tv-mode")) return false;
	if (window.location.pathname !== "/") return false;

	const header = document.querySelector<HTMLElement>(".app-header");
	const active = document.activeElement;
	const focusInHeader = header != null && active instanceof Element && header.contains(active);
	if (focusInHeader && window.scrollY < 8) return false;

	window.scrollTo({ top: 0, behavior: "smooth" });
	const target =
		header?.querySelector<HTMLElement>(".nav-pill-active") ??
		header?.querySelector<HTMLElement>("a[href], button");
	target?.focus({ preventScroll: true });
	return true;
}

/** Where the root screens are: Back from them leaves the app. */
const ROOT_PATHS = new Set(["/", "/setup"]);

/**
 * What the Android back button does once nothing on the page took the press.
 * On the home screen it leaves the app, whatever was opened before: going back
 * through history there would only step through earlier pages (and
 * `history.length` never shrinks, so it could never tell the first one).
 * Elsewhere it goes back when the WebView can, else home.
 */
export function backAction(pathname: string, canGoBack: boolean): "exit" | "back" | "home" {
	if (ROOT_PATHS.has(pathname)) return "exit";
	return canGoBack ? "back" : "home";
}

/** Whether Aurora can close itself: the Android app (iOS apps must not quit). */
export function canExitApp(platform: string, nativeShell: boolean) {
	return (
		nativeShell && (platform === "android" || platform === "android-tv" || platform === "quest")
	);
}

/** Closes the Android app, as Back from the home screen does. */
export async function exitApp() {
	const { App } = await import("@capacitor/app");
	await App.exitApp();
}
