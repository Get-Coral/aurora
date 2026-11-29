import { useQuery } from "@tanstack/react-query";
import { createFileRoute, redirect } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { HeroSection } from "../components/HeroSection";
import { SectionShelf } from "../components/SectionShelf";
import { useFavoriteAction } from "../components/useFavoriteAction";
import { useI18n } from "../lib/i18n";
import type { MediaItem } from "../lib/media";
import {
	fetchContinueWatchingRuntime,
	fetchFavoriteMoviesRuntime,
	fetchFeaturedRuntime,
	fetchIptvShelvesRuntime,
	fetchIptvStatusRuntime,
	fetchLatestMoviesRuntime,
	fetchLatestSeriesRuntime,
	fetchMostPlayedRuntime,
	fetchRecommendedFromItemRuntime,
	fetchSetupStatusRuntime,
} from "../lib/runtime-functions";
import { useTvMode } from "../lib/tv-mode";

const IS_PRERENDER_BUILD = process.env.TSS_PRERENDERING === "true";

/**
 * The title in Home's hero, kept for as long as the app runs: coming back to
 * Home, or Home rendering anew while its lists reload, shows the same title
 * until the TV rotation moves on. Outside the component, so a remount keeps it.
 */
let pinnedHero: MediaItem | null = null;

function getPinnedHero() {
	return pinnedHero;
}

function pinHero(item: MediaItem) {
	pinnedHero = item;
}

function hasGenre(item: MediaItem, genre: string) {
	return item.genres.some((candidate) => candidate.toLowerCase() === genre.toLowerCase());
}

function getSpotlightInsights(
	t: (key: string, params?: Record<string, string | number | undefined>) => string,
	spotlightItem: MediaItem | null,
	continueWatching: MediaItem[],
	favoriteMovies: MediaItem[],
	latestMovies: MediaItem[],
	latestSeries: MediaItem[],
) {
	const genre = spotlightItem?.genres[0];

	if (!spotlightItem || !genre) {
		return [
			{
				label: t("home.pickReason"),
				value: t("home.pickReasonFallbackValue"),
				copy: t("home.pickReasonFallbackCopy"),
			},
		];
	}

	const insights: Array<{ label: string; value: string; copy: string }> = [];

	const queueMatches = continueWatching.filter(
		(item) => item.id !== spotlightItem.id && hasGenre(item, genre),
	);
	if (queueMatches.length > 0) {
		insights.push({
			label: t("home.pickReason"),
			value: genre,
			copy: t("home.pickReasonQueueCopy", { count: queueMatches.length, genre }),
		});
	}

	const favoriteMatches = favoriteMovies.filter(
		(item) => item.id !== spotlightItem.id && hasGenre(item, genre),
	);
	if (favoriteMatches.length > 0) {
		insights.push({
			label: t("home.pickReason"),
			value: genre,
			copy: t("home.pickReasonFavoritesCopy", { count: favoriteMatches.length, genre }),
		});
	}

	const recentMatches = [...latestMovies, ...latestSeries]
		.filter(
			(item, index, items) => items.findIndex((candidate) => candidate.id === item.id) === index,
		)
		.filter((item) => item.id !== spotlightItem.id && hasGenre(item, genre));

	if (recentMatches.length > 0) {
		insights.push({
			label: t("home.pickReason"),
			value: genre,
			copy: t("home.pickReasonRecentCopy", { count: recentMatches.length, genre }),
		});
	}

	if (insights.length === 0) {
		insights.push({
			label: t("home.pickReason"),
			value: genre,
			copy: t("home.pickReasonFallbackCopy"),
		});
	}

	return insights;
}

