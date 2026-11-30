import { describe, expect, it } from "vitest";
import { cleanTitle } from "./catalog";
import {
	episodePid,
	iptvId,
	iptvSeriesIdOf,
	parseIptvId,
	splitEpisodePid,
	stableHash,
} from "./ids";
import { parseIptvPlaylist } from "./m3u";
import { type IptvBackend, iptvShelves, searchIptv } from "./service";
import { maskUsername, normalizeSourceInput, summarizeSource } from "./source";
import { resolveStream } from "./streams";
import { tmdbArtwork, xtreamFromPlaylist } from "./urls";
import { createXmltvReader, parseXmltvTime } from "./xmltv";
import { getSeriesInfo, getShortEpg, getVodInfo, loadXtreamCatalog } from "./xtream";

const provider = "http://provider.example";
const config = { server: `${provider}/`, username: "demo", password: "test-secret" };

function api(responses: Record<string, unknown>) {
	return async (url: URL) => {
		expect(url.origin).toBe(provider);
		expect(url.pathname).toBe("/player_api.php");
		const action = url.searchParams.get("action") ?? "account";
		if (!(action in responses)) throw new Error(`unexpected ${action}`);
		return responses[action];
	};
}

describe("IPTV ids", () => {
	it("round-trips and rejects anything that could smuggle data", () => {
		const id = iptvId("ab12", "ep", episodePid("48491", "1369542"));
		expect(id).toBe("iptv:ab12:ep:48491_1369542");
		expect(parseIptvId(id)).toEqual({ source: "ab12", kind: "ep", pid: "48491_1369542" });
		expect(splitEpisodePid("48491_1369542")).toEqual({ series: "48491", episode: "1369542" });
		expect(parseIptvId("iptv:ab12:live:1.2")).toBeNull();
		expect(parseIptvId("iptv:ab12:other:1")).toBeNull();
		expect(parseIptvId("jellyfin-id")).toBeNull();
		expect(() => iptvId("AB", "live", "1")).toThrow();
		expect(stableHash("a")).toBe(stableHash("a"));
		expect(stableHash("a")).not.toBe(stableHash("b"));
	});

	it("finds the series of an episode id", () => {
		expect(iptvSeriesIdOf("iptv:ab12:ep:48491_1369542")).toBe("iptv:ab12:series:48491");
		expect(iptvSeriesIdOf("iptv:ab12:arc:5_29000000_60")).toBeNull();
		expect(iptvSeriesIdOf("iptv:ab12:series:48491")).toBeNull();
		expect(iptvSeriesIdOf("jellyfin-id")).toBeNull();
	});
});

describe("sources", () => {
	it("turns a pasted Xtream playlist link into an Xtream source and masks it", () => {
		const { name, config: saved } = normalizeSourceInput({
			kind: "m3u",
			url: `${provider}/get.php?username=demo&password=test-secret&type=m3u_plus&output=ts`,
		});
		expect(saved).toEqual({ kind: "xtream", xtream: config, epgUrl: undefined });
		const summary = JSON.stringify(summarizeSource("ab12", name, saved, 1));
		expect(summary).not.toContain("test-secret");
		expect(summary).toContain("provider.example");
		expect(xtreamFromPlaylist(`${provider}/channels.m3u`)).toBeNull();
		expect(() => normalizeSourceInput({ kind: "m3u", url: "file:///etc/passwd" })).toThrow();
		expect(() =>
			normalizeSourceInput({ kind: "m3u", url: "http://user:pw@provider.example/a.m3u" }),
		).toThrow();
	});

	it("masks the account name it shows", () => {
		expect(maskUsername("eddk58c8ja")).toBe("edd•••8ja");
		expect(maskUsername("demo12")).toBe("de•••12");
		expect(maskUsername("demo")).toBe("d•••o");
		expect(maskUsername("abc")).toBe("•••");
		expect(maskUsername("")).toBe("•••");
	});

	it("cleans provider titles", () => {
		expect(cleanTitle("EN - Avarice (2022)")).toEqual({ title: "Avarice", year: 2022 });
		expect(cleanTitle("NL - ALL IN")).toEqual({ title: "ALL IN", year: undefined });
		expect(cleanTitle("BE| VRT 1").title).toBe("VRT 1");
		expect(cleanTitle("Madden (2026) (MULTI SUB) NICOLAS CAGE")).toEqual({
			title: "Madden",
			year: 2026,
		});
		expect(cleanTitle("Dexter: Resurrection (2025) (US)")).toEqual({
			title: "Dexter: Resurrection",
			year: 2025,
		});
		expect(tmdbArtwork("https://image.tmdb.org/t/p/w600_and_h900_bestv2/abc.jpg")).toBe(
			"https://image.tmdb.org/t/p/w342/abc.jpg",
		);
		expect(tmdbArtwork("http://203.0.113.10/logo.png")).toBeUndefined();
	});
});

