import { describe, expect, it } from "vitest";
import { episodeAfter, episodeNumbering, type MediaItem, parentSeriesOf } from "./media";

function episode(id: string, extra: Partial<MediaItem> = {}): MediaItem {
	return { id, source: "jellyfin", type: "episode", title: id, genres: [], ...extra };
}

describe("an episode's series", () => {
	it("comes from the episode, or from an IPTV episode's id", () => {
		expect(parentSeriesOf(episode("e1", { seriesId: "s1", seriesTitle: "Show" }))).toMatchObject({
			id: "s1",
			type: "series",
			source: "jellyfin",
			title: "Show",
		});
		expect(
			parentSeriesOf(episode("iptv:ab12:ep:9_101", { source: "iptv", seriesTitle: "Show" })),
		).toMatchObject({ id: "iptv:ab12:series:9", type: "series", source: "iptv" });
	});

	it("is unknown for a catch-up recording or anything but an episode", () => {
		expect(parentSeriesOf(episode("iptv:ab12:arc:5_29000000_60", { source: "iptv" }))).toBeNull();
		expect(parentSeriesOf(episode("e1"))).toBeNull();
		expect(parentSeriesOf({ ...episode("s1", { seriesId: "s0" }), type: "series" })).toBeNull();
	});
});

describe("episode numbering", () => {
	it("reads S1 · E3 with what is known", () => {
		expect(episodeNumbering(episode("e", { seasonNumber: 1, episodeNumber: 3 }))).toBe("S1 · E3");
		expect(episodeNumbering(episode("e", { episodeNumber: 3 }))).toBe("E3");
		expect(episodeNumbering(episode("e"))).toBeNull();
		expect(episodeNumbering({ type: "movie", seasonNumber: 1, episodeNumber: 3 })).toBeNull();
	});
});

describe("the episode after", () => {
	const list = [
		episode("a", { seasonNumber: 1, episodeNumber: 1 }),
		episode("b", { seasonNumber: 1, episodeNumber: 2 }),
		episode("c", { seasonNumber: 2, episodeNumber: 1 }),
	];

	it("follows the series' list, into the next season", () => {
		expect(episodeAfter(list[0] as MediaItem, list)).toEqual({ next: list[1], index: 0 });
		expect(episodeAfter(list[1] as MediaItem, list)).toEqual({ next: list[2], index: 1 });
		expect(episodeAfter(list[2] as MediaItem, list)).toBeNull();
	});

	it("matches by number when the ids differ", () => {
		expect(episodeAfter(episode("x", { seasonNumber: 1, episodeNumber: 1 }), list)?.next).toBe(
			list[1],
		);
		expect(episodeAfter(episode("x"), list)).toBeNull();
	});
});
