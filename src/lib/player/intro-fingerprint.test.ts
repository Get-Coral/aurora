import { describe, expect, it } from "vitest";
import {
	decodeFingerprint,
	encodeFingerprint,
	FRAME_SECONDS,
	findCommonSegment,
} from "./intro-fingerprint";

/** A small seeded generator, so the fingerprints are the same every run. */
function random(seed: number) {
	// mulberry32: different seeds give unrelated sequences.
	let state = seed >>> 0;
	return () => {
		state = (state + 0x6d2b79f5) >>> 0;
		let t = state;
		t = Math.imul(t ^ (t >>> 15), t | 1);
		t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
		return (t ^ (t >>> 14)) | 0;
	};
}

function frames(seconds: number, seed: number) {
	const next = random(seed);
	return Int32Array.from({ length: Math.round(seconds / FRAME_SECONDS) }, () => next());
}

/** The same sound from another file: up to three bits differ in each frame. */
function reencoded(source: Int32Array, seed: number) {
	const next = random(seed);
	return source.map((hash) => {
		let noisy = hash;
		const flips = (next() >>> 0) % 4;
		for (let i = 0; i < flips; i++) noisy ^= 1 << (next() >>> 27);
		return noisy;
	});
}

function episode(coldOpen: number, intro: Int32Array, rest: number, seed: number) {
	return Int32Array.from([...frames(coldOpen, seed), ...intro, ...frames(rest, seed + 1)]);
}

const seconds = (frameCount: number) => frameCount * FRAME_SECONDS;

describe("findCommonSegment", () => {
	const intro = frames(52, 7);

	it("finds the intro two episodes share, after cold opens of any length", () => {
		const a = episode(40, intro, 300, 100);
		const b = episode(95, reencoded(intro, 3), 300, 200);
		const common = findCommonSegment(a, b);
		expect(common).not.toBeNull();
		expect(seconds(common!.startA)).toBeCloseTo(40, 0);
		expect(seconds(common!.startB)).toBeCloseTo(95, 0);
		expect(seconds(common!.frames)).toBeGreaterThan(50);
		expect(seconds(common!.frames)).toBeLessThan(54);
	});

	it("finds nothing in unrelated episodes", () => {
		expect(findCommonSegment(frames(400, 1), frames(400, 2))).toBeNull();
	});

	it("ignores a shared logo too short to be an intro", () => {
		const logo = frames(4, 9);
		const a = episode(0, logo, 300, 10);
		const b = episode(0, reencoded(logo, 4), 300, 20);
		expect(findCommonSegment(a, b)).toBeNull();
	});

	it("doesn't take shared silence for an intro", () => {
		const silence = new Int32Array(Math.round(60 / FRAME_SECONDS));
		expect(
			findCommonSegment(episode(30, silence, 200, 1), episode(50, silence, 200, 5)),
		).toBeNull();
	});
});

describe("fingerprint encoding", () => {
	it("round-trips through base64", () => {
		const source = frames(10, 3);
		expect(decodeFingerprint(encodeFingerprint(source))).toEqual(source);
	});

	it("reads little-endian hashes", () => {
		expect(
			decodeFingerprint(btoa(String.fromCharCode(1, 0, 0, 0, 0xff, 0xff, 0xff, 0xff))),
		).toEqual(Int32Array.from([1, -1]));
	});

	it("is empty for nothing or garbage", () => {
		expect(decodeFingerprint(undefined).length).toBe(0);
		expect(decodeFingerprint("%%%").length).toBe(0);
	});
});
