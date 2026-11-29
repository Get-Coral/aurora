import { describe, expect, it } from "vitest";
import type { CatalogChannel } from "./catalog";
import {
	compareVariants,
	normalizeCategory,
	parseChannelName,
	qualityLabel,
	qualityRank,
	variantIndex,
	variantKey,
} from "./variants";

const channel = (title: string, group = "BE| VLAAMS", extra: Partial<CatalogChannel> = {}) =>
	({ kind: "live", pid: title, title, group, ...extra }) as CatalogChannel;

const same = (a: string, b: string, groupA = "BE| VLAAMS", groupB = groupA) =>
	variantKey(channel(a, groupA)) === variantKey(channel(b, groupB));

describe("channel names", () => {
	it("drops quality markers and keeps the region", () => {
		expect(parseChannelName("CANVAS HD [BE]")).toEqual({
			name: "canvas",
			region: "BE",
			quality: ["hd"],
		});
		expect(parseChannelName("CANVAS HEVC [BE]")).toMatchObject({ name: "canvas", region: "BE" });
		expect(parseChannelName("CANVAS 4K [NL]")).toMatchObject({ name: "canvas", region: "NL" });
		expect(parseChannelName("CANVAS FHD [NL]")).toMatchObject({ name: "canvas", region: "NL" });
		expect(parseChannelName("CANVAS RAW [NL-CW]")).toEqual({
			name: "canvas",
			region: "NL-CW",
			quality: ["raw"],
		});
		expect(parseChannelName("VRT CANVAS FHD [BE]")).toMatchObject({
			name: "vrt canvas",
			region: "BE",
		});
	});

	it("reads superscript and small-capital markers", () => {
		expect(parseChannelName("VRT CANVAS ᴿᴬᵂ")).toEqual({
			name: "vrt canvas",
			region: "",
			quality: ["raw"],
		});
		expect(parseChannelName("VRT CANVASᴿᴬᵂ").name).toBe("vrt canvas");
		expect(parseChannelName("EEN ᶠᴴᴰ").quality).toEqual(["fhd"]);
		expect(parseChannelName("EEN ᵁᴴᴰ ⁴ᴷ").quality).toEqual(["uhd", "4k"]);
		expect(parseChannelName("EEN ᴴᴱⱽᶜ").quality).toEqual(["hevc"]);
		expect(parseChannelName("VTM ʜᴅ").quality).toEqual(["hd"]);
	});

	it("knows the usual ways of writing a quality", () => {
		for (const title of [
			"NPO 1 HD",
			"NPO 1 FHD",
			"NPO 1 UHD",
			"NPO 1 4K",
			"NPO 1 HEVC",
			"NPO 1 H265",
			"NPO 1 H.265",
			"NPO 1 H.264",
			"NPO 1 x265",
			"NPO 1 RAW",
			"NPO 1 50FPS",
			"NPO 1 50 FPS",
			"NPO 1 1080p",
			"NPO 1 720P",
			"NPO 1 2160P",
			"NPO 1 FULL HD",
			"NPO 1 ULTRA HD",
			"NPO 1 HDR",
			"NPO 1 SD",
			"NPO 1 (BACKUP)",
			"NPO 1 BACKUP",
			"NPO 1 BACK-UP",
			"NPO 1 [HD]",
			"NPO 1 (FHD)",
			"NPO 1 [4K HEVC]",
			"NPO 1 UHD-4K",
			"NPO 1 HD/HEVC",
			"NPO 1 ◉ HD",
			"NPO 1 | HD",
			"NPO 1",
		]) {
			expect(parseChannelName(title).name, title).toBe("npo 1");
		}
	});

	it("keeps everything that isn't a quality marker", () => {
		expect(parseChannelName("NPO 1 EXTRA HD").name).toBe("npo 1 extra");
		expect(parseChannelName("CANAL+ SPORT HD").name).toBe("canal plus sport");
		expect(parseChannelName("CANVAS +1 HD").name).toBe("canvas plus 1");
		expect(parseChannelName("SKY SPORTS F1 UHD").name).toBe("sky sports f1");
		expect(parseChannelName("RTL 7 (Plus 1)").name).toBe("rtl 7 plus 1");
		expect(parseChannelName("Één HD").name).toBe("een");
		// A name that is only a marker isn't emptied.
		expect(parseChannelName("HD").name).toBe("hd");
		expect(parseChannelName("4K RELAX 1920P").name).toBe("relax");
	});

	it("reads regions in brackets and pipes", () => {
		expect(parseChannelName("CANVAS (BE)").region).toBe("BE");
		expect(parseChannelName("|BE| CANVAS HD").region).toBe("BE");
		expect(parseChannelName("[UK] BBC ONE HD")).toMatchObject({ name: "bbc one", region: "UK" });
		expect(parseChannelName("SKY NEWS [UK/IE]").region).toBe("UK/IE");
	});

	it("normalises categories without their quality markers", () => {
		expect(normalizeCategory("|BE| VLAAMS 4K")).toBe("be vlaams");
		expect(normalizeCategory("BE| VLAAMS HEVC")).toBe("be vlaams");
		expect(normalizeCategory("BE: VLAAMS ᴴᴰ")).toBe("be vlaams");
		expect(normalizeCategory("4K RELAX 1920P")).toBe("relax");
		expect(normalizeCategory("DE| SPORT")).not.toBe(normalizeCategory("HU| SPORT"));
	});
});