describe("M3U playlists", () => {
	it("reads channels, films, guide ids and the advertised guide", () => {
		const playlist = parseIptvPlaylist(
			[
				'#EXTM3U url-tvg="http://epg.example/guide.xml.gz"',
				'#EXTINF:-1 tvg-id="news.be" tvg-chno="7" tvg-logo="http://img.example/n.png" group-title="News, Local",News HD',
				"/live/demo/test-secret/1.ts",
				'#EXTINF:-1 group-title="Films",EN - Movie (2020)',
				"/movie/demo/test-secret/2.mkv",
				"#EXTINF:-1,Duplicate",
				"/live/demo/test-secret/1.ts",
				"#EXTINF:-1,Unsupported",
				"rtmp://provider.example/live",
			].join("\n"),
			new URL(`${provider}/channels.m3u`),
		);
		expect(playlist.epgUrl).toBe("http://epg.example/guide.xml.gz");
		expect(playlist.channels).toMatchObject([
			{ title: "News HD", group: "News, Local", number: 7, epgId: "news.be", format: "ts" },
		]);
		expect(playlist.movies).toMatchObject([
			{ title: "Movie", year: 2020, ext: "mkv", group: "Films" },
		]);
		expect(() =>
			parseIptvPlaylist("#EXTM3U\n#EXT-X-VERSION:3\nseg.ts", new URL(provider)),
		).toThrow();
	});
});

const xtreamResponses = {
	account: { user_info: { auth: 1, allowed_output_formats: ["m3u8", "ts"] } },
	get_live_streams: [
		{
			num: 1,
			name: "BE| VRT 1",
			stream_id: 3,
			category_id: "1",
			epg_channel_id: "vrt1.be",
			stream_icon: "http://img.example/vrt.png",
			added: "1700000000",
		},
		{ name: "Broken", stream_id: "x" },
	],
	get_live_categories: [{ category_id: "1", category_name: "Belgium" }],
	get_vod_streams: [
		{
			name: "EN - Film (2021)",
			stream_id: 5,
			container_extension: "mkv",
			rating: "7.1",
			added: "1700000100",
			stream_icon: "https://image.tmdb.org/t/p/w600_and_h900_bestv2/f.jpg",
		},
	],
	get_vod_categories: [],
	get_series: [
		{
			name: "NL - Show",
			series_id: 9,
			genre: "Drama / Comedy",
			plot: "A show",
			last_modified: "1700000200",
			cover: "https://image.tmdb.org/t/p/original/s.jpg",
			tmdb: "0",
		},
	],
	get_series_categories: [],
	get_vod_info: {
		info: {
			plot: "Plot",
			cast: "A, B",
			director: "D",
			genre: "Thriller, Action",
			duration_secs: 5340,
			releasedate: "2021-02-03",
			backdrop_path: ["https://image.tmdb.org/t/p/w1280/b.jpg"],
			rating: 6.5,
		},
	},
	get_series_info: {
		info: { plot: "Longer plot", tmdb: "1396" },
		episodes: {
			"1": [
				{
					id: "101",
					episode_num: 2,
					season: 1,
					title: "NL - Show - S01E02 - Second",
					container_extension: "mp4",
					info: { duration_secs: 1800 },
				},
				{
					id: "100",
					episode_num: 1,
					season: 1,
					title: "NL - Show - S01E01 - First",
					container_extension: "mkv",
					info: {},
				},
			],
		},
	},
	get_short_epg: {
		epg_listings: [
			{
				title: btoa("Journaal"),
				description: btoa("Nieuws"),
				start_timestamp: "1700000000",
				stop_timestamp: "1700001800",
			},
			{ title: btoa("Weer"), start_timestamp: "1700001800", stop_timestamp: "1700002400" },
		],
	},
};

