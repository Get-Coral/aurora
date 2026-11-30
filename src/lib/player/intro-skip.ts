/**
 * "Skip intro" for IPTV episodes. Providers don't say where an intro starts
 * or ends, so Aurora puts it together from what costs the provider nothing
 * (no second connection: most IPTV accounts allow one), best first:
 *
 * 1. TheIntroDB, a free community database of intro timestamps, looked up by
 *    the series' TMDB id (Xtream panels send it), season and episode.
 * 2. The file's own chapters ("Intro", "Opening"), which the Android app's
 *    native player reads from the bytes it downloads anyway.
 * 3. The intro's sound: the native player fingerprints the audio it plays.
 *    Two episodes of a season share their intro, so the stretch their
 *    fingerprints share is the intro (intro-fingerprint.ts); from then on the
 *    player recognises it live in the other episodes, after any cold open.
 * 4. Otherwise a guess: the button shows in the first minutes and jumps a
 *    typical intro ahead. When the viewer nudges the picture right after a
 *    skip (−15s, +30s, the time bar), where they settle becomes that series'
 *    intro length, and where they pressed tells how late its intro may start.
 */

import { iptvSeriesIdOf } from "../iptv/ids";
import type { MediaItem } from "../media";
import {
	decodeFingerprint,
	encodeFingerprint,
	FRAME_SECONDS,
	findCommonSegment,
	INTRO_HEAD_FRAMES,
} from "./intro-fingerprint";

/** A typical TV intro, used until the viewer teaches Aurora this series'. */
export const DEFAULT_INTRO_SECONDS = 85;
/** The button shows this long into an episode, or longer for a late intro. */
const DEFAULT_WINDOW_SECONDS = 5 * 60;
/** How long after a known intro start the button stays. */
const LATE_START_MARGIN_SECONDS = 90;
/** Not over the very first frames: those are a logo or a recap's title. */
export const INTRO_WINDOW_START_SECONDS = 5;
/** Seeks this soon after a skip correct it. */
export const INTRO_CORRECTION_SECONDS = 20;
const MIN_INTRO_SECONDS = 15;
const MAX_INTRO_SECONDS = 4 * 60;

const STORAGE_KEY = "aurora:intro-skip";
const DATABASE_KEY = "aurora:intro-database";
const FINGERPRINT_KEY = "aurora:intro-fingerprints";
const DATABASE_URL = "https://api.theintrodb.org/v4/media";
const DATABASE_TIMEOUT_MS = 3_000;
const DAY_MS = 24 * 60 * 60 * 1000;
/** Found timestamps rarely change; a missing one may be added by someone soon. */
const DATABASE_HIT_TTL_MS = 30 * DAY_MS;
const DATABASE_MISS_TTL_MS = 3 * DAY_MS;
const MAX_DATABASE_ENTRIES = 500;
/** Seasons whose fingerprints are kept (a reference is up to 70 kB, until the intro is found). */
const MAX_FINGERPRINT_SEASONS = 20;
/** Less of an episode than this can't show a 15-second intro twice. */
const MIN_REFERENCE_SECONDS = 60;

type IntroItem = Pick<
	MediaItem,
	"id" | "type" | "source" | "seriesId" | "seriesTmdbId" | "seasonNumber" | "episodeNumber"
>;

export interface IntroSkipMemory {
	/** How far the skip jumps, in seconds. */
	length: number;
	/** Where the viewer last pressed it, in seconds. */
	start?: number;
}

/** Where an episode's intro is, in seconds, and how Aurora knows. */
export interface IntroSegment {
	start: number;
	end: number;
	source: "database" | "chapters" | "fingerprint";
}

export interface IntroSkipPlan {
	/** The series the memory belongs to. */
	key: string;
	length: number;
	/** The button shows between these two points, in seconds. */
	from: number;
	until: number;
	/** The intro itself, when known: the skip lands on its end. */
	segment?: IntroSegment;
}

/** The series an IPTV episode belongs to, which its intro is shared by. */
export function introSkipKey(item: Pick<MediaItem, "id" | "type" | "source" | "seriesId">) {
	if (item.source !== "iptv" || item.type !== "episode") return null;
	return item.seriesId ?? iptvSeriesIdOf(item.id);
}

/** Intros change between seasons more often than within one. */
export function introSeasonKey(item: IntroItem) {
	const series = introSkipKey(item);
	return series ? `${series}:s${item.seasonNumber ?? 1}` : null;
}

function readStore<T>(key: string): Record<string, T> {
	try {
		const parsed = JSON.parse(window.localStorage.getItem(key) ?? "{}");
		return parsed && typeof parsed === "object" ? parsed : {};
	} catch {
		return {};
	}
}

