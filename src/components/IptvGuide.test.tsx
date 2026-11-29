// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, fireEvent, render, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { I18nProvider } from "../lib/i18n";
import type { MediaItem, MediaProgramme } from "../lib/media";
import { IptvGuide } from "./IptvGuide";

const minute = 60_000;
const start = Date.now();

function channel(id: string, title: string): MediaItem {
	return {
		id,
		source: "iptv",
		type: "channel",
		title,
		genres: [],
		channelNumber: Number(id.slice(-1)),
	};
}

function at(offset: number, length: number, title: string, description?: string): MediaProgramme {
	return {
		title,
		start: start + offset * minute,
		end: start + (offset + length) * minute,
		description,
	};
}

const rows = [
	{
		channel: channel("iptv:ab12:live:1", "Sky Sports Premier League"),
		programmes: [
			at(-90, 60, "Morning Show"),
			at(-30, 60, "Football Live", "The north London derby."),
			at(30, 180, "Darts", "The world championship final."),
		],
	},
	{
		channel: channel("iptv:ab12:live:2", "VTM 2"),
		programmes: [at(-60, 45, "Quiz"), at(-15, 40, "News"), at(25, 120, "Film")],
	},
];

vi.mock("../lib/runtime-functions", () => ({
	fetchIptvGuideRowsRuntime: vi.fn(async () => ({ rows, total: rows.length, groups: [] })),
	toggleFavoriteRuntime: vi.fn(),
}));

beforeEach(() => {
	globalThis.IntersectionObserver = class {
		observe() {}
		disconnect() {}
	} as unknown as typeof IntersectionObserver;
	window.scrollBy = vi.fn();
});

afterEach(() => {
	cleanup();
	document.documentElement.classList.remove("tv-mode");
});

function guide() {
	return render(
		<QueryClientProvider
			client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
		>
			<I18nProvider>
				<IptvGuide query="" onGroups={() => undefined} />
			</I18nProvider>
		</QueryClientProvider>,
	);
}

function details(view: ReturnType<typeof render>) {
	const element = view.container.querySelector<HTMLElement>(".iptv-guide-details");
	if (!element) throw new Error("no details");
	return within(element);
}

function programmeButton(view: ReturnType<typeof render>, title: string) {
	const element = view.container.querySelector<HTMLElement>(
		`[data-guide-start][title$="· ${title}"]`,
	);
	if (!element) throw new Error(`no programme ${title}`);
	return element;
}

describe("IptvGuide", () => {
	it("shows what the first channel has on now until something is focused", async () => {
		const view = guide();
		await view.findAllByText("Football Live");
		expect(details(view).getByText("Football Live")).toBeTruthy();
		expect(details(view).getByText("The north London derby.")).toBeTruthy();
		expect(details(view).getByText("Sky Sports Premier League")).toBeTruthy();
		expect(details(view).getByText("On now")).toBeTruthy();
		expect(details(view).getByText("30 min left")).toBeTruthy();
	});

	it("shows the focused programme", async () => {
		const view = guide();
		await view.findByText("Darts");
		act(() => programmeButton(view, "Film").focus());
		expect(details(view).getByText("Film")).toBeTruthy();
		expect(details(view).getByText("VTM 2")).toBeTruthy();
		expect(details(view).queryByText("On now")).toBeNull();
		act(() => programmeButton(view, "Darts").focus());
		expect(details(view).getByText("The world championship final.")).toBeTruthy();
	});

	it("leaves the channel cell its name and heart; the programme on now plays live", async () => {
		const view = guide();
		await view.findByText("Darts");
		const cell = view.container.querySelector<HTMLElement>(".iptv-guide-channel");
		expect(cell?.querySelectorAll("button")).toHaveLength(2);
		expect(view.queryByLabelText("Watch live")).toBeNull();
	});

	it("moves by time with the remote on a TV", async () => {
		document.documentElement.classList.add("tv-mode");
		const view = guide();
		await view.findByText("Darts");
		const press = (key: string) =>
			act(() => {
				fireEvent.keyDown(document.activeElement ?? document.body, { key });
			});

		act(() => programmeButton(view, "Football Live").focus());
		press("ArrowRight");
		expect(document.activeElement).toBe(programmeButton(view, "Darts"));
		press("ArrowDown");
		// What airs on the next channel when Darts starts.
		expect(document.activeElement).toBe(programmeButton(view, "Film"));
		press("ArrowUp");
		expect(document.activeElement).toBe(programmeButton(view, "Darts"));
		press("ArrowLeft");
		press("ArrowLeft");
		press("ArrowLeft");
		expect(document.activeElement?.textContent).toContain("Sky Sports Premier League");
		// Right from the channel goes to what's on now.
		press("ArrowRight");
		expect(document.activeElement).toBe(programmeButton(view, "Football Live"));
		// Up from the first channel reaches the Now button.
		press("ArrowUp");
		expect(document.activeElement?.textContent).toBe("Now");
	});
});
