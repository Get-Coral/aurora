import { useInfiniteQuery } from "@tanstack/react-query";
import { ChevronLeft, ChevronRight, Heart, RotateCcw } from "lucide-react";
import type { FocusEvent, KeyboardEvent, MouseEvent } from "react";
import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { formatClock } from "../lib/clock";
import { useI18n } from "../lib/i18n";
import type { MediaItem, MediaProgramme } from "../lib/media";
import { fetchIptvGuideRowsRuntime } from "../lib/runtime-functions";
import {
	cursorTime,
	type GuideDirection,
	guideTarget,
	programmeSpan,
	revealDelta,
	spanIndexAt,
} from "./iptv-guide-navigation";
import { useFavoriteAction } from "./useFavoriteAction";

const PX_PER_MINUTE = 4;
const WINDOW_HOURS = 6;
const PAGE_SIZE = 30;

interface GuideRow {
	channel: MediaItem;
	programmes: MediaProgramme[];
}

/** The channel (and programme) the details above the grid are about. */
interface GuideSelection {
	channelId: string;
	/** A programme's start; none for the channel's own controls. */
	start?: number;
}

const KEY_DIRECTIONS: Record<string, GuideDirection> = {
	ArrowLeft: "left",
	ArrowRight: "right",
	ArrowUp: "up",
	ArrowDown: "down",
};

function clock(time: number) {
	return formatClock(time);
}

function select(item: MediaItem) {
	window.dispatchEvent(new CustomEvent("aurora:select-media", { detail: item }));
}

function play(item: MediaItem, queue: MediaItem[]) {
	window.dispatchEvent(new CustomEvent("aurora:play-media", { detail: { item, queue } }));
}

function isTvMode() {
	return document.documentElement.classList.contains("tv-mode");
}

function replayItem(channel: MediaItem, programme: MediaProgramme): MediaItem | null {
	if (!programme.replayId) return null;
	return {
		id: programme.replayId,
		source: "iptv",
		type: "episode",
		title: programme.title,
		seriesTitle: channel.title,
		overview: programme.description,
		runtimeMinutes: Math.round((programme.end - programme.start) / 60_000),
		genres: channel.genres,
		posterUrl: channel.posterUrl,
		logoUrl: channel.logoUrl,
		airing: { title: programme.title, start: programme.start, end: programme.end },
		streamUrl: programme.replayId,
	};
}

function programmeState(programme: MediaProgramme, now: number) {
	return programme.end <= now ? "past" : programme.start <= now ? "now" : "later";
}

/** What a focused or hovered control in the grid is about. */
function selectionOf(target: EventTarget | null): GuideSelection | null {
	if (!(target instanceof HTMLElement)) return null;
	const row = target.closest<HTMLElement>("[data-guide-row]");
	const channelId = row?.dataset.channelId;
	if (!channelId) return null;
	const programme = target.closest<HTMLElement>("[data-guide-start]");
	return programme ? { channelId, start: Number(programme.dataset.guideStart) } : { channelId };
}

function sameSelection(a: GuideSelection | null, b: GuideSelection | null) {
	return a?.channelId === b?.channelId && a?.start === b?.start;
}

/**
 * The TV guide as a timeline: channels down, time across. Programmes on now
 * play live, earlier ones play back from the archive where the provider keeps
 * one, later ones open the channel. Above the grid, the programme in focus
 * (or under the pointer) is shown in full.
 */