describe("Xtream API", () => {
	it("loads live, films and series with metadata", async () => {
		const catalog = await loadXtreamCatalog(config, api(xtreamResponses));
		expect(catalog.xtream).toMatchObject({ liveExt: "ts", hls: true });
		expect(catalog.channels).toEqual([
			expect.objectContaining({
				pid: "3",
				title: "VRT 1",
				group: "Belgium",
				epgId: "vrt1.be",
				number: 1,
			}),
		]);
		expect(catalog.movies).toEqual([
			expect.objectContaining({ pid: "5", title: "Film", year: 2021, ext: "mkv", rating: 7.1 }),
		]);
		expect(catalog.series).toEqual([
			expect.objectContaining({ pid: "9", title: "Show", genres: ["Drama", "Comedy"] }),
		]);
		const vod = await getVodInfo(config, api(xtreamResponses), "5");
		expect(vod).toMatchObject({
			plot: "Plot",
			cast: ["A", "B"],
			year: 2021,
			durationSeconds: 5340,
		});
		const series = await getSeriesInfo(config, api(xtreamResponses), catalog.series[0]!);
		expect(catalog.series[0]?.tmdbId).toBeUndefined();
		expect(series.series.plot).toBe("Longer plot");
		expect(series.series.tmdbId).toBe(1396);
		expect(series.episodes.map((episode) => [episode.episode, episode.title, episode.ext])).toEqual(
			[
				[1, "First", "mkv"],
				[2, "Second", "mp4"],
			],
		);
		const epg = await getShortEpg(config, api(xtreamResponses), "3");
		expect(epg[0]).toEqual({
			title: "Journaal",
			description: "Nieuws",
			start: 1700000000000,
			end: 1700001800000,
		});

		const full = { source: "ab12", loadedAt: 0, ...catalog };
		const live = await resolveStream(
			full,
			{ source: "ab12", kind: "live", pid: "3" },
			{ seriesInfo: async () => series },
		);
		expect(live.url.href).toBe(`${provider}/live/demo/test-secret/3.ts`);
		expect(live.fallback?.href).toBe(`${provider}/live/demo/test-secret/3.m3u8`);
		const hls = await resolveStream(
			full,
			{ source: "ab12", kind: "live", pid: "3" },
			{ preferHls: true, seriesInfo: async () => series },
		);
		expect(hls).toMatchObject({ format: "hls", fallback: undefined });
		const episode = await resolveStream(
			full,
			{ source: "ab12", kind: "ep", pid: "9_100" },
			{ seriesInfo: async () => series },
		);
		expect(episode.url.href).toBe(`${provider}/series/demo/test-secret/100.mkv`);
	});

	it("searches and builds shelves through the shared service", async () => {
		const catalog = {
			source: "ab12",
			loadedAt: 0,
			...(await loadXtreamCatalog(config, api(xtreamResponses))),
		};
		const states = new Map<string, { favorite: boolean }>();
		const backend: IptvBackend = {
			sourceIds: async () => ["ab12"],
			options: async () => ({ hiddenGroups: [], showAdult: false }),
			schedule: async () => [],
			catalog: async () => catalog,
			vodInfo: async () => undefined,
			seriesInfo: async () => ({ series: catalog.series[0]!, episodes: [] }),
			epg: async () => new Map(),
			art: (raw) => raw,
			state: {
				get: async (ids) =>
					new Map(ids.flatMap((id) => (states.has(id) ? [[id, states.get(id)!]] : []))),
				list: async () => [],
				update: async (id, patch) => void states.set(id, { favorite: Boolean(patch.favorite) }),
			},
		};
		states.set("iptv:ab12:vod:5", { favorite: true });
		const results = await searchIptv(backend, "fil");
		expect(results.movies).toEqual([
			expect.objectContaining({ id: "iptv:ab12:vod:5", type: "movie", isFavorite: true }),
		]);
		expect(results.channels).toEqual([]);
		// Typos and word order still find titles; series are found by their cast.
		expect((await searchIptv(backend, "shwo")).series?.[0]?.id).toBe("iptv:ab12:series:9");
		expect(JSON.stringify(results)).not.toContain("test-secret");
		const shelves = await iptvShelves(backend);
		expect(shelves.live[0]).toMatchObject({ type: "channel", live: true });
		expect(shelves.movies[0]?.id).toBe("iptv:ab12:vod:5");
		expect(shelves.series[0]?.id).toBe("iptv:ab12:series:9");
	});
});

