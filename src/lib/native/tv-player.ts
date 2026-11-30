/**
 * The native player of the Android app (the AuroraPlayer plugin, Media3
 * ExoPlayer). The WebView plays provider files with Chromium's decoders,
 * which leave out Dolby audio (AC3/E-AC3: no sound at all) and let the sound
 * drift away from the picture in some MKV files. On Android TVs, phones and
 * tablets, IPTV films and episodes are handed to the native player instead.
 * It uses the device's own decoders (passing Dolby through to the TV or
 * receiver), and FFmpeg's where the device has none, as on most phones.
 *
 * Episodes get the web player's extras there too: the next episode (the
 * player closes saying so, and the web player opens it), "Skip intro" (the
 * player also finds intros itself: see src/lib/player/intro-skip.ts), and
 * the subtitles found online, which the player asks the web app for when
 * the viewer picks one (only the web app can download them).
 */
import { type ClientPlatform, getClientPlaybackContext } from "../platform";
import { decodeFingerprint, encodeFingerprint } from "../player/intro-fingerprint";
import { isNativeShell } from "../runtime-mode";
import { nativeArtworkUrl } from "./artwork";

/** The player's words, in the web app's language. */
export interface TvPlayerLabels {
	nowPlaying: string;
	close: string;
	skipBack: string;
	skipForward: string;
	audioTrack: string;
	subtitles: string;
	subtitlesOff: string;
	subtitlesOnline: string;
	subtitlesError: string;
	/** With `{number}` where the track number goes. */
	trackNumber: string;
	nextEpisode: string;
	upNext: string;
	/** With `{count}` where the seconds go. */
	autoplayCountdown: string;
	autoplayCancel: string;
	skipIntro: string;
}

/** A subtitle found online, downloaded only when the viewer picks it. */
export interface TvPlayerOnlineSubtitle {
	id: string;
	label: string;
	language?: string;
}

export interface TvPlayerRequest {
	itemId: string;
	title: string;
	/** The line under the title: the series and episode. */
	subtitle?: string;
	/** BCP 47 tag the player names audio and subtitle languages in. */
	locale: string;
	labels: TvPlayerLabels;
	/** Absolute URL the native player can fetch without cookies. */
	url: string;
	/** Where to start, in seconds. */
	positionSeconds: number;
	durationSeconds?: number;
	/** "hls" when the URL is a playlist the player can't tell from its path. */
	format?: "hls" | "ts" | "file";
	/** Tried when the main URL fails. */
	fallbackUrl?: string;
	/** Shown while the stream loads, until the film's first frame. */
	artworkUrl?: string;
	/** A live channel: starts at the live edge, no time bar or skips. */
	live?: boolean;
	/** The episode after this one: a "Next episode" button and an up next countdown. */
	next?: { title: string; subtitle?: string };
	/** "Skip intro" as a guess: jumps `lengthSeconds`, shown between `fromSeconds` and `untilSeconds`. */
	introSkip?: { lengthSeconds: number; fromSeconds: number; untilSeconds: number };
	/** The intro, when TheIntroDB knows it: the button covers it and lands on its end. */
	introSegment?: { startSeconds: number; endSeconds: number };
	/** The season's intro sound (its first seconds) to listen for, and the intro's length. */
	introListen?: { head: Int32Array; lengthSeconds: number };
	/** Fingerprint the episode's opening minutes, for learning the season's intro. */
	introCollect?: boolean;
	onlineSubtitles?: TvPlayerOnlineSubtitle[];
	/** The WebVTT text of an online subtitle the viewer picked. */
	loadOnlineSubtitle?: (id: string) => Promise<string>;
}