export function IptvGuide({
	group,
	query,
	favorites,
	onGroups,
}: {
	group?: string;
	query: string;
	favorites?: boolean;
	/** Every category, and those of the viewer's own channels for the top of the picker. */
	onGroups: (value: { groups: string[]; preferred: string[] }) => void;
}) {
	const { t } = useI18n();
	const favorite = useFavoriteAction();
	const headRef = useRef<HTMLDivElement>(null);
	const nowButtonRef = useRef<HTMLButtonElement>(null);
	const scrollRef = useRef<HTMLDivElement>(null);
	const sentinelRef = useRef<HTMLDivElement>(null);
	const [shiftHours, setShiftHours] = useState(0);
	// When "now" was last asked for: the window starts from it.
	const [anchor, setAnchor] = useState(() => Date.now());
	const [now, setNow] = useState(() => Date.now());
	const [focused, setFocused] = useState<GuideSelection | null>(null);
	const [hovered, setHovered] = useState<GuideSelection | null>(null);
	/** The time Up and Down keep to in the grid. */
	const cursorRef = useRef<number | null>(null);
	/** Set while Up/Down moves focus, which keeps the cursor's time. */
	const keepCursorRef = useRef(false);
	/** A channel whose heart was pressed: its row moves when the list reorders. */
	const toggledRef = useRef<string | null>(null);

	useEffect(() => {
		const timer = setInterval(() => setNow(Date.now()), 60_000);
		return () => clearInterval(timer);
	}, []);

	// The window starts an hour before the current half hour.
	const from = useMemo(() => {
		const base = new Date(anchor);
		base.setMinutes(base.getMinutes() < 30 ? 0 : 30, 0, 0);
		return base.getTime() - 3600_000 + shiftHours * 3600_000;
	}, [anchor, shiftHours]);
	const to = from + WINDOW_HOURS * 3600_000;
	const width = WINDOW_HOURS * 60 * PX_PER_MINUTE;

	const guide = useInfiniteQuery({
		queryKey: ["iptv-guide", group ?? "", query, favorites ?? false, from],
		queryFn: ({ pageParam }) =>
			fetchIptvGuideRowsRuntime({
				group,
				query,
				favoritesOnly: favorites,
				offset: pageParam,
				limit: PAGE_SIZE,
				from,
				to,
			}),
		initialPageParam: 0,
		getNextPageParam: (last, pages) => {
			const loaded = pages.reduce((sum, page) => sum + page.rows.length, 0);
			return loaded < last.total ? loaded : undefined;
		},
		staleTime: 60_000,
		refetchInterval: 5 * 60_000,
	});
	const rows = useMemo<GuideRow[]>(
		() => guide.data?.pages.flatMap((page) => page.rows) ?? [],
		[guide.data],
	);
	const groups = guide.data?.pages[0]?.groups;
	const preferredGroups = guide.data?.pages[0]?.preferredGroups;

	useEffect(() => {
		if (groups) onGroups({ groups, preferred: preferredGroups ?? [] });
	}, [groups, preferredGroups, onGroups]);

	const scrollToNow = useCallback(() => {
		const scroller = scrollRef.current;
		if (!scroller) return;
		scroller.scrollLeft = Math.max(0, ((Date.now() - from) / 60_000) * PX_PER_MINUTE - 120);
	}, [from]);

	// Open on the current time, or on the start of an earlier or later window.
	// Not again every minute: that would pull the view away from a programme
	// the viewer moved to.
	useEffect(() => {
		cursorRef.current = null;
		if (shiftHours === 0) scrollToNow();
		else if (scrollRef.current) scrollRef.current.scrollLeft = 0;
	}, [scrollToNow, shiftHours]);

	const { fetchNextPage, hasNextPage, isFetchingNextPage } = guide;
	useEffect(() => {
		const sentinel = sentinelRef.current;
		if (!sentinel) return;
		const observer = new IntersectionObserver(
			(entries) => {
				if (entries[0]?.isIntersecting && hasNextPage && !isFetchingNextPage) void fetchNextPage();
			},
			{ rootMargin: "600px" },
		);
		observer.observe(sentinel);
		return () => observer.disconnect();
	}, [fetchNextPage, hasNextPage, isFetchingNextPage]);

	/**
	 * Scrolls a control in the grid into view: its row clear of the details
	 * above (which stay at the top on a TV), and a programme's start clear of
	 * the channel column, with as much of the rest as fits.
	 */
	const reveal = useCallback((element: HTMLElement) => {
		const scroller = scrollRef.current;
		const row = element.closest<HTMLElement>("[data-guide-row]");
		if (!scroller || !row) return;
		// The first row brings the time ruler along.
		const top = (
			row.previousElementSibling?.matches("[data-guide-row]") ? row : scroller
		).getBoundingClientRect().top;
		const bottom = row.getBoundingClientRect().bottom;
		const headBottom = headRef.current?.getBoundingClientRect().bottom ?? 0;
		// TVs crop about 5% off the bottom of the picture (overscan).
		const visibleEnd = window.innerHeight - Math.round(window.innerHeight * 0.05);
		const dy = revealDelta(top, bottom, Math.max(0, headBottom), visibleEnd, 8);
		if (dy) window.scrollBy?.(0, dy);

		if (!element.matches("[data-guide-start]")) return;
		const channel = row.firstElementChild?.getBoundingClientRect().width ?? 0;
		const box = scroller.getBoundingClientRect();
		const visibleStart = box.left + scroller.clientLeft + channel;
		const rect = element.getBoundingClientRect();
		const dx = revealDelta(
			rect.left,
			rect.right,
			visibleStart,
			box.left + scroller.clientLeft + scroller.clientWidth,
			6,
		);
		if (dx) scroller.scrollLeft += dx;
	}, []);

	function handleKeyDown(event: KeyboardEvent<HTMLDivElement>) {
		if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey) return;
		if (event.shiftKey || !isTvMode()) return;
		const direction = KEY_DIRECTIONS[event.key];
		const current = event.target;
		if (!direction || !(current instanceof HTMLElement)) return;
		const target = guideTarget(current, direction, {
			from,
			to,
			now: Date.now(),
			cursor: cursorRef.current,
		});
		if (!target) return;
		event.preventDefault();
		if (target === "above") {
			nowButtonRef.current?.focus();
			return;
		}
		if (target === current) return;
		keepCursorRef.current = direction === "up" || direction === "down";
		target.focus({ preventScroll: true });
		keepCursorRef.current = false;
		reveal(target);
	}

	function handleFocus(event: FocusEvent<HTMLDivElement>) {
		const next = selectionOf(event.target);
		setFocused((value) => (sameSelection(value, next) ? value : next));
		const programme =
			event.target instanceof HTMLElement
				? event.target.closest<HTMLElement>("[data-guide-start]")
				: null;
		if (programme && !keepCursorRef.current) {
			cursorRef.current = cursorTime(programmeSpan(programme), from, Date.now());
		}
	}

	function handleBlur(event: FocusEvent<HTMLDivElement>) {
		if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setFocused(null);
	}

	function handleMouseOver(event: MouseEvent<HTMLDivElement>) {
		const next = selectionOf(event.target);
		setHovered((value) => (sameSelection(value, next) ? value : next));
	}

	const toggleFavorite = favorite.mutate;
	const onToggleFavorite = useCallback(
		(channel: MediaItem) => {
			toggledRef.current = channel.id;
			toggleFavorite({ id: channel.id, isFavorite: Boolean(channel.isFavorite) });
		},
		[toggleFavorite],
	);

	// A favourite moves its channel to the top (and back): keep the remote on
	// its heart, which React may have taken out of the page while moving it.
	useEffect(() => {
		const id = toggledRef.current;
		const scroller = scrollRef.current;
		if (!id || !scroller || !rows.length || !isTvMode()) return;
		const row = Array.from(scroller.querySelectorAll<HTMLElement>("[data-guide-row]")).find(
			(element) => element.dataset.channelId === id,
		);
		const heart = row?.querySelector<HTMLElement>('[data-guide-cell="favorite"]');
		if (!heart) return;
		toggledRef.current = null;
		const active = document.activeElement;
		if (active === heart || !active || active === document.body) {
			if (active !== heart) heart.focus({ preventScroll: true });
			reveal(heart);
		}
	}, [rows, reveal]);

	const selection = hovered ?? focused;
	const selectedRow =
		(selection && rows.find((row) => row.channel.id === selection.channelId)) || rows[0];
	// A programme in focus, else what the channel shows now (or first, in an
	// earlier or later window).
	const selectedProgramme = selectedRow
		? ((selection?.channelId === selectedRow.channel.id && selection.start != null
				? selectedRow.programmes.find((programme) => programme.start === selection.start)
				: undefined) ??
			selectedRow.programmes[
				spanIndexAt(selectedRow.programmes, Math.min(Math.max(now, from), to - 1))
			])
		: undefined;

	return (
		<div className="page-wrap iptv-guide">
			<div className="iptv-guide-head" ref={headRef}>
				<div className="iptv-guide-nav">
					<button
						type="button"
						className="icon-button"
						onClick={() => setShiftHours((value) => Math.max(-24, value - 3))}
						aria-label={t("iptv.guideEarlier")}
						title={t("iptv.guideEarlier")}
						data-tv-focusable="true"
					>
						<ChevronLeft size={18} />
					</button>
					<button
						ref={nowButtonRef}
						type="button"
						className="genre-pill"
						onClick={() => {
							setShiftHours(0);
							setAnchor(Date.now());
							scrollToNow();
						}}
						data-tv-focusable="true"
					>
						{t("iptv.guideNow")}
					</button>
					<button
						type="button"
						className="icon-button"
						onClick={() => setShiftHours((value) => Math.min(18, value + 3))}
						aria-label={t("iptv.guideLater")}
						title={t("iptv.guideLater")}
						data-tv-focusable="true"
					>
						<ChevronRight size={18} />
					</button>
					<span className="iptv-guide-range">
						{new Date(from).toLocaleDateString([], {
							weekday: "long",
							day: "numeric",
							month: "long",
						})}
						{" · "}
						{clock(from)}–{clock(to)}
					</span>
				</div>
				{selectedRow ? (
					<GuideDetails row={selectedRow} programme={selectedProgramme} now={now} />
				) : null}
			</div>

			<div
				className="iptv-guide-scroll"
				ref={scrollRef}
				onKeyDown={handleKeyDown}
				onFocus={handleFocus}
				onBlur={handleBlur}
				onMouseOver={handleMouseOver}
				onMouseLeave={() => setHovered(null)}
			>
				<GuideGrid
					rows={rows}
					from={from}
					to={to}
					now={now}
					width={width}
					onToggleFavorite={onToggleFavorite}
				/>
			</div>

			{guide.isLoading ? <p className="settings-locked-note">{t("search.searching")}</p> : null}
			{!guide.isLoading && rows.length === 0 ? (
				<div className="library-empty">
					<h3>{guide.isError ? t("iptv.loadError") : t("iptv.guideEmpty")}</h3>
				</div>
			) : null}
			<div ref={sentinelRef} />
		</div>
	);
}