describe("channel variants", () => {
	it("groups versions of a channel in one region", () => {
		expect(same("CANVAS HD [BE]", "CANVAS HEVC [BE]")).toBe(true);
		expect(same("CANVAS 4K [NL]", "CANVAS FHD [NL]")).toBe(true);
		expect(same("VRT CANVAS FHD [BE]", "VRT CANVAS HD [BE]")).toBe(true);
		// A region tag decides even across categories.
		expect(same("CANVAS HD [BE]", "CANVAS 4K [BE]", "BE| VLAAMS", "4K UHD")).toBe(true);
		// Without one, the same kind of category does.
		expect(same("EEN HD", "EEN HEVC", "BE| VLAAMS HD", "BE| VLAAMS HEVC")).toBe(true);
		expect(same("EEN", "EEN ᴿᴬᵂ")).toBe(true);
	});

	it("never merges different channels or regions", () => {
		expect(same("CANVAS HD [BE]", "CANVAS FHD [NL]")).toBe(false);
		expect(same("CANVAS FHD [NL]", "CANVAS RAW [NL-CW]")).toBe(false);
		expect(same("VRT CANVAS ᴿᴬᵂ", "VRT CANVAS FHD [BE]")).toBe(false);
		expect(same("VRT CANVAS FHD [BE]", "CANVAS HD [BE]")).toBe(false);
		expect(same("NPO 1 HD", "NPO 1 EXTRA HD")).toBe(false);
		expect(same("NPO 1 HD", "NPO 2 HD")).toBe(false);
		expect(same("CANVAS HD", "CANVAS +1 HD")).toBe(false);
		expect(same("CANAL+ HD", "CANAL HD")).toBe(false);
		expect(same("SPORT 1 HD", "SPORT 1 FHD", "DE| SPORT", "HU| SPORT")).toBe(false);
		expect(same("SPORT 1 HD", "SPORT 1 FHD", "DE| SPORT", "DE| SPORT 4K")).toBe(true);
	});

	it("ranks versions by how well they suit a TV stick", () => {
		const rank = (title: string) => qualityRank(parseChannelName(title).quality);
		const titles = [
			"CANVAS (BACKUP)",
			"CANVAS RAW",
			"CANVAS SD",
			"CANVAS 4K",
			"CANVAS HEVC",
			"CANVAS",
			"CANVAS HD",
			"CANVAS FHD",
		];
		expect([...titles].sort((a, b) => rank(a) - rank(b))).toEqual([...titles].reverse());
		// A version counts as its worst marker.
		expect(rank("CANVAS FHD HEVC")).toBe(rank("CANVAS HEVC"));
		expect(qualityLabel("CANVAS FHD HEVC [BE]")).toBe("FHD · HEVC");
		expect(qualityLabel("VRT CANVAS ᴿᴬᵂ")).toBe("RAW");
	});

	it("prefers the viewer's pick, then quality, guide, logo and order", () => {
		const hd = channel("CANVAS HD [BE]");
		const hevc = channel("CANVAS HEVC [BE]", "BE| VLAAMS", { epgId: "canvas.be" });
		const fhd = channel("CANVAS FHD [BE]");
		const fhdGuide = channel("CANVAS FHD [BE] ", "BE| VLAAMS", { epgId: "canvas.be" });
		const list = [hd, hevc, fhd, fhdGuide];
		const order = (entry: CatalogChannel) => list.indexOf(entry);
		const sorted = (picked: (entry: CatalogChannel) => number | undefined) =>
			[...list].sort((a, b) => compareVariants(a, b, picked, order));
		expect(sorted(() => undefined)).toEqual([fhdGuide, fhd, hd, hevc]);
		expect(sorted((entry) => (entry === hevc ? 0 : undefined))[0]).toBe(hevc);
	});

	it("indexes a channel list once", () => {
		const list = [
			channel("CANVAS HD [BE]"),
			channel("CANVAS HEVC [BE]"),
			channel("CANVAS 4K [NL]"),
			channel("CANVAS FHD [NL]"),
			channel("CANVAS RAW [NL-CW]"),
			channel("VRT CANVAS ᴿᴬᵂ"),
			channel("VRT CANVAS FHD [BE]"),
		];
		const index = variantIndex(list);
		expect(variantIndex(list)).toBe(index);
		expect([...index.members.values()].map((members) => members.map((m) => m.title))).toEqual([
			["CANVAS HD [BE]", "CANVAS HEVC [BE]"],
			["CANVAS 4K [NL]", "CANVAS FHD [NL]"],
			["CANVAS RAW [NL-CW]"],
			["VRT CANVAS ᴿᴬᵂ"],
			["VRT CANVAS FHD [BE]"],
		]);
	});
});