export interface TvPlayerResult {
	/** Where the viewer stopped, or null when the player could not tell. */
	positionSeconds: number | null;
	/** The stream's own length when the player learned it, in seconds. */
	durationSeconds: number | null;
	/** The film played to its end. */
	ended: boolean;
	/** The viewer asked for the next episode (or let the countdown run out). */
	next: boolean;
	/** Where the guessed "Skip intro" was pressed and where the viewer settled after it. */
	introSkip?: { startSeconds: number; endSeconds: number };
	/** The intro the player knew exactly, and from where. */
	introSegment?: {
		startSeconds: number;
		endSeconds: number;
		source: "database" | "chapters" | "fingerprint";
	};
	/** The opening minutes' fingerprint, when asked to collect it. */
	fingerprint?: Int32Array;
	/** Set when the player gave up on the stream. */
	error?: string;
}

interface NativeTvPlayerResult {
	positionMs: number;
	durationMs?: number;
	ended: boolean;
	next?: boolean;
	introStartMs?: number;
	introEndMs?: number;
	introSegmentStartMs?: number;
	introSegmentEndMs?: number;
	introSegmentSource?: string;
	fingerprint?: string;
	error?: string;
}

interface AuroraPlayerPlugin {
	open(options: {
		itemId: string;
		title: string;
		subtitle: string;
		locale: string;
		labels: TvPlayerLabels;
		url: string;
		positionMs: number;
		durationMs: number;
		format: string;
		fallbackUrl: string;
		userAgent: string;
		artworkUrl: string;
		live: boolean;
		nextTitle: string;
		nextSubtitle: string;
		introLengthMs: number;
		introFromMs: number;
		introUntilMs: number;
		introSegmentStartMs: number;
		introSegmentEndMs: number;
		introHead: string;
		introHeadLengthMs: number;
		introCollect: boolean;
		onlineSubtitles: TvPlayerOnlineSubtitle[];
	}): Promise<NativeTvPlayerResult>;
	provideOnlineSubtitle(options: { requestId: string; content?: string }): Promise<void>;
	addListener(
		event: "onlineSubtitleRequest",
		listener: (request: { requestId: string; id: string }) => void,
	): Promise<{ remove: () => Promise<void> }>;
}

/** The parts of an IPTV session that decide whether the native player takes it. */
export interface TvPlayerCandidate {
	live: boolean;
	format: "hls" | "ts" | "file";
}

/**
 * Films and episodes only: live channels play well in the WebView (hls.js,
 * mpegts.js), and the channel list and zapping live there. A channel whose
 * only audio is Dolby moves here once the web player finds that out.
 */
export function shouldUseTvPlayer(session: TvPlayerCandidate) {
	return !session.live && session.format === "file";
}

export function toTvPlayerResult(native: NativeTvPlayerResult): TvPlayerResult {
	const position = Number(native.positionMs);
	const duration = Number(native.durationMs);
	const introStart = Number(native.introStartMs);
	const introEnd = Number(native.introEndMs);
	const segmentStart = Number(native.introSegmentStartMs);
	const segmentEnd = Number(native.introSegmentEndMs);
	const segmentSource = native.introSegmentSource;
	const fingerprint = decodeFingerprint(native.fingerprint);
	return {
		positionSeconds: Number.isFinite(position) && position >= 0 ? position / 1000 : null,
		durationSeconds: Number.isFinite(duration) && duration > 0 ? duration / 1000 : null,
		ended: native.ended === true,
		next: native.next === true,
		...(Number.isFinite(introStart) && introStart >= 0 && Number.isFinite(introEnd) && introEnd >= 0
			? { introSkip: { startSeconds: introStart / 1000, endSeconds: introEnd / 1000 } }
			: {}),
		...((segmentSource === "database" ||
			segmentSource === "chapters" ||
			segmentSource === "fingerprint") &&
		segmentStart >= 0 &&
		segmentEnd > segmentStart
			? {
					introSegment: {
						startSeconds: segmentStart / 1000,
						endSeconds: segmentEnd / 1000,
						source: segmentSource,
					},
				}
			: {}),
		...(fingerprint.length ? { fingerprint } : {}),
		...(native.error ? { error: native.error } : {}),
	};
}

/**
 * The Android app's own platforms. Not the Quest: its panel has the immersive
 * theater for the same job.
 */
const NATIVE_PLAYER_PLATFORMS = new Set<ClientPlatform>(["android-tv", "android"]);