/** The programme in focus, in full: channel, time, progress, description. */
function GuideDetails({
	row,
	programme,
	now,
}: {
	row: GuideRow;
	programme?: MediaProgramme;
	now: number;
}) {
	const { t } = useI18n();
	const { channel } = row;
	const state = programme ? programmeState(programme, now) : null;
	const replay = programme && state === "past" && programme.replayId;
	const today = new Date(now).toDateString();
	const day =
		programme && new Date(programme.start).toDateString() !== today
			? `${new Date(programme.start).toLocaleDateString([], { weekday: "short" })} `
			: "";
	const progress =
		programme && state === "now"
			? Math.min(100, ((now - programme.start) / (programme.end - programme.start)) * 100)
			: 0;
	return (
		<div className="iptv-guide-details">
			<div className="iptv-guide-details-meta">
				<span className="iptv-guide-details-channel">
					{channel.channelNumber ? <small>{channel.channelNumber}</small> : null}
					{channel.title}
				</span>
				{programme ? (
					<span className="iptv-guide-details-time">
						{day}
						{clock(programme.start)}–{clock(programme.end)}
					</span>
				) : null}
				{programme && state === "now" ? (
					<>
						<span className="iptv-guide-details-badge">{t("dialog.onNow")}</span>
						<span className="iptv-guide-details-progress">
							<i style={{ width: `${progress}%` }} />
						</span>
						<span className="iptv-guide-details-left">
							{t("iptv.guideMinutesLeft", {
								minutes: Math.max(1, Math.ceil((programme.end - now) / 60_000)),
							})}
						</span>
					</>
				) : null}
				{replay ? (
					<span className="iptv-guide-details-badge">
						<RotateCcw size={11} /> {t("dialog.watchBack")}
					</span>
				) : null}
			</div>
			<strong className="iptv-guide-details-title">
				{programme?.title ?? t("dialog.noGuide")}
			</strong>
			{programme?.description ? <p>{programme.description}</p> : null}
		</div>
	);
}