export const Route = createFileRoute("/")({
	loader: async ({ context: { queryClient } }) => {
		if (IS_PRERENDER_BUILD) {
			return { jellyfin: true, iptv: false };
		}

		const [setupStatus, iptvStatus] = await Promise.all([
			fetchSetupStatusRuntime(),
			fetchIptvStatusRuntime().catch(() => ({ enabled: false, sources: 0 })),
		]);
		const sources = {
			jellyfin: setupStatus.configured,
			iptv: iptvStatus.enabled && iptvStatus.sources > 0,
		};

		if (!sources.jellyfin && !sources.iptv) {
			throw redirect({ to: "/setup" });
		}

		await Promise.all([
			...(sources.jellyfin
				? [
						queryClient.ensureQueryData({
							queryKey: ["featured"],
							queryFn: () => fetchFeaturedRuntime(),
						}),
						queryClient.ensureQueryData({
							queryKey: ["latest-movies"],
							queryFn: () => fetchLatestMoviesRuntime(),
						}),
						queryClient.ensureQueryData({
							queryKey: ["latest-series"],
							queryFn: () => fetchLatestSeriesRuntime(),
						}),
					]
				: []),
			queryClient.ensureQueryData({
				queryKey: ["continue-watching"],
				queryFn: () => fetchContinueWatchingRuntime(),
			}),
		]);
		return sources;
	},
	component: HomePage,
});

