// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { I18nProvider } from "../lib/i18n";
import type { MediaItem } from "../lib/media";
import { MediaSpotlightDialog } from "./MediaSpotlightDialog";

const film: MediaItem = {
	id: "film-1",
	source: "jellyfin",
	type: "movie",
	title: "Test Film",
	overview: "A film to test with.",
	genres: [],
	streamUrl: "/stream/film-1",
};

const otherSeries: MediaItem = {
	id: "iptv:ab12:series:77",
	source: "iptv",
	type: "series",
	title: "Some Other Show",
	genres: [],
};

const series: MediaItem = {
	id: "iptv:ab12:series:9",
	source: "iptv",
	type: "series",
	title: "The Rings of Power",
	genres: [],
};

const episodes: MediaItem[] = [1, 2, 3, 4].map((number) => ({
	id: `iptv:ab12:ep:9_${100 + number}`,
	source: "iptv",
	type: "episode",
	title: number === 3 ? "Marnûkh" : `Episode ${number}`,
	// Saved before episodes carried their series id: it comes from the id.
	seriesTitle: series.title,
	seasonNumber: 1,
	episodeNumber: number,
	genres: [],
	streamUrl: `iptv:ab12:ep:9_${100 + number}`,
}));
const episode = episodes[2] as MediaItem;

const recording: MediaItem = {
	id: "iptv:ab12:arc:5_29000000_60",
	source: "iptv",
	type: "episode",
	title: "The News",
	seriesTitle: "Channel One",
	genres: [],
};

const detailed = (item: MediaItem) => ({ ...item, cast: [], studios: [], tags: [] });

vi.mock("../lib/runtime-functions", () => ({
	fetchItemDetailsRuntime: vi.fn(async ({ data }: { data: { id: string } }) => ({
		item: detailed([episode, recording].find((item) => item.id === data.id) ?? film),
		similar: [otherSeries],
	})),
	fetchSeriesDetailsRuntime: vi.fn(async () => ({
		item: detailed(series),
		episodes,
		nextUp: [],
		similar: [otherSeries],
	})),
	markPlayedRuntime: vi.fn(),
}));

afterEach(() => {
	cleanup();
	document.documentElement.classList.remove("tv-mode");
	localStorage.clear();
});

function enableTvMode() {
	localStorage.setItem("aurora-tv-mode", "1");
	document.documentElement.classList.add("tv-mode");
}

function dialog(
	open: boolean,
	options: {
		item?: MediaItem;
		onPlay?: (item: MediaItem, queue?: MediaItem[]) => void;
		onSelectSimilar?: (item: MediaItem) => void;
	} = {},
) {
	const item = options.item ?? film;
	return (
		<QueryClientProvider
			client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
		>
			<I18nProvider>
				<MediaSpotlightDialog
					item={open ? item : null}
					open={open}
					onClose={() => undefined}
					onPlay={options.onPlay ?? (() => undefined)}
					onSelectSimilar={options.onSelectSimilar}
				/>
			</I18nProvider>
		</QueryClientProvider>
	);
}

describe("MediaSpotlightDialog", () => {
	it("opens after rendering closed, as it does in the app", async () => {
		// It is always mounted; opening it must not change its hooks (a hook
		// after the early return for the closed state crashed the app).
		const view = render(dialog(false));
		view.rerender(dialog(true));
		expect(await view.findAllByText("Test Film")).not.toHaveLength(0);
		view.rerender(dialog(false));
		view.rerender(dialog(true));
		expect(await view.findAllByText("Test Film")).not.toHaveLength(0);
	});

	it("starts the remote on Play in TV mode", async () => {
		enableTvMode();
		const view = render(dialog(false));
		view.rerender(dialog(true));
		await waitFor(() => {
			expect(document.activeElement?.classList.contains("primary-action")).toBe(true);
		});
		expect(view.container.ownerDocument.querySelector(".tv-detail-shell")).not.toBeNull();
	});

	it("puts More like this in a row of its own on a TV", async () => {
		enableTvMode();
		const view = render(dialog(true));
		const card = await view.findByRole("button", { name: /Some Other Show/ });
		// A remote row inside a section: focusing a card scrolls the whole
		// section, title and card, into view.
		expect(card.closest("[data-tv-row]")?.closest("section")).not.toBeNull();
		expect(card.hasAttribute("data-tv-entry")).toBe(true);
	});

	it("shows an episode's series and the episode after it on a TV", async () => {
		enableTvMode();
		const onPlay = vi.fn();
		const onSelectSimilar = vi.fn();
		const view = render(dialog(true, { item: episode, onPlay, onSelectSimilar }));

		expect(await view.findByText("The Rings of Power")).toBeTruthy();
		expect(view.getByText("S1 · E3")).toBeTruthy();

		const upNext = await view.findByRole("button", { name: /S1 · E4\s*Episode 4/ });
		fireEvent.click(upNext);
		expect(onPlay).toHaveBeenLastCalledWith(episodes[3], [episodes[3]]);

		// Play goes on with the rest of the series.
		fireEvent.click(view.getByRole("button", { name: /Play now/ }));
		expect(onPlay).toHaveBeenLastCalledWith(expect.objectContaining({ id: episode.id }), [
			expect.objectContaining({ id: episode.id }),
			episodes[3],
		]);

		fireEvent.click(view.getByRole("button", { name: /Go to series/ }));
		expect(onSelectSimilar).toHaveBeenCalledWith(
			expect.objectContaining({ id: series.id, type: "series", title: series.title }),
		);

		// Other series aren't "more like" an episode.
		expect(view.queryByText("More like this")).toBeNull();
		expect(view.queryByText("Some Other Show")).toBeNull();
	});

	it("offers no series for a catch-up recording", async () => {
		enableTvMode();
		const view = render(dialog(true, { item: recording }));
		expect(await view.findByText("Channel One")).toBeTruthy();
		expect(view.queryByRole("button", { name: /Go to series/ })).toBeNull();
	});
});
