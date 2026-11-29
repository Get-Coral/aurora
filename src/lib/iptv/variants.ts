/**
 * Providers list one channel many times: `CANVAS HD [BE]`, `CANVAS HEVC [BE]`,
 * `CANVAS FHD [BE]`, a backup feed. These helpers find which entries are the
 * same channel so the channel list can show one card per channel.
 *
 * The rules are deliberately narrow. Only quality and feed markers are
 * dropped from a name; a region tag (`[BE]`, `(NL)`, `|UK|`) stays part of
 * what the channel is, as does anything else the rules don't recognise. Two
 * entries only count as one channel when what's left of their names is
 * identical and they share a region tag or, without one, a category (with
 * the category's own quality markers dropped). Names that differ by a single
 * word, `+1` or a number are never merged.
 */
import type { CatalogChannel } from "./catalog";

/** Single words that only say how a feed is encoded or carried. */
const QUALITY_WORDS = new Set([
	"sd",
	"hd",
	"fhd",
	"uhd",
	"hq",
	"lq",
	"4k",
	"8k",
	"hevc",
	"h265",
	"h264",
	"x265",
	"x264",
	"raw",
	"hdr",
	"hdr10",
	"backup",
	"bkp",
	"fps",
]);

/** Word pairs with the same meaning: `FULL HD`, `H.265`, `BACK-UP`, `50 FPS`. */
const QUALITY_PAIRS = new Set(["full hd", "ultra hd", "h 265", "h 264", "back up"]);

/** `1080p`, `2160p`, `1080i`, `50fps`. */
const QUALITY_PATTERN = /^(?:\d{3,4}[pi]|\d{2,3}fps)$/;

/** Small capitals some providers write `ʜᴅ` with; NFKC leaves them alone. */
const SMALL_CAPS: Record<string, string> = {
	ᴀ: "a",
	ʙ: "b",
	ᴄ: "c",
	ᴅ: "d",
	ᴇ: "e",
	ꜰ: "f",
	ɢ: "g",
	ʜ: "h",
	ɪ: "i",
	ᴊ: "j",
	ᴋ: "k",
	ʟ: "l",
	ᴍ: "m",
	ɴ: "n",
	ᴏ: "o",
	ᴘ: "p",
	ʀ: "r",
	ꜱ: "s",
	ᴛ: "t",
	ᴜ: "u",
	ᴠ: "v",
	ᴡ: "w",
	ʏ: "y",
	ᴢ: "z",
};

/** Superscript letters and digits (`ᴿᴬᵂ`, `ᶠᴴᴰ`, `⁴ᴷ`) and small capitals. */
const DECORATED_RUN = new RegExp(
	`[\\u02B0-\\u02FF\\u1D2C-\\u1D6A\\u1D9B-\\u1DBF\\u2070-\\u209C\\u2C7C\\u2C7D\\u00B2\\u00B3\\u00B9${Object.keys(SMALL_CAPS).join("")}]+`,
	"g",
);

/** A bracketed region: `BE`, `NL-CW`, `UK/IE`. */
const REGION = /^[a-z]{2,3}(?:[-/][a-z]{2,3})*$/i;

/** Lowercase words: accents, punctuation and decoration gone, `+` kept as a word. */
function words(text: string) {
	return text
		.replace(
			DECORATED_RUN,
			(run) =>
				` ${[...run]
					.map((char) => SMALL_CAPS[char] ?? char)
					.join("")
					.normalize("NFKC")} `,
		)
		.normalize("NFKD")
		.replace(/[\u0300-\u036f]/g, "")
		.toLowerCase()
		.replace(/\+/g, " plus ")
		.replace(/[^\p{L}\p{N}]+/gu, " ")
		.trim()
		.split(" ")
		.filter(Boolean);
}

/** Split words into what names the channel and the quality markers. */
function splitQuality(list: string[]) {
	const name: string[] = [];
	const quality: string[] = [];
	for (let index = 0; index < list.length; index++) {
		const word = list[index] as string;
		const pair = `${word} ${list[index + 1] ?? ""}`;
		if (QUALITY_PAIRS.has(pair)) {
			quality.push(pair);
			index++;
		} else if (QUALITY_WORDS.has(word) || QUALITY_PATTERN.test(word)) quality.push(word);
		else if (/^\d{2,3}$/.test(word) && list[index + 1] === "fps") {
			quality.push(`${word}fps`);
			index++;
		} else name.push(word);
	}
	return { name, quality };
}

export interface ChannelName {
	/** The channel's name without quality markers, lowercased: `canvas`. */
	name: string;
	/** Region tags from brackets, uppercased and sorted: `BE`, `NL-CW`. */
	region: string;
	/** The quality markers found: `hd`, `hevc`, `raw`. */
	quality: string[];
}

/**
 * `CANVAS HD [BE]` → `{ name: "canvas", region: "BE", quality: ["hd"] }`;
 * `VRT CANVAS ᴿᴬᵂ` → `{ name: "vrt canvas", region: "", quality: ["raw"] }`.
 */