function HomePage() {
	const { t } = useI18n();
	const sources = Route.useLoaderData() ?? { jellyfin: true, iptv: false };
	const { data: featured = null, isLoading: featuredLoading } = useQuery({
		queryKey: ["featured"],
		queryFn: () => fetchFeaturedRuntime(),
		enabled: sources.jellyfin,
	});
	const { data: continueWatching = [] } = useQuery({
		queryKey: ["continue-watching"],
		queryFn: () => fetchContinueWatchingRuntime(),
	});
	const { data: latestMovies = [], isLoading: latestMoviesLoading } = useQuery({
		queryKey: ["latest-movies"],
		queryFn: () => fetchLatestMoviesRuntime(),
		enabled: sources.jellyfin,
	});
	const { data: latestSeries = [], isLoading: latestSeriesLoading } = useQuery({
		queryKey: ["latest-series"],
		queryFn: () => fetchLatestSeriesRuntime(),
		enabled: sources.jellyfin,
	});
	const { data: favoriteMovies = [] } = useQuery({
		queryKey: ["favorite-movies"],
		queryFn: () => fetchFavoriteMoviesRuntime(),
		enabled: sources.jellyfin,
	});
	const { data: mostPlayed = [] } = useQuery({
		queryKey: ["most-played"],
		queryFn: () => fetchMostPlayedRuntime(),
		enabled: sources.jellyfin,
	});
	const { data: iptvShelves, isLoading: iptvShelvesLoading } = useQuery({
		queryKey: ["iptv-shelves"],
		queryFn: () => fetchIptvShelvesRuntime(),
		enabled: sources.iptv,
		staleTime: 60_000,
	});
	const iptvChannels = iptvShelves?.favorites ?? [];
	const iptvLive = iptvShelves?.live ?? [];
	const iptvMovies = iptvShelves?.movies ?? [];
	const iptvSeries = iptvShelves?.series ?? [];
	const [heroPick, setHeroPick] = useState<MediaItem | null>(getPinnedHero);
	const [insightIndex, setInsightIndex] = useState(0);
	const [screensaverActive, setScreensaverActive] = useState(false);
	const [screensaverTime, setScreensaverTime] = useState("");
	const { tvMode } = useTvMode();
	const favoriteMutation = useFavoriteAction();
	const heroTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
	const insightTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
	const lastInteractionRef = useRef(Date.now());
	const screensaverCheckRef = useRef<ReturnType<typeof setInterval> | null>(null);
	const screensaverClockRef = useRef<ReturnType<typeof setInterval> | null>(null);

	const freshPool = [
		...(featured ? [featured] : []),
		...latestMovies,
		...latestSeries,
		...iptvSeries.filter((item) => item.backdropUrl),
		...(sources.jellyfin ? [] : iptvMovies.filter((item) => item.posterUrl)),
	].filter((item, index, arr) => arr.findIndex((c) => c.id === item.id) === index);
	// The title on screen stays there: it leads the pool while the lists it
	// came from are refetched (empty for a moment, or reordered, or with
	// another random "featured" title), instead of the hero collapsing and
	// coming back with something else.
	const heroPool =
		heroPick && !freshPool.some((item) => item.id === heroPick.id)
			? [heroPick, ...freshPool]
			: freshPool;
	const heroIndex = heroPick ? heroPool.findIndex((item) => item.id === heroPick.id) : 0;
	const heroPoolRef = useRef(heroPool);
	heroPoolRef.current = heroPool;
	// Until the first title arrives the hero keeps its place, so the rows
	// don't sit at the top and then jump down.
	const heroLoading = sources.jellyfin
		? featuredLoading || latestMoviesLoading || latestSeriesLoading
		: sources.iptv && iptvShelvesLoading;

	useEffect(() => {
		if (heroTimerRef.current) clearInterval(heroTimerRef.current);
		if (tvMode && heroPool.length > 1) {
			heroTimerRef.current = setInterval(() => {
				// Don't swap the title out from under a focused Play button.
				if (document.getElementById("spotlight")?.contains(document.activeElement)) return;
				// The rotation is the one thing that changes the title.
				const pool = heroPoolRef.current;
				const current = Math.max(
					0,
					pool.findIndex((item) => item.id === getPinnedHero()?.id),
				);
				const next = pool[(current + 1) % pool.length];
				if (next) {
					pinHero(next);
					setHeroPick(next);
				}
			}, 15000);
		}
		return () => {
			if (heroTimerRef.current) clearInterval(heroTimerRef.current);
		};
	}, [tvMode, heroPool.length]);

	// Screensaver: activate after 3 min of no interaction; only when not playing
	useEffect(() => {
		const TIMEOUT_MS = 3 * 60 * 1000;

		function resetInteraction() {
			lastInteractionRef.current = Date.now();
			if (screensaverActive) setScreensaverActive(false);
		}

		screensaverCheckRef.current = setInterval(() => {
			if (document.documentElement.dataset.auroraPlaying === "true") return;
			if (Date.now() - lastInteractionRef.current >= TIMEOUT_MS) setScreensaverActive(true);
		}, 10_000);

		window.addEventListener("mousemove", resetInteraction);
		window.addEventListener("keydown", resetInteraction);
		window.addEventListener("touchstart", resetInteraction);
		window.addEventListener("click", resetInteraction);

		return () => {
			if (screensaverCheckRef.current) clearInterval(screensaverCheckRef.current);
			window.removeEventListener("mousemove", resetInteraction);
			window.removeEventListener("keydown", resetInteraction);
			window.removeEventListener("touchstart", resetInteraction);
			window.removeEventListener("click", resetInteraction);
		};
	}, [screensaverActive]);

	// Screensaver clock
	useEffect(() => {
		if (!screensaverActive) {
			if (screensaverClockRef.current) clearInterval(screensaverClockRef.current);
			return;
		}
		function updateClock() {
			setScreensaverTime(new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }));
		}
		updateClock();
		screensaverClockRef.current = setInterval(updateClock, 1000);
		return () => {
			if (screensaverClockRef.current) clearInterval(screensaverClockRef.current);
		};
	}, [screensaverActive]);

	const spotlightItem = heroPool[heroIndex] ?? null;

	// The first title shown is the one the hero keeps for the session.
	useEffect(() => {
		if (spotlightItem && spotlightItem.id !== getPinnedHero()?.id) {
			pinHero(spotlightItem);
			setHeroPick(spotlightItem);
		}
	}, [spotlightItem]);
	const { data: recommendedItems = [] } = useQuery({
		queryKey: ["recommended-from-item", spotlightItem?.id],
		queryFn: () => {
			if (!spotlightItem?.id) throw new Error("Missing spotlight media id.");
			return fetchRecommendedFromItemRuntime({ data: { id: spotlightItem.id } });
		},
		enabled: Boolean(spotlightItem?.id),
	});
	const companionItems = [
		...continueWatching,
		...latestMovies,
		...latestSeries,
		...iptvMovies,
		...iptvSeries,
	]
		.filter(
			(item, index, array) =>
				item.id !== spotlightItem?.id &&
				array.findIndex((candidate) => candidate.id === item.id) === index,
		)
		.slice(0, 5);
	const spotlightInsights = getSpotlightInsights(
		t,
		spotlightItem,
		continueWatching,
		favoriteMovies,
		latestMovies,
		latestSeries,
	);
	const spotlightInsight = spotlightInsights[insightIndex % Math.max(spotlightInsights.length, 1)];

	useEffect(() => {
		setInsightIndex(0);
	}, [spotlightItem?.id]);

	useEffect(() => {
		if (insightTimerRef.current) clearInterval(insightTimerRef.current);
		if (tvMode || spotlightInsights.length <= 1) {
			return () => {
				if (insightTimerRef.current) clearInterval(insightTimerRef.current);
			};
		}

		insightTimerRef.current = setInterval(() => {
			setInsightIndex((current) => (current + 1) % spotlightInsights.length);
		}, 5000);

		return () => {
			if (insightTimerRef.current) clearInterval(insightTimerRef.current);
		};
	}, [tvMode, spotlightInsights.length, spotlightItem?.id]);

	function dispatchSelect(item: MediaItem) {
		window.dispatchEvent(new CustomEvent("aurora:select-media", { detail: item }));
	}

	function dispatchPlay(item: MediaItem, queue: MediaItem[]) {
		window.dispatchEvent(new CustomEvent("aurora:play-media", { detail: { item, queue } }));
	}

	return (
		<main className="home-shell">
			{spotlightItem ? (
				<HeroSection
					item={spotlightItem}
					continueItem={continueWatching[0] ?? null}
					companionItems={companionItems}
					onPlay={() => dispatchPlay(spotlightItem, [spotlightItem, ...recommendedItems])}
					onPlayContinue={(resumeItem) => dispatchPlay(resumeItem, continueWatching)}
					onMoreInfo={() => dispatchSelect(spotlightItem)}
					onSelectCompanion={dispatchSelect}
				/>
			) : heroLoading ? (
				<section className="hero-shell" aria-hidden="true">
					<div className="hero-backdrop-fallback" />
					<div className="hero-backdrop-overlay" />
				</section>
			) : null}

			<div className="home-gradient-band" />

			<div className="page-wrap home-sections">
				{!tvMode && sources.jellyfin ? (
					<section className="overview-band">
						<div className="overview-card">
							<p className="eyebrow">{t("home.libraryPulse")}</p>
							<strong>{latestMovies.length + latestSeries.length}</strong>
							<span>{t("home.libraryPulseCopy")}</span>
						</div>
						<div className="overview-card">
							<p className="eyebrow">{t("home.watchRhythm")}</p>
							<strong>{continueWatching.length}</strong>
							<span>{t("home.watchRhythmCopy")}</span>
						</div>
						<div className="overview-card">
							<p className="eyebrow">{spotlightInsight.label}</p>
							<strong>{spotlightInsight.value}</strong>
							<span>{spotlightInsight.copy}</span>
						</div>
					</section>
				) : null}

				{/* An empty "continue watching" only pushes the rows down. */}
				{continueWatching.length > 0 ? (
					<SectionShelf
						id="continue"
						title={t("home.continue.title")}
						subtitle={t("home.continue.subtitle")}
						items={continueWatching}
						onSelect={dispatchSelect}
						onPlay={(item) => dispatchPlay(item, continueWatching)}
						onToggleFavorite={(item) =>
							favoriteMutation.mutate({ id: item.id, isFavorite: Boolean(item.isFavorite) })
						}
					/>
				) : null}
				{/* Favourite channels get their own row, right above Live TV. */}
				{iptvChannels.length > 0 ? (
					<SectionShelf
						id="channels"
						title={t("home.channels.title")}
						subtitle={t("home.channels.subtitle")}
						items={iptvChannels}
						onSelect={dispatchSelect}
						onPlay={(item) => dispatchPlay(item, iptvChannels)}
						onToggleFavorite={(item) =>
							favoriteMutation.mutate({ id: item.id, isFavorite: Boolean(item.isFavorite) })
						}
						browseTo="/iptv"
						browseSearch={{ tab: "live", favorites: true }}
					/>
				) : null}
				{iptvLive.length > 0 ? (
					<SectionShelf
						id="live"
						title={t("home.live.title")}
						subtitle={t("home.live.subtitle")}
						items={iptvLive}
						onSelect={dispatchSelect}
						onPlay={(item) => dispatchPlay(item, iptvLive)}
						onToggleFavorite={(item) =>
							favoriteMutation.mutate({ id: item.id, isFavorite: Boolean(item.isFavorite) })
						}
						browseTo="/iptv"
					/>
				) : null}
				{sources.jellyfin ? (
					<>
						<SectionShelf
							id="movies"
							title={t("home.movies.title")}
							subtitle={t("home.movies.subtitle")}
							items={latestMovies}
							onSelect={dispatchSelect}
							onPlay={(item) => dispatchPlay(item, latestMovies)}
							onToggleFavorite={(item) =>
								favoriteMutation.mutate({ id: item.id, isFavorite: Boolean(item.isFavorite) })
							}
							browseTo="/library/movies"
						/>
						{favoriteMovies.length > 0 ? (
							<SectionShelf
								id="favorites"
								title={t("home.favorites.title")}
								subtitle={t("home.favorites.subtitle")}
								items={favoriteMovies}
								onSelect={dispatchSelect}
								onPlay={(item) => dispatchPlay(item, favoriteMovies)}
								onToggleFavorite={(item) =>
									favoriteMutation.mutate({ id: item.id, isFavorite: Boolean(item.isFavorite) })
								}
								browseTo="/my-list"
							/>
						) : null}
						<SectionShelf
							id="series"
							title={t("home.series.title")}
							subtitle={t("home.series.subtitle")}
							items={latestSeries}
							onSelect={dispatchSelect}
							onPlay={(item) => dispatchPlay(item, latestSeries)}
							onToggleFavorite={(item) =>
								favoriteMutation.mutate({ id: item.id, isFavorite: Boolean(item.isFavorite) })
							}
							browseTo="/library/series"
						/>
						<SectionShelf
							id="recommended"
							title={t("home.recommended.title")}
							subtitle={t("home.recommended.subtitle")}
							items={recommendedItems}
							onSelect={dispatchSelect}
							onPlay={(item) => dispatchPlay(item, recommendedItems)}
							onToggleFavorite={(item) =>
								favoriteMutation.mutate({ id: item.id, isFavorite: Boolean(item.isFavorite) })
							}
							browseTo="/library/movies"
							emptyTitle={t("home.recommended.emptyTitle")}
							emptyCopy={t("home.recommended.emptyCopy")}
						/>
						{mostPlayed.length > 0 ? (
							<SectionShelf
								id="most-played"
								title={t("home.mostPlayed.title")}
								subtitle={t("home.mostPlayed.subtitle")}
								items={mostPlayed}
								onSelect={dispatchSelect}
								onPlay={(item) => dispatchPlay(item, mostPlayed)}
								onToggleFavorite={(item) =>
									favoriteMutation.mutate({ id: item.id, isFavorite: Boolean(item.isFavorite) })
								}
								browseTo="/history"
							/>
						) : null}
					</>
				) : null}
				{iptvMovies.length > 0 ? (
					<SectionShelf
						id="iptv-movies"
						title={t("home.iptvMovies.title")}
						subtitle={t("home.iptvMovies.subtitle")}
						items={iptvMovies}
						onSelect={dispatchSelect}
						onPlay={(item) => dispatchPlay(item, iptvMovies)}
						onToggleFavorite={(item) =>
							favoriteMutation.mutate({ id: item.id, isFavorite: Boolean(item.isFavorite) })
						}
						browseTo="/library/movies"
					/>
				) : null}
				{iptvSeries.length > 0 ? (
					<SectionShelf
						id="iptv-series"
						title={t("home.iptvSeries.title")}
						subtitle={t("home.iptvSeries.subtitle")}
						items={iptvSeries}
						onSelect={dispatchSelect}
						onPlay={dispatchSelect}
						onToggleFavorite={(item) =>
							favoriteMutation.mutate({ id: item.id, isFavorite: Boolean(item.isFavorite) })
						}
						browseTo="/library/series"
					/>
				) : null}
			</div>

			{screensaverActive && spotlightItem ? (
				<div className="screensaver-shell" onClick={() => setScreensaverActive(false)}>
					{spotlightItem.backdropUrl ? (
						<img src={spotlightItem.backdropUrl} alt="" className="screensaver-backdrop" />
					) : null}
					<div className="screensaver-overlay" />
					<div className="screensaver-clock">{screensaverTime}</div>
					<div className="screensaver-title">
						<p className="eyebrow">{spotlightItem.genres[0] ?? ""}</p>
						<strong>{spotlightItem.title}</strong>
					</div>
				</div>
			) : null}
		</main>
	);
}