describe("XMLTV", () => {
	it("parses times with offsets", () => {
		expect(parseXmltvTime("20261120224500 +0100")).toBe(Date.UTC(2026, 10, 20, 21, 45));
		expect(parseXmltvTime("20261120224500")).toBe(Date.UTC(2026, 10, 20, 22, 45));
	});

	it("keeps wanted channels in the window across chunk boundaries", () => {
		const now = Date.UTC(2026, 10, 20, 22, 0);
		const reader = createXmltvReader(new Set(["a.be"]), now, 3 * 3600_000, 0);
		const xml = [
			'<tv><channel id="a.be"><display-name>A</display-name></channel>',
			'<programme start="20261120200000 +0000" stop="20261120210000 +0000" channel="a.be"><title>Old</title></programme>',
			'<programme start="20261120213000 +0000" stop="20261120223000 +0000" channel="a.be"><title lang="nl">Nu &amp; hier</title><desc>Beschrijving</desc></programme>',
			'<programme start="20261120223000 +0000" stop="20261120233000 +0000" channel="b.be"><title>Other</title></programme>',
			'<programme start="20261120223000 +0000" stop="20261120233000 +0000" channel="a.be"><title><![CDATA[Straks]]></title></programme>',
			"</tv>",
		].join("");
		for (let index = 0; index < xml.length; index += 37) reader.push(xml.slice(index, index + 37));
		expect(reader.finish().get("a.be")).toEqual([
			{
				title: "Nu & hier",
				description: "Beschrijving",
				start: Date.UTC(2026, 10, 20, 21, 30),
				end: Date.UTC(2026, 10, 20, 22, 30),
			},
			{
				title: "Straks",
				description: undefined,
				start: Date.UTC(2026, 10, 20, 22, 30),
				end: Date.UTC(2026, 10, 20, 23, 30),
			},
		]);
	});
});