export function hasNativePlayer(platform: ClientPlatform) {
	return NATIVE_PLAYER_PLATFORMS.has(platform);
}

// Wrapped in an object: a Capacitor plugin is a proxy that answers every
// property, `then` included, so resolving a promise with it directly makes
// JavaScript treat it as a thenable and call the missing native `then()`.
let plugin: Promise<{ player: AuroraPlayerPlugin } | null> | null = null;

function loadPlugin(): Promise<{ player: AuroraPlayerPlugin } | null> {
	plugin ??= (async () => {
		if (!isNativeShell() || !hasNativePlayer(getClientPlaybackContext().platform)) return null;
		const { Capacitor, registerPlugin } = await import("@capacitor/core");
		// App versions from before the native player don't have it.
		if (!Capacitor.isPluginAvailable("AuroraPlayer")) return null;
		return { player: registerPlugin<AuroraPlayerPlugin>("AuroraPlayer") };
	})().catch(() => null);
	return plugin;
}

export async function isTvPlayerAvailable(): Promise<boolean> {
	return (await loadPlugin()) != null;
}

/** Plays the stream full screen and resolves once the viewer is back. */
export async function playInTvPlayer(request: TvPlayerRequest): Promise<TvPlayerResult> {
	const loaded = await loadPlugin();
	if (!loaded) throw new Error("The native player is not available on this device");
	const { player } = loaded;
	const { loadOnlineSubtitle } = request;
	// Older app versions have no online subtitles: they never ask.
	const subtitleRequests =
		request.onlineSubtitles?.length && loadOnlineSubtitle
			? await player
					.addListener("onlineSubtitleRequest", ({ requestId, id }) => {
						loadOnlineSubtitle(id)
							.catch(() => undefined)
							.then((content) => player.provideOnlineSubtitle({ requestId, content }))
							.catch(() => undefined);
					})
					.catch(() => null)
			: null;
	try {
		return toTvPlayerResult(await openPlayer(player, request));
	} finally {
		await subtitleRequests?.remove().catch(() => undefined);
	}
}

function openPlayer(player: AuroraPlayerPlugin, request: TvPlayerRequest) {
	return player.open({
		itemId: request.itemId,
		title: request.title,
		subtitle: request.subtitle ?? "",
		locale: request.locale,
		labels: request.labels,
		url: new URL(request.url, window.location.href).toString(),
		positionMs: Math.max(0, Math.round(request.positionSeconds * 1000)),
		durationMs: Math.max(0, Math.round((request.durationSeconds ?? 0) * 1000)),
		format: request.format ?? "",
		fallbackUrl: request.fallbackUrl
			? new URL(request.fallbackUrl, window.location.href).toString()
			: "",
		// Some IPTV providers turn away players they don't know; the native
		// player introduces itself the way the WebView does.
		userAgent: navigator.userAgent,
		artworkUrl: nativeArtworkUrl(request.artworkUrl) ?? "",
		live: request.live === true,
		nextTitle: request.next?.title ?? "",
		nextSubtitle: request.next?.subtitle ?? "",
		introLengthMs: Math.round((request.introSkip?.lengthSeconds ?? 0) * 1000),
		introFromMs: Math.round((request.introSkip?.fromSeconds ?? 0) * 1000),
		introUntilMs: Math.round((request.introSkip?.untilSeconds ?? 0) * 1000),
		introSegmentStartMs: request.introSegment
			? Math.round(request.introSegment.startSeconds * 1000)
			: -1,
		introSegmentEndMs: request.introSegment
			? Math.round(request.introSegment.endSeconds * 1000)
			: -1,
		introHead: request.introListen ? encodeFingerprint(request.introListen.head) : "",
		introHeadLengthMs: Math.round((request.introListen?.lengthSeconds ?? 0) * 1000),
		introCollect: request.introCollect === true,
		onlineSubtitles: (request.onlineSubtitles ?? []).map(({ id, label, language }) => ({
			id,
			label,
			language: language ?? "",
		})),
	});
}
