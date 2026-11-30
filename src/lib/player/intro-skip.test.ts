import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { FRAME_SECONDS, INTRO_HEAD_FRAMES } from "./intro-fingerprint";
import {
	DEFAULT_INTRO_SECONDS,
	fetchIntroSegment,
	introFingerprintFor,
	introSkipKey,
	introSkipPlan,
	introSkipTarget,
	learnIntroFingerprint,
	learnIntroSkip,
	parseIntroDatabase,
	rememberIntroSkip,
	showsIntroSkip,
	wantsIntroFingerprint,
} from "./intro-skip";

const episode = {
	id: "iptv:ab12:ep:48491_1369542",
	type: "episode" as const,
	source: "iptv" as const,
};

beforeEach(() => {
	const store = new Map<string, string>();
	vi.stubGlobal("window", {
		localStorage: {
			getItem: (key: string) => store.get(key) ?? null,
			setItem: (key: string, value: string) => store.set(key, value),
		},
	});
});

afterEach(() => {
	vi.unstubAllGlobals();
});

describe("introSkipKey", () => {
	it("is the series of an IPTV episode", () => {
		expect(introSkipKey(episode)).toBe("iptv:ab12:series:48491");
		expect(introSkipKey({ ...episode, seriesId: "iptv:ab12:series:7" })).toBe("iptv:ab12:series:7");
	});

	it("leaves out films and Jellyfin episodes", () => {
		expect(introSkipKey({ ...episode, type: "movie" })).toBeNull();
		expect(introSkipKey({ id: "abc", type: "episode", source: "jellyfin" })).toBeNull();
	});
});

describe("introSkipPlan", () => {
	it("jumps a typical intro in the first five minutes", () => {
		const plan = introSkipPlan(episode);
		expect(plan).toMatchObject({ length: DEFAULT_INTRO_SECONDS, until: 300 });
		expect(showsIntroSkip(plan, 2)).toBe(false);
		expect(showsIntroSkip(plan, 60)).toBe(true);
		expect(showsIntroSkip(plan, 301)).toBe(false);
	});

	it("uses what the viewer taught for the series", () => {
		rememberIntroSkip("iptv:ab12:series:48491", { length: 52, start: 400 });
		expect(introSkipPlan(episode)).toMatchObject({ length: 52, until: 490 });
	});
});

describe("learnIntroSkip", () => {
	it("keeps where the viewer settled after the skip", () => {
		expect(learnIntroSkip(120.4, 178)).toEqual({ length: 58, start: 120 });
	});

	it("keeps lengths sensible", () => {
		expect(learnIntroSkip(10, 12)?.length).toBe(15);
		expect(learnIntroSkip(10, 900)?.length).toBe(240);
	});

	it("learns nothing when the viewer went back before the press", () => {
		expect(learnIntroSkip(120, 100)).toBeNull();
	});
});

describe("an exact intro", () => {
	it("shows the button over the intro and lands on its end", () => {
		const plan = introSkipPlan(episode, { start: 228.6, end: 246.5, source: "database" });
		expect(showsIntroSkip(plan, 100)).toBe(false);
		expect(showsIntroSkip(plan, 230)).toBe(true);
		expect(showsIntroSkip(plan, 246)).toBe(false);
		expect(introSkipTarget(plan!, 230)).toBe(246.5);
	});

	it("jumps the guessed length without one", () => {
		expect(introSkipTarget(introSkipPlan(episode)!, 30)).toBe(30 + DEFAULT_INTRO_SECONDS);
	});
});