describe("catch-up and categories", () => {
	it("builds timeshift links in the panel's time zone", async () => {
		const { timeshiftStart, xtreamTimeshiftUrl } = await import("./xtream");
		const start = Date.UTC(2026, 10, 21, 12, 0);
		expect(timeshiftStart(start, "Europe/Amsterdam")).toBe("2026-11-21:13-00");
		expect(timeshiftStart(start)).toBe("2026-11-21:12-00");
		const url = xtreamTimeshiftUrl(
			{ ...config, liveExt: "ts", hls: true, timezone: "Europe/Amsterdam" },
			"3",
			start,
			30,
		);
		expect(url.href).toBe(`${provider}/timeshift/demo/test-secret/30/2026-11-21:13-00/3.m3u8`);
	});

	it("resolves recordings only inside the archive window", async () => {
		const { replayPid } = await import("./ids");
		const catalog = {
			source: "ab12",
			loadedAt: 0,
			...(await loadXtreamCatalog(config, api(xtreamResponses))),
		};
		catalog.channels[0] = { ...catalog.channels[0]!, archiveDays: 2 };
		const end = Date.now() - 3600_000;
		const recent = replayPid("3", end - 1800_000, end);
		const target = await resolveStream(
			catalog,
			{ source: "ab12", kind: "arc", pid: recent },
			{ seriesInfo: async () => ({ series: catalog.series[0]!, episodes: [] }) },
		);
		expect(target).toMatchObject({ format: "hls", live: false, durationSeconds: 1800 });
		const old = replayPid("3", Date.now() - 5 * 86400_000, Date.now() - 5 * 86400_000 + 60_000);
		await expect(
			resolveStream(
				catalog,
				{ source: "ab12", kind: "arc", pid: old },
				{ seriesInfo: async () => ({ series: catalog.series[0]!, episodes: [] }) },
			),
		).rejects.toThrow();
	});

	it("hides categories and adult content from the browsing view", async () => {
		const { visibleCatalog, catalogGroups } = await import("./catalog");
		const catalog = {
			source: "ab12",
			loadedAt: 0,
			...(await loadXtreamCatalog(config, api(xtreamResponses))),
		};
		catalog.movies.push({ ...catalog.movies[0]!, pid: "6", adult: true });
		const view = visibleCatalog(catalog, { hiddenGroups: ["live:Belgium"], showAdult: false });
		expect(view.channels).toHaveLength(0);
		expect(view.movies.map((movie) => movie.pid)).toEqual(["5"]);
		expect(visibleCatalog(catalog, { hiddenGroups: [], showAdult: true })).toBe(catalog);
		expect(catalogGroups(catalog).find((group) => group.kind === "live")).toMatchObject({
			name: "Belgium",
			count: 1,
		});
	});
});

describe("next up", () => {
	it("offers the episode after the last one finished", async () => {
		const { iptvNextUp } = await import("./service");
		const catalog = {
			source: "ab12",
			loadedAt: 0,
			...(await loadXtreamCatalog(config, api(xtreamResponses))),
		};
		const info = await getSeriesInfo(config, api(xtreamResponses), catalog.series[0]!);
		const played = { played: true, lastPlayedAt: 10 };
		const backend: IptvBackend = {
			sourceIds: async () => ["ab12"],
			options: async () => ({ hiddenGroups: [], showAdult: false }),
			schedule: async () => [],
			catalog: async () => catalog,
			vodInfo: async () => undefined,
			seriesInfo: async () => info,
			epg: async () => new Map(),
			art: (raw) => raw,
			state: {
				get: async (ids) =>
					new Map(ids.flatMap((id) => (id === "iptv:ab12:ep:9_100" ? [[id, played]] : []))),
				list: async () => [{ id: "iptv:ab12:ep:9_100", state: played, snapshot: {} as never }],
				update: async () => {},
			},
		};
		const next = await iptvNextUp(backend);
		expect(next).toEqual([
			expect.objectContaining({
				id: "iptv:ab12:ep:9_101",
				type: "episode",
				title: "Second",
				seriesTitle: "Show",
				seriesId: "iptv:ab12:series:9",
			}),
		]);
	});
});