export function parseChannelName(title: string): ChannelName {
	const regions: string[] = [];
	const quality: string[] = [];
	const rest = title
		// `|BE|` anywhere, as some panels write it.
		.replace(/\|\s*([A-Za-z]{2,3})\s*\|/g, (_, tag: string) => {
			regions.push(tag.toUpperCase());
			return " ";
		})
		.replace(/[[(]([^\])[(]*)[\])]/g, (_, inner: string) => {
			const content = inner.trim();
			const list = words(content);
			const split = splitQuality(list);
			if (list.length && !split.name.length) {
				quality.push(...split.quality);
				return " ";
			}
			if (REGION.test(content) && !split.quality.length) {
				regions.push(content.toUpperCase());
				return " ";
			}
			// Anything else in brackets is part of the name.
			return ` ${content} `;
		});
	const split = splitQuality(words(rest));
	quality.push(...split.quality);
	// A name that is nothing but markers ("HD") stays as it is.
	const name = split.name.length ? split.name.join(" ") : words(title).join(" ");
	return { name, region: [...new Set(regions)].sort().join(" "), quality };
}

/** A category's name without quality markers: `|BE| VLAAMS 4K` → `be vlaams`. */
export function normalizeCategory(group: string) {
	return splitQuality(words(group)).name.join(" ");
}

/**
 * Which entries are the same channel. With a region tag the tag decides;
 * without one the channel also has to be in the same kind of category, so
 * `SPORT 1` in a German and a Hungarian category stay apart.
 */
export function variantKey(channel: Pick<CatalogChannel, "title" | "group">) {
	const parsed = parseChannelName(channel.title);
	return parsed.region
		? `${parsed.name}\u0000[${parsed.region}]`
		: `${parsed.name}\u0000${normalizeCategory(channel.group)}`;
}

/**
 * How suitable a version is to show and play first, lower is better: Full HD
 * and HD before unmarked feeds, then HEVC, 4K, raw feeds, SD and backups.
 * Raw and 4K feeds are heavy for a streaming stick; backups are the last
 * resort by name. A version with several markers counts as its worst one.
 */
export function qualityRank(quality: string[]) {
	if (!quality.length) return 2;
	let rank = 0;
	for (const marker of quality) {
		const value =
			marker === "backup" || marker === "back up" || marker === "bkp"
				? 9
				: marker === "raw"
					? 7
					: marker === "sd" || marker === "lq"
						? 6
						: ["4k", "8k", "uhd", "ultra hd", "2160p", "hdr", "hdr10"].includes(marker)
							? 5
							: ["hevc", "h265", "x265", "h 265"].includes(marker)
								? 3
								: ["hd", "720p", "1080i", "hq"].includes(marker)
									? 1
									: 0;
		rank = Math.max(rank, value);
	}
	return rank;
}

/** A short label for a version's quality, for the versions list: `FHD · HEVC`. */
export function qualityLabel(title: string) {
	return parseChannelName(title)
		.quality.map((marker) => marker.toUpperCase())
		.join(" · ");
}

export interface VariantIndex {
	keyOf: Map<CatalogChannel, string>;
	members: Map<string, CatalogChannel[]>;
}

const indexes = new WeakMap<readonly CatalogChannel[], VariantIndex>();

/** Every channel's variant key and the channels per key, cached per channel list. */
export function variantIndex(channels: readonly CatalogChannel[]): VariantIndex {
	let index = indexes.get(channels);
	if (!index) {
		index = { keyOf: new Map(), members: new Map() };
		for (const channel of channels) {
			const key = variantKey(channel);
			index.keyOf.set(channel, key);
			const list = index.members.get(key);
			if (list) list.push(channel);
			else index.members.set(key, [channel]);
		}
		indexes.set(channels, index);
	}
	return index;
}

const ranks = new WeakMap<CatalogChannel, number>();

function rankOf(channel: CatalogChannel) {
	let rank = ranks.get(channel);
	if (rank == null) {
		rank = qualityRank(parseChannelName(channel.title).quality);
		ranks.set(channel, rank);
	}
	return rank;
}

/**
 * Order versions of one channel best first: the one the viewer picked
 * (favourite or last watched, by `picked`), then quality, then the one with
 * a guide and a logo, then the provider's order.
 */
export function compareVariants(
	a: CatalogChannel,
	b: CatalogChannel,
	picked: (channel: CatalogChannel) => number | undefined,
	order: (channel: CatalogChannel) => number,
) {
	const pa = picked(a) ?? Number.POSITIVE_INFINITY;
	const pb = picked(b) ?? Number.POSITIVE_INFINITY;
	if (pa !== pb) return pa < pb ? -1 : 1;
	return (
		rankOf(a) - rankOf(b) ||
		Number(Boolean(b.epgId)) - Number(Boolean(a.epgId)) ||
		Number(Boolean(b.logo)) - Number(Boolean(a.logo)) ||
		order(a) - order(b)
	);
}
