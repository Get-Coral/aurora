/**
 * Finding a series' intro from its sound. The Android app's native player
 * fingerprints the audio it plays (IntroFingerprinter.kt): one 32-bit hash
 * per frame of FRAME_SECONDS, from how the energy in 33 frequency bands
 * changes (Haitsma and Kalker's audio fingerprint). Silence hashes to 0.
 *
 * Two episodes of a season share their intro and little else in their first
 * minutes, so the longest stretch where their hashes agree is the intro.
 * Its first seconds then let the player recognise the intro live in every
 * other episode, wherever the cold open ends.
 */

/** 256 samples at 5512 Hz, as the native player hops. */
export const FRAME_SECONDS = 256 / 5512;
/** The first seconds (4.5) of an intro the player listens for. */
export const INTRO_HEAD_FRAMES = 96;
const MIN_INTRO_SECONDS = 15;
const MAX_INTRO_SECONDS = 4 * 60;
/** Frames agree when on average no more than this many of 32 bits differ. */
const MAX_BIT_ERRORS = 10;
/** Errors are averaged over this many frames, so a click doesn't break a match. */
const SMOOTHING = 16;
/** A run of agreeing frames survives this many frames that don't. */
const MAX_GAP = 16;
/** Shifts between the two episodes worth a closer look. */
const CANDIDATE_SHIFTS = 6;

export interface CommonSegment {
	/** Where the shared stretch starts in each episode, in frames. */
	startA: number;
	startB: number;
	frames: number;
}

function popcount(value: number) {
	let v = value - ((value >>> 1) & 0x55555555);
	v = (v & 0x33333333) + ((v >>> 2) & 0x33333333);
	return (((v + (v >>> 4)) & 0x0f0f0f0f) * 0x01010101) >>> 24;
}

/**
 * The longest stretch two fingerprints share, between 15 seconds and four
 * minutes long, or null. Exact hash matches vote for how far apart the
 * episodes are; the best few distances are then compared frame by frame.
 */
export function findCommonSegment(a: Int32Array, b: Int32Array): CommonSegment | null {
	const positions = new Map<number, number[]>();
	a.forEach((hash, index) => {
		if (hash === 0) return;
		const list = positions.get(hash);
		if (list) list.push(index);
		else positions.set(hash, [index]);
	});
	// Hashes one bit apart count too: the same sound in two files rarely
	// hashes exactly alike in every frame.
	const votes = new Map<number, number>();
	b.forEach((hash, index) => {
		if (hash === 0) return;
		for (let bit = -1; bit < 32; bit++) {
			const probe = bit < 0 ? hash : hash ^ (1 << bit);
			for (const position of positions.get(probe) ?? []) {
				const shift = position - index;
				votes.set(shift, (votes.get(shift) ?? 0) + 1);
			}
		}
	});
	// Frames don't line up exactly between files: try each shift's neighbours too.
	const shifts = new Set<number>();
	for (const [shift] of [...votes].sort((x, y) => y[1] - x[1]).slice(0, CANDIDATE_SHIFTS)) {
		shifts
			.add(shift - 1)
			.add(shift)
			.add(shift + 1);
	}

	let best: CommonSegment | null = null;
	for (const shift of shifts) {
		const run = longestRun(a, b, shift);
		if (run && (!best || run.frames > best.frames)) best = run;
	}
	if (!best) return null;
	const seconds = best.frames * FRAME_SECONDS;
	return seconds >= MIN_INTRO_SECONDS && seconds <= MAX_INTRO_SECONDS ? best : null;
}

/** The longest stretch where `b[i]` agrees with `a[i + shift]`. */
function longestRun(a: Int32Array, b: Int32Array, shift: number): CommonSegment | null {
	const from = Math.max(0, -shift);
	const to = Math.min(b.length, a.length - shift);
	if (to - from < SMOOTHING) return null;
	const errors = new Float64Array(to - from);
	for (let i = from; i < to; i++) {
		const x = a[i + shift]!;
		const y = b[i]!;
		errors[i - from] = x === 0 || y === 0 ? 32 : popcount(x ^ y);
	}
	let best: { start: number; end: number } | null = null;
	let runStart = -1;
	let lastGood = -1;
	let sum = 0;
	for (let i = 0; i < errors.length; i++) {
		sum += errors[i]!;
		if (i >= SMOOTHING) sum -= errors[i - SMOOTHING]!;
		const window = Math.min(i + 1, SMOOTHING);
		// The window ends at i: credit the frame in its middle.
		const centre = i - Math.floor(window / 2);
		if (sum / window <= MAX_BIT_ERRORS) {
			if (runStart < 0 || centre - lastGood > MAX_GAP) runStart = centre;
			lastGood = centre;
			if (!best || lastGood - runStart > best.end - best.start) {
				best = { start: runStart, end: lastGood };
			}
		}
	}
	if (!best) return null;
	// Averaging blurs the edges: trim frames there that don't agree themselves.
	while (best.start < best.end && errors[best.start]! > MAX_BIT_ERRORS) best.start++;
	while (best.end > best.start && errors[best.end]! > MAX_BIT_ERRORS) best.end--;
	return {
		startA: best.start + from + shift,
		startB: best.start + from,
		frames: best.end - best.start + 1,
	};
}

export function encodeFingerprint(frames: Int32Array) {
	const bytes = new Uint8Array(frames.buffer, frames.byteOffset, frames.byteLength);
	let binary = "";
	for (let i = 0; i < bytes.length; i += 0x8000) {
		binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
	}
	return btoa(binary);
}

/** Little-endian 32-bit hashes, as the native player and encodeFingerprint write them. */
export function decodeFingerprint(value: string | null | undefined): Int32Array {
	if (!value) return new Int32Array(0);
	try {
		const binary = atob(value);
		const view = new DataView(new ArrayBuffer(binary.length - (binary.length % 4)));
		for (let i = 0; i < view.byteLength; i++) view.setUint8(i, binary.charCodeAt(i));
		const frames = new Int32Array(view.byteLength / 4);
		for (let i = 0; i < frames.length; i++) frames[i] = view.getInt32(i * 4, true);
		return frames;
	} catch {
		return new Int32Array(0);
	}
}