describe("browse rows", () => {
	it("cleans category names for row titles", async () => {
		const { displayGroup } = await import("./service");
		expect(displayGroup("|EN| ACTION/THRILLER")).toBe("ACTION/THRILLER");
		expect(displayGroup("NL | NETFLIX")).toBe("NETFLIX");
		expect(displayGroup("AMAZON PRIME [EN]")).toBe("AMAZON PRIME");
		expect(displayGroup("Belgium")).toBe("Belgium");
	});

	it("puts the viewer's language first and links rows to filtered grids", async () => {
		const { iptvBrowseRows } = await import("./service");
		const catalog = {
			source: "ab12",
			loadedAt: 0,
			...(await loadXtreamCatalog(config, api(xtreamResponses))),
		};
		const movie = catalog.movies[0]!;
		catalog.movies = [
			...Array.from({ length: 8 }, (_, index) => ({
				...movie,
				pid: `1${index}`,
				title: `En ${index}`,
				group: "|EN| MOVIES",
				added: 10 + index,
			})),
			...Array.from({ length: 8 }, (_, index) => ({
				...movie,
				pid: `2${index}`,
				title: `Nl ${index}`,
				group: "|NL| FILMS",
				added: index,
			})),
		];
		const backend: IptvBackend = {
			sourceIds: async () => ["ab12"],
			options: async () => ({ hiddenGroups: [], showAdult: false }),
			schedule: async () => [],
			catalog: async () => catalog,
			vodInfo: async () => undefined,
			seriesInfo: async () => ({ series: catalog.series[0]!, episodes: [] }),
			epg: async () => new Map(),
			art: (raw) => raw,
			state: { get: async () => new Map(), list: async () => [], update: async () => {} },
		};
		const result = await iptvBrowseRows(backend, { kind: "vod", locale: "nl" });
		const categories = result.rows.filter((row) => row.id.startsWith("group:"));
		expect(categories.map((row) => row.title)).toEqual(["FILMS", "MOVIES · EN"]);
		expect(categories[0]?.filter).toEqual({ group: "|NL| FILMS" });
		expect(result.rows[0]?.titleKey).toBe("added");
	});

	it("puts favourite channels first in the channel list and the guide", async () => {
		const { browseIptv, iptvGuideRows } = await import("./service");
		const catalog = {
			source: "ab12",
			loadedAt: 0,
			...(await loadXtreamCatalog(config, api(xtreamResponses))),
		};
		const channel = catalog.channels[0]!;
		catalog.channels = ["Een", "Canvas", "VTM", "Play4", "Ketnet"].map((title, index) => ({
			...channel,
			pid: `${index + 1}`,
			title,
			epgId: `epg${index + 1}`,
		}));
		const favorites = new Set([iptvId("ab12", "live", "3"), iptvId("ab12", "live", "5")]);
		const backend: IptvBackend = {
			sourceIds: async () => ["ab12"],
			options: async () => ({ hiddenGroups: [], showAdult: false }),
			schedule: async () => [],
			catalog: async () => catalog,
			vodInfo: async () => undefined,
			seriesInfo: async () => ({ series: catalog.series[0]!, episodes: [] }),
			epg: async () => new Map(),
			art: (raw) => raw,
			state: {
				get: async (ids) =>
					new Map(ids.filter((id) => favorites.has(id)).map((id) => [id, { favorite: true }])),
				list: async (kind) =>
					kind === "favorites"
						? [...favorites].reverse().map((id) => ({
								id,
								state: { favorite: true },
								snapshot: { id, source: "iptv", type: "channel", title: id, genres: [] },
							}))
						: [],
				update: async () => {},
			},
		};
		const titles = (items: { title: string }[]) => items.map((item) => item.title);

		const live = await browseIptv(backend, { kind: "live" });
		expect(titles(live.items)).toEqual(["VTM", "Ketnet", "Een", "Canvas", "Play4"]);
		expect(live.items[0]?.isFavorite).toBe(true);
		expect(live.total).toBe(5);

		const paged = await browseIptv(backend, { kind: "live", offset: 2, limit: 2 });
		expect(titles(paged.items)).toEqual(["Een", "Canvas"]);

		const byTitle = await browseIptv(backend, { kind: "live", sort: "title" });
		expect(titles(byTitle.items)).toEqual(["Canvas", "Een", "Ketnet", "Play4", "VTM"]);

		const guide = await iptvGuideRows(backend, { from: 0, to: 1 });
		expect(guide.rows.map((row) => row.channel.title)).toEqual([
			"VTM",
			"Ketnet",
			"Een",
			"Canvas",
			"Play4",
		]);
		expect(guide.rows[0]?.channel.isFavorite).toBe(true);
	});

	it("gives the guide each programme in the window with its description", async () => {
		const { iptvGuideRows } = await import("./service");
		const catalog = {
			source: "ab12",
			loadedAt: 0,
			...(await loadXtreamCatalog(config, api(xtreamResponses))),
		};
		const channel = { ...catalog.channels[0]!, pid: "1", epgId: "epg1" };
		catalog.channels = [channel];
		const hour = 3600_000;
		const backend: IptvBackend = {
			sourceIds: async () => ["ab12"],
			options: async () => ({ hiddenGroups: [], showAdult: false }),
			schedule: async () => [],
			catalog: async () => catalog,
			vodInfo: async () => undefined,
			seriesInfo: async () => ({ series: catalog.series[0]!, episodes: [] }),
			epg: async () =>
				new Map([
					[
						"1",
						[
							{ title: "Before", start: 0, end: hour },
							{ title: "Darts", start: hour, end: 4 * hour, description: "The final." },
							{ title: "After", start: 9 * hour, end: 10 * hour },
						],
					],
				]),
			art: (raw) => raw,
			state: { get: async () => new Map(), list: async () => [], update: async () => {} },
		};
		const guide = await iptvGuideRows(backend, { from: 2 * hour, to: 8 * hour });
		expect(guide.rows[0]?.programmes).toEqual([
			expect.objectContaining({ title: "Darts", description: "The final." }),
		]);
	});
});