/**
 * The rows themselves. Kept apart so moving focus, which only changes the
 * details above, doesn't render the whole grid again: a TV's processor
 * notices.
 */
const GuideGrid = memo(function GuideGrid({
	rows,
	from,
	to,
	now,
	width,
	onToggleFavorite,
}: {
	rows: GuideRow[];
	from: number;
	to: number;
	now: number;
	width: number;
	onToggleFavorite: (channel: MediaItem) => void;
}) {
	const { t } = useI18n();
	const channels = useMemo(() => rows.map((row) => row.channel), [rows]);
	const ticks = Array.from({ length: WINDOW_HOURS * 2 }, (_, index) => from + index * 1800_000);
	const nowLeft = ((now - from) / 60_000) * PX_PER_MINUTE;

	return (
		<div className="iptv-guide-grid" style={{ width: `calc(var(--guide-channel) + ${width}px)` }}>
			<div className="iptv-guide-ruler">
				<div className="iptv-guide-corner" />
				<div className="iptv-guide-ticks" style={{ width }}>
					{ticks.map((tick) => (
						<span key={tick} style={{ left: ((tick - from) / 60_000) * PX_PER_MINUTE }}>
							{clock(tick)}
						</span>
					))}
				</div>
			</div>

			{rows.map(({ channel, programmes }) => (
				<div
					key={channel.id}
					className="iptv-guide-row"
					data-guide-row
					data-channel-id={channel.id}
				>
					<div className="iptv-guide-channel">
						<button
							type="button"
							className={`icon-button iptv-guide-favorite${channel.isFavorite ? " is-favorite" : ""}`}
							onClick={() => onToggleFavorite(channel)}
							aria-pressed={Boolean(channel.isFavorite)}
							aria-label={channel.isFavorite ? t("card.removeFromMyList") : t("card.addToMyList")}
							title={channel.isFavorite ? t("card.removeFromMyList") : t("card.addToMyList")}
							data-tv-focusable="true"
							data-guide-cell="favorite"
						>
							<Heart size={14} fill={channel.isFavorite ? "currentColor" : "none"} />
						</button>
						<button
							type="button"
							className="iptv-guide-channel-button"
							onClick={() => select(channel)}
							title={channel.title}
							data-tv-focusable="true"
							data-guide-cell="channel"
						>
							<span className="iptv-guide-logo">
								{channel.logoUrl ? (
									<img src={channel.logoUrl} alt="" loading="lazy" referrerPolicy="no-referrer" />
								) : null}
							</span>
							<span className="iptv-guide-name">
								{channel.channelNumber ? <small>{channel.channelNumber}</small> : null}
								<span>{channel.title}</span>
							</span>
						</button>
					</div>
					<div className="iptv-guide-track" style={{ width }}>
						{programmes.length === 0 ? (
							<span className="iptv-guide-empty">{t("dialog.noGuide")}</span>
						) : null}
						{programmes.map((programme) => {
							const start = Math.max(programme.start, from);
							const end = Math.min(programme.end, to);
							const left = ((start - from) / 60_000) * PX_PER_MINUTE;
							const blockWidth = Math.max(2, ((end - start) / 60_000) * PX_PER_MINUTE - 3);
							const state = programmeState(programme, now);
							const replay = state === "past" ? replayItem(channel, programme) : null;
							const progress =
								state === "now"
									? ((now - programme.start) / (programme.end - programme.start)) * 100
									: 0;
							return (
								<button
									key={programme.start}
									type="button"
									className={`iptv-guide-programme iptv-guide-${state}${replay ? " iptv-guide-replay" : ""}`}
									style={{ left, width: blockWidth }}
									title={`${clock(programme.start)}–${clock(programme.end)} · ${programme.title}`}
									onClick={() => {
										if (state === "now") play(channel, channels);
										else if (replay) play(replay, [replay]);
										else select(channel);
									}}
									data-tv-focusable="true"
									data-guide-start={programme.start}
									data-guide-end={programme.end}
								>
									<span className="iptv-guide-label">
										<strong>
											{replay ? <RotateCcw size={11} /> : null}
											{programme.title}
										</strong>
										<span>{clock(programme.start)}</span>
									</span>
									{state === "now" ? (
										<i className="iptv-guide-progress" style={{ width: `${progress}%` }} />
									) : null}
								</button>
							);
						})}
						{nowLeft > 0 && nowLeft < width ? (
							<span className="iptv-guide-now-line" style={{ left: nowLeft }} />
						) : null}
					</div>
				</div>
			))}
		</div>
	);
});
