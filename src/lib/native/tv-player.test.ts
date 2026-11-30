import { describe, expect, it } from "vitest";
import { hasNativePlayer, shouldUseTvPlayer, toTvPlayerResult } from "./tv-player";

describe("shouldUseTvPlayer", () => {
	it("takes IPTV films and episodes", () => {
		expect(shouldUseTvPlayer({ live: false, format: "file" })).toBe(true);
	});

	it("leaves live channels to the WebView player", () => {
		expect(shouldUseTvPlayer({ live: true, format: "hls" })).toBe(false);
		expect(shouldUseTvPlayer({ live: true, format: "ts" })).toBe(false);
	});

	it("leaves provider HLS to the WebView player", () => {
		expect(shouldUseTvPlayer({ live: false, format: "hls" })).toBe(false);
	});
});

describe("toTvPlayerResult", () => {
	it("turns milliseconds into seconds", () => {
		expect(toTvPlayerResult({ positionMs: 90_500, durationMs: 3_600_000, ended: false })).toEqual({
			positionSeconds: 90.5,
			durationSeconds: 3600,
			ended: false,
			next: false,
		});
	});

	it("has no position when the player could not tell", () => {
		expect(toTvPlayerResult({ positionMs: -1, ended: false })).toEqual({
			positionSeconds: null,
			durationSeconds: null,
			ended: false,
			next: false,
		});
	});

	it("keeps the end and an error", () => {
		expect(
			toTvPlayerResult({ positionMs: 0, durationMs: 0, ended: true, error: "ERROR_CODE_IO" }),
		).toEqual({
			positionSeconds: 0,
			durationSeconds: null,
			ended: true,
			next: false,
			error: "ERROR_CODE_IO",
		});
	});

	it("says when the viewer went on to the next episode", () => {
		expect(toTvPlayerResult({ positionMs: 0, ended: true, next: true }).next).toBe(true);
	});

	it("keeps the intro the player knew and the fingerprint it collected", () => {
		const result = toTvPlayerResult({
			positionMs: 0,
			ended: false,
			introSegmentStartMs: 62_000,
			introSegmentEndMs: 118_000,
			introSegmentSource: "chapters",
			fingerprint: btoa(String.fromCharCode(1, 0, 0, 0, 2, 0, 0, 0)),
		});
		expect(result.introSegment).toEqual({ startSeconds: 62, endSeconds: 118, source: "chapters" });
		expect(result.fingerprint).toEqual(Int32Array.from([1, 2]));
		expect(
			toTvPlayerResult({ positionMs: 0, ended: false, introSegmentSource: "elsewhere" })
				.introSegment,
		).toBeUndefined();
	});

	it("keeps where the viewer skipped the intro", () => {
		expect(
			toTvPlayerResult({ positionMs: 0, ended: false, introStartMs: 62_000, introEndMs: 118_500 })
				.introSkip,
		).toEqual({ startSeconds: 62, endSeconds: 118.5 });
		expect(
			toTvPlayerResult({ positionMs: 0, ended: false, introStartMs: -1, introEndMs: -1 }).introSkip,
		).toBeUndefined();
	});
});

describe("hasNativePlayer", () => {
	it("is the Android app on TVs, phones and tablets", () => {
		expect(hasNativePlayer("android-tv")).toBe(true);
		expect(hasNativePlayer("android")).toBe(true);
	});

	it("leaves the Quest (its theater), iOS and browsers alone", () => {
		expect(hasNativePlayer("quest")).toBe(false);
		expect(hasNativePlayer("ios")).toBe(false);
		expect(hasNativePlayer("other")).toBe(false);
	});
});