describe("channel versions and your channels", () => {
	async function setup(favoriteIds: string[] = [], historyIds: string[] = []) {
		const catalog = {
			source: "ab12",
			loadedAt: 0,
			...(await loadXtreamCatalog(config, api(xtreamResponses))),
		};
		const base = catalog.channels[0]!;
		const rows: [string, string, string?][] = [
			["4K RELAX 1920P", "4K RELAX 1920P"],
			["CANVAS HD [BE]", "BE| VLAAMS", "canvas.be"],
			["CANVAS HEVC [BE]", "BE| VLAAMS HEVC", "canvas.be"],
			["CANVAS 4K [NL]", "NL| ALGEMEEN"],
			["CANVAS FHD [NL]", "NL| ALGEMEEN"],
			["CANVAS RAW [NL-CW]", "NL| ALGEMEEN"],
			["VRT CANVAS ᴿᴬᵂ", "BE| VLAAMS"],
			["VRT CANVAS FHD [BE]", "BE| VLAAMS"],
			["EEN HD", "BE| VLAAMS"],
			["EEN FHD", "BE| VLAAMS 4K"],
			["SPORT 1 HD", "DE| SPORT"],
			["SPORT 1 HD", "HU| SPORT"],
		];
		catalog.channels = rows.map(([title, group, epgId], index) => ({
			...base,
			pid: `${index + 1}`,
			title,
			group,
			epgId,
			logo: `http://img.example/${index + 1}.png`,
		}));
		const favorites = new Set(favoriteIds);
		const listed = (ids: string[]) =>
			ids.map((id) => ({
				id,
				state: { favorite: favorites.has(id) },
				snapshot: { id, source: "iptv" as const, type: "channel" as const, title: id, genres: [] },
			}));
		const backend: IptvBackend = {
			sourceIds: async () => ["ab12"],
			options: async () => ({ hiddenGroups: [], showAdult: false }),
			schedule: async () => [],
			catalog: async () => catalog,
			vodInfo: async () => undefined,
			seriesInfo: async () => ({ series: catalog.series[0]!, episodes: [] }),
			epg: async () => new Map(),
			art: (raw) => raw,
			state: {
				get: async (ids) =>
					new Map(ids.filter((id) => favorites.has(id)).map((id) => [id, { favorite: true }])),
				list: async (kind) =>
					kind === "favorites" ? listed(favoriteIds) : kind === "history" ? listed(historyIds) : [],
				update: async () => {},
			},
		};
		return backend;
	}
	const live = (pid: string) => iptvId("ab12", "live", pid);
	const titles = (items: { title: string }[]) => items.map((item) => item.title);

	it("shows one card per channel, the best version, and searches every version", async () => {
		const { browseIptv } = await import("./service");
		const backend = await setup();

		const all = await browseIptv(backend, { kind: "live" });
		expect(all.total).toBe(12);

		const grouped = await browseIptv(backend, { kind: "live", groupVariants: true });
		expect(titles(grouped.items)).toEqual([
			"4K RELAX 1920P",
			"CANVAS HD [BE]",
			"CANVAS FHD [NL]",
			"CANVAS RAW [NL-CW]",
			"VRT CANVAS ᴿᴬᵂ",
			"VRT CANVAS FHD [BE]",
			"EEN FHD",
			"SPORT 1 HD",
			"SPORT 1 HD",
		]);
		expect(grouped.total).toBe(9);
		expect(grouped.items.map((item) => item.variants)).toEqual([
			undefined,
			2,
			2,
			undefined,
			undefined,
			undefined,
			2,
			undefined,
			undefined,
		]);

		// Search finds a version by its own marker; grouped, the match shows.
		const hevc = await browseIptv(backend, {
			kind: "live",
			query: "canvas hevc",
			groupVariants: true,
		});
		expect(titles(hevc.items)).toEqual(["CANVAS HEVC [BE]"]);
		const canvas = await browseIptv(backend, { kind: "live", query: "canvas" });
		expect(canvas.total).toBe(7);
	});

	it("shows the version you picked and keeps My List as you made it", async () => {
		const { browseIptv } = await import("./service");
		const backend = await setup([live("3"), live("2")], [live("4")]);
		const grouped = await browseIptv(backend, { kind: "live", groupVariants: true });
		// Your favourite version leads, and the one you watched last stands in for NL.
		expect(titles(grouped.items).slice(0, 3)).toEqual([
			"CANVAS HEVC [BE]",
			"4K RELAX 1920P",
			"CANVAS 4K [NL]",
		]);
		const mine = await browseIptv(backend, {
			kind: "live",
			favoritesOnly: true,
			groupVariants: true,
		});
		expect(titles(mine.items)).toEqual(["CANVAS HD [BE]", "CANVAS HEVC [BE]"]);
	});

	it("lists a channel's versions in its details", async () => {
		const { iptvItemPayload } = await import("./service");
		const backend = await setup([live("3")]);
		const nl = await iptvItemPayload(backend, live("4"));
		expect(titles(nl.variants)).toEqual(["CANVAS FHD [NL]", "CANVAS 4K [NL]"]);
		// The other version isn't "more like this" as well.
		expect(nl.similar.map((item) => item.id)).toEqual([live("6")]);
		// Your favourite version comes first.
		const be = await iptvItemPayload(backend, live("2"));
		expect(titles(be.variants)).toEqual(["CANVAS HEVC [BE]", "CANVAS HD [BE]"]);
		expect(be.variants[0]?.isFavorite).toBe(true);
		expect((await iptvItemPayload(backend, live("1"))).variants).toEqual([]);
	});

	it("puts the categories you watch first in the picker", async () => {
		const { browseIptv, iptvGuideRows } = await import("./service");
		const backend = await setup([live("11")], [live("4"), live("2"), live("9")]);
		const result = await browseIptv(backend, { kind: "live" });
		expect(result.preferredGroups).toEqual(["DE| SPORT", "NL| ALGEMEEN", "BE| VLAAMS"]);
		expect(result.groups).toHaveLength(7);
		const guide = await iptvGuideRows(backend, { from: 0, to: 1 });
		expect(guide.preferredGroups).toEqual(["DE| SPORT", "NL| ALGEMEEN", "BE| VLAAMS"]);
		expect((await browseIptv(await setup(), { kind: "live" })).preferredGroups).toEqual([]);
	});

	it("gives favourite channels their own row on Home", async () => {
		const backend = await setup([live("9"), live("3")], [live("5"), live("9")]);
		const shelves = await iptvShelves(backend);
		expect(titles(shelves.favorites)).toEqual(["EEN HD", "CANVAS HEVC [BE]"]);
		// Watched first, favourites left out, one version per channel.
		expect(titles(shelves.live)).toEqual([
			"CANVAS FHD [NL]",
			"4K RELAX 1920P",
			"CANVAS RAW [NL-CW]",
			"VRT CANVAS ᴿᴬᵂ",
			"VRT CANVAS FHD [BE]",
			"SPORT 1 HD",
			"SPORT 1 HD",
		]);
		const none = await iptvShelves(await setup());
		expect(none.favorites).toEqual([]);
		expect(none.live).toHaveLength(9);
	});
});
