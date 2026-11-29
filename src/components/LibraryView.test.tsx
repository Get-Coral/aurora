// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { I18nProvider } from "../lib/i18n";
import type { MediaItem } from "../lib/media";
import { LibraryView } from "./LibraryView";

vi.mock("@tanstack/react-router", () => ({
	Link: ({ children, className }: { children: ReactNode; className?: string }) => (
		<a href="/" className={className}>
			{children}
		</a>
	),
	useNavigate: () => () => undefined,
}));
vi.mock("./MediaPlayerDialog", () => ({ MediaPlayerDialog: () => null }));
vi.mock("./MediaSpotlightDialog", () => ({ MediaSpotlightDialog: () => null }));

function item(type: MediaItem["type"], id: string, title: string): MediaItem {
	return { id, source: "iptv", type, title, genres: [], isFavorite: true };
}

function myList(items: MediaItem[]) {
	return (
		<QueryClientProvider client={new QueryClient()}>
			<I18nProvider>
				<LibraryView
					type="Movie"
					title="My List"
					subtitle="Saved for later"
					search={{}}
					mode="my-list"
					customItems={items}
				/>
			</I18nProvider>
		</QueryClientProvider>
	);
}

afterEach(cleanup);

describe("My List", () => {
	it("splits channels, films and series into sections, leaving out empty ones", () => {
		const view = render(
			myList([
				item("movie", "m1", "A film"),
				item("channel", "c1", "SKY SPORTS F1 HD [UK]"),
				item("movie", "m2", "Another film"),
				item("channel", "c2", "NPO 1"),
			]),
		);
		const sections = [...view.container.querySelectorAll(".my-list-section")];
		expect(sections.map((section) => section.querySelector("h2")?.textContent)).toEqual([
			"Channels",
			"Films",
		]);
		// Channels in a channel grid, as wide tiles; films as posters.
		expect(sections[0].querySelector(".iptv-channel-grid")).not.toBeNull();
		expect(sections[0].querySelectorAll(".media-card-channel")).toHaveLength(2);
		expect(sections[1].querySelectorAll(".media-card-poster")).toHaveLength(2);
		expect(sections[1].querySelector(".media-card-channel")).toBeNull();
	});

	it("says so when the list is empty", () => {
		const view = render(myList([]));
		expect(view.container.querySelector(".my-list-section")).toBeNull();
		expect(view.container.querySelector(".library-empty")).not.toBeNull();
	});
});