describe("TheIntroDB", () => {
	const known = { ...episode, seriesTmdbId: 1396, seasonNumber: 1, episodeNumber: 1 };
	const answer = (status: number, body?: unknown) =>
		vi.fn(
			async (_url: RequestInfo | URL, _init?: RequestInit) =>
				new Response(body ? JSON.stringify(body) : null, { status }),
		);

	it("reads the intro in milliseconds", () => {
		expect(
			parseIntroDatabase({ intro: [{ start_ms: 228632, end_ms: 246528 }], credits: [] }),
		).toEqual({ start: 228.632, end: 246.528 });
		expect(parseIntroDatabase({ intro: [{ start_ms: null, end_ms: 58000 }] })).toEqual({
			start: 0,
			end: 58,
		});
		expect(parseIntroDatabase({ credits: [{ start_ms: 1, end_ms: null }] })).toBeNull();
		expect(parseIntroDatabase({ intro: [{ start_ms: 0, end_ms: 0 }] })).toBeNull();
	});

	it("looks the episode up by TMDB id, season, episode and length", async () => {
		const fetcher = answer(200, { intro: [{ start_ms: 5008, end_ms: 106018 }] });
		await expect(fetchIntroSegment(known, 3300, fetcher)).resolves.toEqual({
			start: 5.008,
			end: 106.018,
			source: "database",
		});
		expect(String(fetcher.mock.calls[0]?.[0])).toBe(
			"https://api.theintrodb.org/v4/media?tmdb_id=1396&season=1&episode=1&duration_ms=3300000",
		);
		// Cached: no second request.
		await fetchIntroSegment(known, 3300, fetcher);
		expect(fetcher).toHaveBeenCalledTimes(1);
	});

	it("remembers that an episode has no entry", async () => {
		const fetcher = answer(404);
		await expect(fetchIntroSegment(known, undefined, fetcher)).resolves.toBeNull();
		await fetchIntroSegment(known, undefined, fetcher);
		expect(fetcher).toHaveBeenCalledTimes(1);
	});

	it("asks again after a failure", async () => {
		const failing = answer(503);
		await expect(fetchIntroSegment(known, undefined, failing)).resolves.toBeNull();
		await fetchIntroSegment(known, undefined, failing);
		expect(failing).toHaveBeenCalledTimes(2);
	});

	it("needs a TMDB id and episode numbers", async () => {
		const fetcher = answer(200, {});
		await expect(fetchIntroSegment(episode, undefined, fetcher)).resolves.toBeNull();
		expect(fetcher).not.toHaveBeenCalled();
	});
});

describe("learnIntroFingerprint", () => {
	let state = 1;
	// mulberry32
	const noise = (seconds: number) =>
		Int32Array.from({ length: Math.round(seconds / FRAME_SECONDS) }, () => {
			state = (state + 0x6d2b79f5) >>> 0;
			let t = state;
			t = Math.imul(t ^ (t >>> 15), t | 1);
			t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
			return (t ^ (t >>> 14)) | 0;
		});
	const intro = noise(50);
	const season = (id: string) => ({ ...episode, id, seasonNumber: 2 });
	const opening = (coldOpen: number) =>
		Int32Array.from([...noise(coldOpen), ...intro, ...noise(200)]);

	it("finds the intro from two episodes of the season", () => {
		const first = season("iptv:ab12:ep:48491_1");
		const second = season("iptv:ab12:ep:48491_2");
		expect(wantsIntroFingerprint(first)).toBe(true);
		expect(learnIntroFingerprint(first, opening(30))).toBeNull();
		const found = learnIntroFingerprint(second, opening(75));
		expect(found?.source).toBe("fingerprint");
		expect(found?.start).toBeCloseTo(75, 0);
		expect(found!.end - found!.start).toBeCloseTo(50, 0);
		const listen = introFingerprintFor(season("iptv:ab12:ep:48491_3"));
		expect(listen?.head).toEqual(intro.subarray(0, INTRO_HEAD_FRAMES));
		expect(wantsIntroFingerprint(first)).toBe(false);
	});

	it("takes the intro's sound from an episode whose intro is known", () => {
		const known = season("iptv:ab12:ep:48491_9");
		learnIntroFingerprint(known, opening(20), { start: 20, end: 70, source: "database" });
		expect(introFingerprintFor(known)?.length).toBe(50);
	});
});
