/**
 * The audio a live MPEG-TS stream carries, read from its program map table.
 *
 * hls.js leaves out audio it can't hand to the browser (AC-3, E-AC-3) without
 * a word: the channel plays without sound, and no event says why. The first
 * segment's PMT does say, so the player can send such channels to a player
 * that decodes Dolby (the Android app's native player).
 */
export type TsAudioCodec = "aac" | "mpeg" | "ac-3" | "ec-3";

const PACKET = 188;
const SYNC = 0x47;

/** Where the packets start: two sync bytes a packet apart. */
function firstPacket(bytes: Uint8Array) {
	const limit = Math.min(bytes.length - PACKET, PACKET * 4);
	for (let offset = 0; offset <= limit; offset++) {
		if (bytes[offset] === SYNC && bytes[offset + PACKET] === SYNC) return offset;
	}
	return -1;
}

/** The section in a packet that starts one (payload_unit_start), else null. */
function sectionAt(bytes: Uint8Array, offset: number) {
	const b1 = bytes[offset + 1] ?? 0;
	if (!(b1 & 0x40)) return null;
	const control = ((bytes[offset + 3] ?? 0) >> 4) & 0x03;
	if (control === 0 || control === 2) return null;
	let start = offset + 4;
	if (control === 3) start += 1 + (bytes[start] ?? 0);
	start += 1 + (bytes[start] ?? 0); // pointer_field
	const end = offset + PACKET;
	if (start + 3 > end) return null;
	const length = (((bytes[start + 1] ?? 0) & 0x0f) << 8) | (bytes[start + 2] ?? 0);
	return { start, end: Math.min(end, start + 3 + length - 4) };
}

function pidOf(bytes: Uint8Array, offset: number) {
	return (((bytes[offset + 1] ?? 0) & 0x1f) << 8) | (bytes[offset + 2] ?? 0);
}

function audioCodec(type: number, descriptors: Uint8Array): TsAudioCodec | null {
	switch (type) {
		case 0x03:
		case 0x04:
			return "mpeg";
		case 0x0f:
		case 0x11:
			return "aac";
		case 0x81:
			return "ac-3";
		case 0x87:
			return "ec-3";
		case 0x06: {
			// DVB private data: the descriptors tell AC-3 (0x6a) and E-AC-3 (0x7a).
			for (let index = 0; index + 1 < descriptors.length; ) {
				const tag = descriptors[index] ?? 0;
				if (tag === 0x6a) return "ac-3";
				if (tag === 0x7a) return "ec-3";
				index += 2 + (descriptors[index + 1] ?? 0);
			}
			return null;
		}
		default:
			return null;
	}
}

/**
 * The audio codecs in a stretch of MPEG-TS, in stream order; empty when it
 * isn't MPEG-TS or holds no program map table.
 */
export function tsAudioCodecs(bytes: Uint8Array): TsAudioCodec[] {
	const first = firstPacket(bytes);
	if (first < 0) return [];
	let pmtPid = -1;
	for (let offset = first; offset + PACKET <= bytes.length; offset += PACKET) {
		if (bytes[offset] !== SYNC) break;
		const pid = pidOf(bytes, offset);
		if (pid === 0 && pmtPid < 0) {
			const section = sectionAt(bytes, offset);
			if (!section || bytes[section.start] !== 0x00) continue;
			for (let index = section.start + 8; index + 4 <= section.end; index += 4) {
				const program = ((bytes[index] ?? 0) << 8) | (bytes[index + 1] ?? 0);
				if (program === 0) continue;
				pmtPid = (((bytes[index + 2] ?? 0) & 0x1f) << 8) | (bytes[index + 3] ?? 0);
				break;
			}
		} else if (pid === pmtPid) {
			const section = sectionAt(bytes, offset);
			if (!section || bytes[section.start] !== 0x02) continue;
			const s = section.start;
			const programInfo = (((bytes[s + 10] ?? 0) & 0x0f) << 8) | (bytes[s + 11] ?? 0);
			const codecs: TsAudioCodec[] = [];
			for (let index = s + 12 + programInfo; index + 5 <= section.end; ) {
				const type = bytes[index] ?? 0;
				const infoLength = (((bytes[index + 3] ?? 0) & 0x0f) << 8) | (bytes[index + 4] ?? 0);
				const codec = audioCodec(type, bytes.subarray(index + 5, index + 5 + infoLength));
				if (codec) codecs.push(codec);
				index += 5 + infoLength;
			}
			return codecs;
		}
	}
	return [];
}

/**
 * The Dolby codec that keeps a stream silent here: the stream's only audio is
 * AC-3 or E-AC-3 and this browser can't decode it. Null when some audio plays.
 */
export function silentDolbyAudio(
	codecs: TsAudioCodec[],
	isTypeSupported: (type: string) => boolean,
): "ac-3" | "ec-3" | null {
	if (codecs.some((codec) => codec === "aac" || codec === "mpeg")) return null;
	const dolby = codecs.find((codec) => codec === "ac-3" || codec === "ec-3");
	if (dolby !== "ac-3" && dolby !== "ec-3") return null;
	return isTypeSupported(`audio/mp4; codecs="${dolby}"`) ? null : dolby;
}
