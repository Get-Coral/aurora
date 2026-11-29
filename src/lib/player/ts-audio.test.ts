import { describe, expect, it } from "vitest";
import { silentDolbyAudio, tsAudioCodecs } from "./ts-audio";

/** One 188-byte packet carrying a PSI section on `pid`. */
function psiPacket(pid: number, section: number[]) {
	const packet = new Uint8Array(188).fill(0xff);
	packet.set([0x47, 0x40 | (pid >> 8), pid & 0xff, 0x10, 0x00, ...section]);
	return packet;
}

/** A section with its length filled in and a dummy CRC. */
function section(tableId: number, body: number[]) {
	const length = body.length + 4;
	return [tableId, 0xb0 | (length >> 8), length & 0xff, ...body, 0, 0, 0, 0];
}

const pat = psiPacket(0, section(0x00, [0x00, 0x01, 0xc1, 0x00, 0x00, 0x00, 0x01, 0xe1, 0x00]));

function pmt(streams: { type: number; pid: number; descriptors?: number[] }[]) {
	const es = streams.flatMap(({ type, pid, descriptors = [] }) => [
		type,
		0xe0 | (pid >> 8),
		pid & 0xff,
		0xf0 | (descriptors.length >> 8),
		descriptors.length & 0xff,
		...descriptors,
	]);
	return psiPacket(
		0x100,
		section(0x02, [0x00, 0x01, 0xc1, 0x00, 0x00, 0xe1, 0x00, 0xf0, 0x00, ...es]),
	);
}

function stream(...packets: Uint8Array[]) {
	const bytes = new Uint8Array(packets.length * 188);
	for (const [index, packet] of packets.entries()) bytes.set(packet, index * 188);
	return bytes;
}

const HEVC = { type: 0x24, pid: 0x101 };

describe("MPEG-TS audio", () => {
	it("reads AC-3 and E-AC-3 from ATSC stream types and DVB descriptors", () => {
		expect(tsAudioCodecs(stream(pat, pmt([HEVC, { type: 0x81, pid: 0x102 }])))).toEqual(["ac-3"]);
		expect(
			tsAudioCodecs(
				stream(
					pat,
					pmt([
						HEVC,
						{
							type: 0x06,
							pid: 0x102,
							descriptors: [0x0a, 0x04, 0x65, 0x6e, 0x67, 0x00, 0x7a, 0x01, 0x00],
						},
						{ type: 0x06, pid: 0x103, descriptors: [0x6a, 0x01, 0x00] },
						{ type: 0x06, pid: 0x104, descriptors: [0x59, 0x00] },
					]),
				),
			),
		).toEqual(["ec-3", "ac-3"]);
	});

	it("reads AAC and MPEG audio, and finds packets after leading garbage", () => {
		const bytes = stream(pat, pmt([HEVC, { type: 0x0f, pid: 0x102 }, { type: 0x03, pid: 0x103 }]));
		const shifted = new Uint8Array(bytes.length + 7);
		shifted.set(bytes, 7);
		expect(tsAudioCodecs(shifted)).toEqual(["aac", "mpeg"]);
	});

	it("finds nothing in what isn't MPEG-TS", () => {
		expect(tsAudioCodecs(new Uint8Array(1000))).toEqual([]);
		expect(tsAudioCodecs(new TextEncoder().encode("#EXTM3U\n#EXT-X-VERSION:3\n"))).toEqual([]);
	});

	it("flags Dolby-only audio the browser can't decode", () => {
		const none = () => false;
		expect(silentDolbyAudio(["ac-3"], none)).toBe("ac-3");
		expect(silentDolbyAudio(["ec-3", "ac-3"], none)).toBe("ec-3");
		// Another track hls.js can play instead, or a browser with Dolby.
		expect(silentDolbyAudio(["ac-3", "aac"], none)).toBeNull();
		expect(silentDolbyAudio(["ac-3"], () => true)).toBeNull();
		expect(silentDolbyAudio([], none)).toBeNull();
	});
});