/** Saves a store, dropping its oldest entries (by `at`) beyond `limit`. */
function writeStore<T extends object>(key: string, all: Record<string, T>, limit?: number) {
	try {
		let entries = Object.entries(all);
		if (limit && entries.length > limit) {
			const at = (entry: T) => (entry as { at?: number }).at ?? 0;
			entries = entries.sort((a, b) => at(b[1]) - at(a[1])).slice(0, limit);
		}
		window.localStorage.setItem(key, JSON.stringify(Object.fromEntries(entries)));
	} catch {
		// Private mode or a full store: the guess still works.
	}
}

export function introSkipPlan(
	item: Pick<MediaItem, "id" | "type" | "source" | "seriesId">,
	segment?: IntroSegment | null,
): IntroSkipPlan | null {
	const key = introSkipKey(item);
	if (!key) return null;
	if (segment) {
		return {
			key,
			length: segment.end - segment.start,
			from: segment.start,
			// Not over the intro's last second: skipping it gains nothing.
			until: Math.max(segment.start + 1, segment.end - 1),
			segment,
		};
	}
	const memory =
		typeof window === "undefined" ? undefined : readStore<IntroSkipMemory>(STORAGE_KEY)[key];
	const length = clampLength(memory?.length ?? DEFAULT_INTRO_SECONDS);
	const until = Math.max(DEFAULT_WINDOW_SECONDS, (memory?.start ?? 0) + LATE_START_MARGIN_SECONDS);
	return { key, length, from: INTRO_WINDOW_START_SECONDS, until };
}

export function showsIntroSkip(plan: IntroSkipPlan | null, seconds: number) {
	return plan != null && seconds >= plan.from && seconds < plan.until;
}

/** Where "Skip intro" pressed at `seconds` lands. */
export function introSkipTarget(plan: IntroSkipPlan, seconds: number) {
	return plan.segment ? plan.segment.end : seconds + plan.length;
}

/**
 * What a skip taught: pressed at `start`, the viewer settled on `end`. A
 * settled point before the press (they went back to watch) teaches nothing.
 */
export function learnIntroSkip(start: number, end: number): IntroSkipMemory | null {
	if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) return null;
	return { length: clampLength(end - start), start: Math.max(0, Math.round(start)) };
}

export function rememberIntroSkip(key: string, memory: IntroSkipMemory) {
	const all = readStore<IntroSkipMemory>(STORAGE_KEY);
	all[key] = { length: clampLength(memory.length), start: memory.start };
	writeStore(STORAGE_KEY, all);
}

function clampLength(seconds: number) {
	if (!Number.isFinite(seconds)) return DEFAULT_INTRO_SECONDS;
	return Math.round(Math.min(MAX_INTRO_SECONDS, Math.max(MIN_INTRO_SECONDS, seconds)));
}

function validSegment(start: number, end: number) {
	const length = end - start;
	return (
		Number.isFinite(start) &&
		Number.isFinite(end) &&
		start >= 0 &&
		length >= 5 &&
		length <= MAX_INTRO_SECONDS + 60
	);
}

// ---- TheIntroDB ----------------------------------------------------------

interface DatabaseEntry {
	start?: number;
	end?: number;
	at: number;
}

/** TheIntroDB's answer: `intro` is a list of `{ start_ms, end_ms }`. */
export function parseIntroDatabase(body: unknown): { start: number; end: number } | null {
	const intro = (body as { intro?: unknown } | null)?.intro;
	if (!Array.isArray(intro)) return null;
	for (const entry of intro) {
		const start = Number((entry as { start_ms?: unknown })?.start_ms ?? 0) / 1000;
		const end = Number((entry as { end_ms?: unknown })?.end_ms) / 1000;
		if (validSegment(start, end)) return { start, end };
	}
	return null;
}

/**
 * The episode's intro from TheIntroDB, or null (unknown series, no entry,
 * offline). Answers are cached, misses for a few days. The request carries
 * only TMDB, season, episode and the file's length, which picks the release.
 */
/** Lookups on their way, so the web and native players share one request. */
const pending = new Map<string, Promise<IntroSegment | null>>();

export function fetchIntroSegment(
	item: IntroItem,
	durationSeconds?: number,
	fetcher: typeof fetch = (input, init) => fetch(input, init),
): Promise<IntroSegment | null> {
	const key = `${item.seriesTmdbId}:${item.seasonNumber}:${item.episodeNumber}`;
	const running = pending.get(key);
	if (running) return running;
	const lookup = lookUpIntroSegment(item, durationSeconds, fetcher).finally(() =>
		pending.delete(key),
	);
	pending.set(key, lookup);
	return lookup;
}

