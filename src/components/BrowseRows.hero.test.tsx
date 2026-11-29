// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { I18nProvider } from "../lib/i18n";
import type { MediaItem } from "../lib/media";
import { BrowseRows } from "./BrowseRows";

vi.mock("../lib/runtime-functions", () => ({
	fetchItemDetailsRuntime: vi.fn(),
	fetchSeriesDetailsRuntime: vi.fn(),
	toggleFavoriteRuntime: vi.fn(),
}));

function film(id: string, title: string): MediaItem {
	return { id, source: "jellyfin", type: "movie", title, genres: [], backdropUrl: `/${id}.jpg` };
}

beforeEach(() => {
	vi.useFakeTimers();
	localStorage.setItem("aurora-tv-mode", "1");
	document.documentElement.classList.add("tv-mode");
});

afterEach(() => {
	cleanup();
	vi.useRealTimers();
	document.documentElement.classList.remove("tv-mode");
	localStorage.clear();
});

describe("BrowseRows", () => {
	it("keeps the hero's title while its Play button has focus", () => {
		const view = render(
			<QueryClientProvider client={new QueryClient()}>
				<I18nProvider>
					<BrowseRows hero={[film("a", "First"), film("b", "Second")]} rows={[]} title="Movies" />
				</I18nProvider>
			</QueryClientProvider>,
		);
		const play = view.container.querySelector<HTMLElement>("[data-tv-entry]");
		expect(play).not.toBeNull();
		play?.focus();

		act(() => vi.advanceTimersByTime(15_000));
		expect(view.queryByText("Second")).toBeNull();
		expect(play?.isConnected).toBe(true);
		expect(document.activeElement).toBe(play);

		play?.blur();
		act(() => vi.advanceTimersByTime(15_000));
		expect(view.getAllByText("Second")).not.toHaveLength(0);
	});
});
