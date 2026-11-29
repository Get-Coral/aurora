// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { I18nProvider } from "../lib/i18n";
import type { MediaItem } from "../lib/media";
import { MediaCard } from "./MediaCard";

const channel: MediaItem = {
	id: "iptv:live:1",
	source: "iptv",
	type: "channel",
	title: "SKY SPORTS ACTION",
	genres: [],
	live: true,
};

const film: MediaItem = {
	id: "iptv:vod:1",
	source: "iptv",
	type: "movie",
	title: "De Grote Slijmfilm",
	year: 2023,
	rating: 6.1,
	genres: [],
};

function card(props: Parameters<typeof MediaCard>[0]) {
	return (
		<QueryClientProvider client={new QueryClient()}>
			<I18nProvider>
				<MediaCard {...props} />
			</I18nProvider>
		</QueryClientProvider>
	);
}

afterEach(() => {
	cleanup();
	document.documentElement.classList.remove("tv-mode");
});

describe("MediaCard", () => {
	it("puts a channel's initials in the logo's place when it has no logo", () => {
		const view = render(card({ item: channel, variant: "standard" }));
		const fallback = view.container.querySelector(".media-card-fallback-channel");
		expect(fallback?.textContent).toBe("SS");
		// The name is still the card's title, once.
		expect(view.getAllByText("SKY SPORTS ACTION")).toHaveLength(1);
	});

	it("gives a film without a poster its title on a designed fallback", () => {
		const view = render(card({ item: film, variant: "poster" }));
		expect(view.container.querySelector(".media-card-fallback-title")?.textContent).toBe(
			"De Grote Slijmfilm",
		);
		// Said once: the line below the artwork doesn't repeat it.
		expect(view.getAllByText("De Grote Slijmfilm")).toHaveLength(1);
		expect(view.container.querySelector(".card-title")).toBeNull();
	});

	it("treats a one-pixel poster as no poster", () => {
		const view = render(
			card({ item: { ...film, posterUrl: "https://example.test/blank.png" }, variant: "poster" }),
		);
		const image = view.container.querySelector("img");
		expect(image).not.toBeNull();
		// jsdom decodes nothing: the image reports 0×0, as a tracking pixel would.
		if (image) fireEvent.load(image);
		expect(view.container.querySelector("img")).toBeNull();
		expect(view.container.querySelector(".media-card-fallback-title")).not.toBeNull();
	});

	it("leaves out on a TV what TV mode hides, and keeps it on desktop", () => {
		const desktop = render(card({ item: film, variant: "poster" }));
		expect(desktop.container.querySelector(".card-hover-actions")).not.toBeNull();
		expect(desktop.container.querySelector(".card-action")).not.toBeNull();
		expect(desktop.container.querySelector(".card-topline")).not.toBeNull();
		cleanup();

		document.documentElement.classList.add("tv-mode");
		const poster = render(card({ item: film, variant: "poster" }));
		expect(poster.container.querySelector(".card-hover-actions")).toBeNull();
		expect(poster.container.querySelector(".card-action")).toBeNull();
		expect(poster.container.querySelector(".card-topline")).toBeNull();
		cleanup();

		// A wide card outside a row keeps its play hint on a TV (Home's
		// "continue watching" shows it); in a row or channel grid it goes.
		const wide = render(card({ item: film, variant: "standard" }));
		expect(wide.container.querySelector(".card-action")).not.toBeNull();
		cleanup();
		const compact = render(card({ item: channel, variant: "standard", compact: true }));
		expect(compact.container.querySelector(".card-action")).toBeNull();
		expect(compact.container.querySelector(".card-hover-actions")).toBeNull();
	});
});