async function lookUpIntroSegment(
	item: IntroItem,
	durationSeconds: number | undefined,
	fetcher: typeof fetch,
): Promise<IntroSegment | null> {
	const tmdb = item.seriesTmdbId;
	const season = item.seasonNumber;
	const episode = item.episodeNumber;
	if (!introSkipKey(item) || !tmdb || !season || !episode) return null;
	const cacheKey = `${tmdb}:${season}:${episode}`;
	const cache = readStore<DatabaseEntry>(DATABASE_KEY);
	const cached = cache[cacheKey];
	if (cached) {
		const found = cached.start != null && cached.end != null;
		const age = Date.now() - cached.at;
		if (age < (found ? DATABASE_HIT_TTL_MS : DATABASE_MISS_TTL_MS)) {
			return found ? { start: cached.start!, end: cached.end!, source: "database" } : null;
		}
	}

	const url = new URL(DATABASE_URL);
	url.search = new URLSearchParams({
		tmdb_id: String(tmdb),
		season: String(season),
		episode: String(episode),
		...(durationSeconds && durationSeconds > 0
			? { duration_ms: String(Math.round(durationSeconds * 1000)) }
			: {}),
	}).toString();
	let found: { start: number; end: number } | null;
	try {
		const controller = new AbortController();
		const timer = setTimeout(() => controller.abort(), DATABASE_TIMEOUT_MS);
		const response = await fetcher(url.href, {
			headers: { Accept: "application/json" },
			signal: controller.signal,
		}).finally(() => clearTimeout(timer));
		// 404: nothing for this title; 400: an episode TheIntroDB doesn't know.
		if (response.status === 404 || response.status === 400) found = null;
		else if (!response.ok) return null;
		else found = parseIntroDatabase(await response.json());
	} catch {
		return null;
	}
	cache[cacheKey] = { ...(found ?? {}), at: Date.now() };
	writeStore(DATABASE_KEY, cache, MAX_DATABASE_ENTRIES);
	return found ? { ...found, source: "database" } : null;
}

// ---- Fingerprints ----------------------------------------------------------

interface SeasonFingerprint {
	/** The intro's first seconds, which the player listens for. */
	head?: string;
	/** The intro's length in seconds. */
	length?: number;
	/** An episode's opening minutes, kept until another episode shares an intro with it. */
	reference?: { episodeId: string; frames: string };
	at: number;
}

/** What the native player listens for in this episode, once the season's intro is known. */
export function introFingerprintFor(item: IntroItem): { head: Int32Array; length: number } | null {
	const key = introSeasonKey(item);
	if (!key) return null;
	const entry = readStore<SeasonFingerprint>(FINGERPRINT_KEY)[key];
	const head = decodeFingerprint(entry?.head);
	return head.length && entry?.length ? { head, length: entry.length } : null;
}

/**
 * Learns from the opening minutes the native player fingerprinted (from the
 * start of the episode). With the intro known for this episode (database,
 * chapters, or recognised live), its first seconds become what the player
 * listens for. Otherwise the fingerprint is compared with another episode's.
 * Returns the intro found in this episode, if any.
 */
export function learnIntroFingerprint(
	item: IntroItem,
	frames: Int32Array,
	segment?: IntroSegment | null,
): IntroSegment | null {
	const key = introSeasonKey(item);
	if (!key || frames.length * FRAME_SECONDS < 30) return null;
	const all = readStore<SeasonFingerprint>(FINGERPRINT_KEY);
	const entry: SeasonFingerprint = { ...all[key], at: Date.now() };
	const save = () => {
		all[key] = entry;
		writeStore(FINGERPRINT_KEY, all, MAX_FINGERPRINT_SEASONS);
	};

	if (segment) {
		const start = Math.round(segment.start / FRAME_SECONDS);
		const head = frames.subarray(start, start + INTRO_HEAD_FRAMES);
		// A head of silence would match every quiet moment.
		const sounding = head.filter((hash) => hash !== 0).length;
		if (head.length === INTRO_HEAD_FRAMES && sounding >= INTRO_HEAD_FRAMES * 0.75) {
			entry.head = encodeFingerprint(Int32Array.from(head));
			entry.length = segment.end - segment.start;
			entry.reference = undefined;
			save();
		}
		return segment;
	}
	if (entry.head) return null;

	const reference = entry.reference;
	if (reference && reference.episodeId !== item.id) {
		const common = findCommonSegment(decodeFingerprint(reference.frames), frames);
		if (common) {
			entry.head = encodeFingerprint(
				Int32Array.from(frames.subarray(common.startB, common.startB + INTRO_HEAD_FRAMES)),
			);
			entry.length = common.frames * FRAME_SECONDS;
			entry.reference = undefined;
			save();
			return {
				start: common.startB * FRAME_SECONDS,
				end: (common.startB + common.frames) * FRAME_SECONDS,
				source: "fingerprint",
			};
		}
	}
	// Keep the longer of the two openings for the next episode to compare with.
	const kept = reference ? decodeFingerprint(reference.frames).length : 0;
	if (frames.length * FRAME_SECONDS >= MIN_REFERENCE_SECONDS && frames.length >= kept) {
		entry.reference = { episodeId: item.id, frames: encodeFingerprint(frames) };
		save();
	}
	return null;
}

/** Whether the player should fingerprint this episode's opening for the season. */
export function wantsIntroFingerprint(item: IntroItem) {
	return introSeasonKey(item) != null && introFingerprintFor(item) == null;
}
