import { useMutation, useQuery } from "@tanstack/react-query";
import {
	Check,
	CheckCircle,
	Circle,
	Heart,
	ListVideo,
	Play,
	Plus,
	RotateCcw,
	Star,
	X,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { formatClock } from "../lib/clock";
import { useI18n } from "../lib/i18n";
import { qualityLabel } from "../lib/iptv/variants";
import {
	type DetailedMediaItem,
	episodeAfter,
	episodeNumbering,
	isResumable,
	type MediaItem,
	parentSeriesOf,
} from "../lib/media";
import {
	fetchItemDetailsRuntime,
	fetchSeriesDetailsRuntime,
	markPlayedRuntime,
} from "../lib/runtime-functions";
import { useTvMode } from "../lib/tv-mode";
import { useLockBodyScroll } from "./useLockBodyScroll";
import { usePrefetchMediaDetails } from "./usePrefetchMediaDetails";

interface MediaSpotlightDialogProps {
	item: MediaItem | null;
	open: boolean;
	onClose: () => void;
	onPlay?: (item: MediaItem, queue?: MediaItem[]) => void;
	onSelectSimilar?: (item: MediaItem) => void;
	onToggleFavorite?: (item: MediaItem) => void;
	onWatchedChange?: (id: string, played: boolean) => void;
}

function formatRuntime(minutes?: number) {
	if (!minutes) return null;
	const hours = Math.floor(minutes / 60);
	const remainingMinutes = minutes % 60;
	return hours > 0 ? `${hours}h ${remainingMinutes}m` : `${remainingMinutes}m`;
}

export function MediaSpotlightDialog({
	item,
	open,
	onClose,
	onPlay,
	onSelectSimilar,
	onToggleFavorite,
	onWatchedChange,
}: MediaSpotlightDialogProps) {
	const { t } = useI18n();
	const { tvMode } = useTvMode();
	useLockBodyScroll(open);
	const prefetchMediaDetails = usePrefetchMediaDetails();
	const [playedOverrides, setPlayedOverrides] = useState<Record<string, boolean>>({});
	const [selectedSeason, setSelectedSeason] = useState<number | null>(null);
	const itemId = item?.id;

	// The TV layer stays mounted from one title to the next (a similar title,
	// an episode's series): start each at its top.
	const tvShellRef = useRef<HTMLDivElement>(null);
	useEffect(() => {
		setSelectedSeason(null);
		if (item?.id) tvShellRef.current?.scrollTo?.({ top: 0 });
	}, [item?.id]);

	const markPlayedMutation = useMutation({
		mutationFn: (vars: { id: string; played: boolean }) => markPlayedRuntime({ data: vars }),
	});

	function handleToggleWatched(episode: MediaItem) {
		const current = playedOverrides[episode.id] ?? episode.played ?? false;
		const next = !current;
		setPlayedOverrides((prev) => ({ ...prev, [episode.id]: next }));
		markPlayedMutation.mutate({ id: episode.id, played: next });
		onWatchedChange?.(episode.id, next);
	}

	function handleToggleItemWatched() {
		const current = playedOverrides[detail.id] ?? detail.played ?? false;
		const next = !current;
		setPlayedOverrides((prev) => ({ ...prev, [detail.id]: next }));
		markPlayedMutation.mutate({ id: detail.id, played: next });
		onWatchedChange?.(detail.id, next);
	}

	const { data, isLoading } = useQuery({
		queryKey: ["item-details", itemId],
		queryFn: () => {
			if (!itemId) throw new Error("Missing media item id.");
			return fetchItemDetailsRuntime({ data: { id: itemId } });
		},
		enabled: open && Boolean(itemId) && item?.type !== "series",
	});

	const { data: seriesData, isLoading: seriesLoading } = useQuery({
		queryKey: ["series-details", itemId],
		queryFn: () => {
			if (!itemId) throw new Error("Missing media item id.");
			return fetchSeriesDetailsRuntime({ data: { id: itemId } });
		},
		enabled: open && Boolean(itemId) && item?.type === "series",
	});

	// An episode opened on its own (from Continue watching) shows where it
	// belongs on a TV: its series, and the episode after it. Same query as the
	// series' own details, so "Go to series" opens them at once.
	const parentSeries = item ? parentSeriesOf(item) : null;
	const parentSeriesId = parentSeries?.id;
	const { data: parentSeriesData } = useQuery({
		queryKey: ["series-details", parentSeriesId],
		queryFn: () => {
			if (!parentSeriesId) throw new Error("Missing series id.");
			return fetchSeriesDetailsRuntime({ data: { id: parentSeriesId } });
		},
		enabled: open && tvMode && Boolean(parentSeriesId),
	});

	// On a TV, Play is where the remote should start, but a series' Play waits
	// for its episodes, so the layer opened with focus on Close. Move it to
	// Play once that can be pressed, unless the viewer has moved on.
	const tvPlayRef = useRef<HTMLButtonElement>(null);
	const tvPlayReady =
		open && Boolean(onPlay) && !(item?.type === "series" ? seriesLoading : isLoading);
	useEffect(() => {
		const play = tvPlayRef.current;
		if (!tvMode || !tvPlayReady || !play || play.disabled) return;
		const active = document.activeElement;
		const shell = play.closest(".tv-detail-shell");
		if (!shell?.contains(active) || active?.classList.contains("tv-detail-close")) {
			play.focus({ preventScroll: true });
			play.scrollIntoView?.({ block: "nearest" });
		}
	}, [tvMode, tvPlayReady]);

	if (!open || !item) return null;
	const activeItem = item;

	const detail: DetailedMediaItem = (activeItem.type === "series"
		? seriesData?.item
		: data?.item) ?? { ...activeItem, cast: [], studios: [], tags: [] };
	const similar =
		activeItem.type === "series" ? (seriesData?.similar ?? []) : (data?.similar ?? []);
	// Other versions of a live channel (HD, HEVC, 4K…), from IPTV details.
	const variants: MediaItem[] =
		data && "variants" in data && Array.isArray(data.variants) ? data.variants : [];
	const episodes = activeItem.type === "series" ? (seriesData?.episodes ?? []) : [];
	const nextUp = activeItem.type === "series" ? (seriesData?.nextUp ?? []) : [];
	const loadingState = activeItem.type === "series" ? seriesLoading : isLoading;
	const resumable = isResumable(detail);
	const playDisabled = !onPlay || (activeItem.type === "series" && loadingState);

	const seasons = [...new Set(episodes.map((e) => e.seasonNumber ?? 1))].sort((a, b) => a - b);
	const activeSeason = selectedSeason ?? nextUp[0]?.seasonNumber ?? seasons[0] ?? 1;
	const seasonEpisodes = episodes.filter((e) => (e.seasonNumber ?? 1) === activeSeason);

	const metadata = [detail.year, formatRuntime(detail.runtimeMinutes), detail.ageRating].filter(
		Boolean,
	);

	// An episode's place in its series (TV only; see the query above).
	const seriesEpisodes = parentSeriesData?.episodes ?? [];
	const following = episodeAfter(activeItem, seriesEpisodes);
	const numbering = episodeNumbering(detail);
	const seriesTitle = detail.seriesTitle ?? parentSeriesData?.item.title;

	function selectItem(target: MediaItem) {
		if (onSelectSimilar) onSelectSimilar(target);
		else window.dispatchEvent(new CustomEvent("aurora:select-media", { detail: target }));
	}

	function playAction() {
		if (activeItem.type === "series") {
			const target = nextUp[0] ?? episodes[0] ?? detail;
			const targetIdx = episodes.findIndex((e) => e.id === target.id);
			onPlay?.(target, targetIdx >= 0 ? episodes.slice(targetIdx) : episodes);
		} else if (following) {
			// The episodes after it follow, as from the series' episode list.
			onPlay?.(detail, [detail, ...seriesEpisodes.slice(following.index + 1)]);
		} else {
			onPlay?.(detail);
		}
	}

	const playLabel =
		activeItem.type === "channel"
			? t("dialog.watchLive")
			: activeItem.type === "series"
				? isResumable(nextUp[0] ?? episodes[0] ?? detail)
					? t("hero.resumeNow")
					: t("hero.playNow")
				: resumable
					? t("hero.resumeNow")
					: t("hero.playNow");

	// ── TV mode: full-screen detail view ──────────────────────────────────────
	if (tvMode) {
		return (
			<div
				ref={tvShellRef}
				className="tv-detail-shell"
				role="dialog"
				aria-modal="true"
				aria-labelledby="aurora-dialog-title"
			>
				{detail.backdropUrl ? (
					<img src={detail.backdropUrl} alt="" className="tv-detail-backdrop" />
				) : null}
				<div className="tv-detail-overlay" />

				<button
					type="button"
					className="icon-button tv-detail-close"
					onClick={onClose}
					data-aurora-overlay-close
					aria-label={t("dialog.closeDetails")}
				>
					<X size={22} />
				</button>

				<div className="tv-detail-content page-wrap">
					<div className="tv-detail-copy">
						{seriesTitle && activeItem.type === "episode" ? (
							<p className="eyebrow tv-detail-eyebrow">{seriesTitle}</p>
						) : null}
						{detail.logoUrl ? (
							<img src={detail.logoUrl} alt={detail.title} className="hero-logo" />
						) : (
							<h2 id="aurora-dialog-title" className="tv-detail-title">
								{detail.title}
							</h2>
						)}

						<div className="dialog-meta">
							{numbering ? <span className="tv-detail-numbering">{numbering}</span> : null}
							{metadata.map((entry) => (
								<span key={entry}>{entry}</span>
							))}
							{detail.rating != null ? (
								<span className="dialog-rating">
									<Star size={14} fill="currentColor" /> {detail.rating.toFixed(1)}
								</span>
							) : null}
						</div>

						{detail.type === "channel" ? (
							<ChannelGuide epg={detail.epg} />
						) : detail.overview ? (
							<p className="tv-detail-overview">{detail.overview}</p>
						) : null}

						<div className="tv-detail-actions">
							<button
								type="button"
								ref={tvPlayRef}
								className="primary-action"
								onClick={playAction}
								disabled={playDisabled}
								data-tv-autofocus
							>
								<Play size={20} fill="currentColor" /> {playLabel}
							</button>
							{parentSeries ? (
								<button
									type="button"
									className="secondary-action"
									onClick={() => selectItem(parentSeriesData?.item ?? parentSeries)}
								>
									<ListVideo size={18} /> {t("dialog.goToSeries")}
								</button>
							) : null}
							<button
								type="button"
								className="secondary-action"
								onClick={() => onToggleFavorite?.(detail)}
							>
								{detail.isFavorite ? (
									<>
										<Check size={18} /> {t("dialog.inMyList")}
									</>
								) : (
									<>
										<Plus size={18} /> {t("dialog.addToMyList")}
									</>
								)}
							</button>
							{activeItem.type !== "series" && activeItem.type !== "channel" ? (
								<button
									type="button"
									className="secondary-action"
									onClick={handleToggleItemWatched}
								>
									{(playedOverrides[detail.id] ?? detail.played) ? (
										<>
											<CheckCircle size={18} /> {t("dialog.markUnwatched")}
										</>
									) : (
										<>
											<Circle size={18} /> {t("dialog.markWatched")}
										</>
									)}
								</button>
							) : null}
						</div>

						{detail.genres.length ? (
							<div className="chip-row">
								{detail.genres.slice(0, 5).map((genre) => (
									<span key={genre} className="genre-chip">
										{genre}
									</span>
								))}
							</div>
						) : null}
					</div>

					<div className="tv-detail-lower">
						{/* The day's schedule goes below the actions, so Watch live
						    is on screen when the page opens. */}
						{detail.type === "channel" ? (
							<>
								<ChannelVersions current={detail.id} variants={variants} onPlay={onPlay} />
								<ChannelSchedule channel={detail} onPlay={onPlay} />
							</>
						) : null}
						{item.type === "series" ? (
							<div className="tv-episodes-section">
								<div className="tv-episodes-head">
									<p className="tv-detail-section-label">{t("dialog.episodes")}</p>
									{seasons.length > 1 ? (
										<div className="tv-season-tabs">
											{seasons.map((s) => (
												<button
													key={s}
													type="button"
													className={`tv-season-tab${activeSeason === s ? " tv-season-tab-active" : ""}`}
													onClick={() => setSelectedSeason(s)}
												>
													{t("generic.season")} {s}
												</button>
											))}
										</div>
									) : null}
								</div>

								{seriesLoading ? (
									<p className="tv-detail-section-label" style={{ opacity: 0.5 }}>
										{t("dialog.loadingCredits")}
									</p>
								) : seasonEpisodes.length === 0 ? (
									<p className="tv-detail-section-label" style={{ opacity: 0.5 }}>
										{t("dialog.noEpisodes")}
									</p>
								) : (
									<div className="tv-episode-list">
										{seasonEpisodes.map((episode) => {
											const globalIdx = episodes.indexOf(episode);
											return (
												<TvEpisodeRow
													key={episode.id}
													episode={episode}
													nextUp={nextUp[0]?.id === episode.id}
													onPlay={() =>
														onPlay?.(
															episode,
															globalIdx >= 0 ? episodes.slice(globalIdx) : [episode],
														)
													}
												/>
											);
										})}
									</div>
								)}
							</div>
						) : null}

						{following ? (
							<section>
								<p className="tv-detail-section-label">{t("player.upNext")}</p>
								<TvEpisodeRow
									episode={following.next}
									label={episodeNumbering(following.next) ?? undefined}
									onPlay={() => onPlay?.(following.next, seriesEpisodes.slice(following.index + 1))}
								/>
							</section>
						) : null}

						{detail.cast.length > 0 ? (
							<div>
								<p className="tv-detail-section-label">{t("dialog.castCrew")}</p>
								<div className="tv-detail-scroll-row">
									{detail.cast.map((person) => (
										<div key={person.id} className="tv-cast-card">
											{person.imageUrl ? (
												<img src={person.imageUrl} alt={person.name} className="tv-cast-photo" />
											) : (
												<div className="tv-cast-photo-fallback">{person.name.slice(0, 1)}</div>
											)}
											<strong>{person.name}</strong>
											{person.role ? <span>{person.role}</span> : null}
										</div>
									))}
								</div>
							</div>
						) : null}

						{/* For an episode these are other series, not more of this one;
						    its series and the next episode stand in for them. A
						    section, so focusing a card brings the whole card and the
						    row's title into view. */}
						{similar.length > 0 && activeItem.type !== "episode" ? (
							<section>
								<p className="tv-detail-section-label">{t("dialog.moreLikeThis")}</p>
								<div className="tv-detail-scroll-row" data-tv-row>
									{similar.slice(0, 12).map((similarItem, index) => (
										<button
											key={similarItem.id}
											type="button"
											className="tv-similar-card"
											// Down from a wide control (an episode) starts the row
											// at its first card, not the one under the middle.
											data-tv-entry={index === 0 ? true : undefined}
											onClick={() => onSelectSimilar?.(similarItem)}
											onMouseEnter={() =>
												void prefetchMediaDetails(similarItem).catch(() => undefined)
											}
											onFocus={() => void prefetchMediaDetails(similarItem).catch(() => undefined)}
										>
											{similarItem.posterUrl ? (
												<img
													src={similarItem.posterUrl}
													alt={similarItem.title}
													className="tv-similar-poster"
												/>
											) : (
												<div className="tv-similar-poster-fallback" />
											)}
											<strong>{similarItem.title}</strong>
											<span>
												{[similarItem.year, similarItem.ageRating].filter(Boolean).join(" • ")}
											</span>
										</button>
									))}
								</div>
							</section>
						) : null}
					</div>
				</div>
			</div>
		);
	}

	// ── Regular dialog ─────────────────────────────────────────────────────────
	return (
		<div className="dialog-backdrop" onClick={onClose} role="presentation">
			<div
				className="dialog-panel"
				onClick={(event) => event.stopPropagation()}
				role="dialog"
				aria-modal="true"
				aria-labelledby="aurora-dialog-title"
			>
				<button
					type="button"
					className="icon-button dialog-close"
					onClick={onClose}
					data-aurora-overlay-close
					aria-label={t("dialog.closeDetails")}
				>
					<X size={18} />
				</button>

				<div className="dialog-hero">
					{activeItem.backdropUrl ? (
						<img src={activeItem.backdropUrl} alt="" className="dialog-hero-image" />
					) : (
						<div className="dialog-hero-fallback" />
					)}
					<div className="dialog-hero-overlay" />
				</div>

				<div className="dialog-body">
					<div className="dialog-header-block">
						{detail.posterUrl ? (
							<img
								src={detail.posterUrl}
								alt={detail.title}
								className={`dialog-poster-thumb${detail.type === "channel" ? " dialog-poster-logo" : ""}`}
							/>
						) : null}

						<div className="dialog-copy-block">
							<p className="eyebrow">
								{detail.type === "series"
									? t("dialog.seriesSpotlight")
									: detail.type === "channel"
										? t("dialog.liveSpotlight")
										: t("dialog.movieSpotlight")}
							</p>
							<h2 id="aurora-dialog-title" className="dialog-title">
								{detail.title}
							</h2>

							<div className="dialog-meta">
								{metadata.map((entry) => (
									<span key={entry}>{entry}</span>
								))}
								{detail.rating != null ? (
									<span className="dialog-rating">
										<Star size={14} fill="currentColor" /> {detail.rating.toFixed(1)}
									</span>
								) : null}
							</div>

							<div className="dialog-actions">
								<button
									type="button"
									className="primary-action"
									onClick={playAction}
									disabled={!onPlay || (activeItem.type === "series" && loadingState)}
								>
									<Play size={18} fill="currentColor" /> {playLabel}
								</button>
								<button
									type="button"
									className="secondary-action"
									onClick={() => onToggleFavorite?.(detail)}
								>
									{detail.isFavorite ? (
										<>
											<Check size={18} /> {t("dialog.inMyList")}
										</>
									) : (
										<>
											<Plus size={18} /> {t("dialog.addToMyList")}
										</>
									)}
								</button>
								{activeItem.type !== "series" && activeItem.type !== "channel" ? (
									<button
										type="button"
										className="secondary-action"
										onClick={handleToggleItemWatched}
									>
										{(playedOverrides[detail.id] ?? detail.played) ? (
											<>
												<CheckCircle size={18} /> {t("dialog.markUnwatched")}
											</>
										) : (
											<>
												<Circle size={18} /> {t("dialog.markWatched")}
											</>
										)}
									</button>
								) : null}
							</div>

							{detail.type === "channel" ? (
								<>
									<ChannelGuide epg={detail.epg} loading={loadingState} />
									<ChannelVersions current={detail.id} variants={variants} onPlay={onPlay} />
									<ChannelSchedule channel={detail} onPlay={onPlay} />
								</>
							) : (
								<p className="dialog-overview">{detail.overview || t("dialog.noSynopsis")}</p>
							)}

							{detail.genres.length ? (
								<div className="chip-row">
									{detail.genres.slice(0, 5).map((genre) => (
										<span key={genre} className="genre-chip">
											{genre}
										</span>
									))}
								</div>
							) : null}

							{detail.studios.length || detail.tags.length ? (
								<div className="detail-meta-inline">
									{detail.studios.length ? (
										<span className="detail-meta-item">
											<span className="detail-meta-label">{t("dialog.studios")}</span>
											{detail.studios.slice(0, 3).join(", ")}
										</span>
									) : null}
									{detail.tags.length ? (
										<span className="detail-meta-item">
											<span className="detail-meta-label">{t("dialog.tags")}</span>
											{detail.tags.slice(0, 5).join(", ")}
										</span>
									) : null}
								</div>
							) : null}
						</div>
					</div>
				</div>

				<div className="dialog-lower">
					{detail.type === "series" ? (
						<section className="detail-section">
							<div className="detail-section-head">
								<p className="eyebrow">{t("dialog.episodes")}</p>
								{nextUp.length ? (
									<span className="detail-loading">{t("dialog.nextUpReady")}</span>
								) : null}
							</div>
							{nextUp.length ? (
								<div className="episode-highlight">
									<div>
										<span className="eyebrow">{t("dialog.continueWith")}</span>
										<h3>{nextUp[0].title}</h3>
										<p>
											{[
												nextUp[0].seriesTitle,
												nextUp[0].seasonNumber ? `S${nextUp[0].seasonNumber}` : null,
												nextUp[0].episodeNumber ? `E${nextUp[0].episodeNumber}` : null,
											]
												.filter(Boolean)
												.join(" • ")}
										</p>
									</div>
									<button
										type="button"
										className="primary-action"
										onClick={() => {
											const idx = episodes.findIndex((e) => e.id === nextUp[0].id);
											onPlay?.(nextUp[0], idx >= 0 ? episodes.slice(idx) : episodes);
										}}
									>
										<Play size={18} fill="currentColor" />{" "}
										{isResumable(nextUp[0]) ? t("dialog.resumeNextUp") : t("dialog.playNextUp")}
									</button>
								</div>
							) : null}

							{seasons.length > 1 ? (
								<div className="detail-season-tabs">
									{seasons.map((s) => (
										<button
											key={s}
											type="button"
											className={`detail-season-tab${activeSeason === s ? " detail-season-tab-active" : ""}`}
											onClick={() => setSelectedSeason(s)}
										>
											{t("generic.season")} {s}
										</button>
									))}
								</div>
							) : null}

							{episodes.length ? (
								<div className="episode-list">
									{seasonEpisodes.map((episode) => {
										const isPlayed = playedOverrides[episode.id] ?? episode.played ?? false;
										return (
											<div
												key={episode.id}
												className={`episode-row${isPlayed ? " episode-row-watched" : ""}`}
											>
												<button
													type="button"
													className="episode-row-body"
													onClick={() => {
														const idx = episodes.indexOf(episode);
														onPlay?.(episode, episodes.slice(idx));
													}}
												>
													<div>
														<strong>{episode.title}</strong>
														<span>
															{[
																episode.episodeNumber
																	? `${t("generic.episode")} ${episode.episodeNumber}`
																	: null,
																episode.runtimeMinutes ? `${episode.runtimeMinutes}m` : null,
															]
																.filter(Boolean)
																.join(" • ")}
														</span>
													</div>
													<span className="episode-progress">
														{isPlayed
															? t("dialog.playEpisode")
															: episode.progress
																? t("hero.progressWatched", {
																		progress: Math.round(episode.progress),
																	})
																: isResumable(episode)
																	? t("card.resume")
																	: t("dialog.playEpisode")}
													</span>
												</button>
												<button
													type="button"
													className="icon-button episode-watched-toggle"
													onClick={() => handleToggleWatched(episode)}
													aria-label={
														isPlayed ? t("dialog.markUnwatched") : t("dialog.markWatched")
													}
												>
													{isPlayed ? <CheckCircle size={16} /> : <Circle size={16} />}
												</button>
											</div>
										);
									})}
								</div>
							) : (
								<p className="detail-empty">{t("dialog.noEpisodes")}</p>
							)}
						</section>
					) : null}

					{detail.type !== "channel" ? (
						<section className="detail-section">
							<div className="detail-section-head">
								<p className="eyebrow">{t("dialog.castCrew")}</p>
								{loadingState ? (
									<span className="detail-loading">{t("dialog.loadingCredits")}</span>
								) : null}
							</div>
							{detail.cast.length ? (
								<div className="cast-grid">
									{detail.cast.map((person) => (
										<article key={person.id} className="cast-card">
											{person.imageUrl ? (
												<img src={person.imageUrl} alt={person.name} className="cast-photo" />
											) : (
												<div className="cast-photo cast-photo-fallback">
													<span>{person.name.slice(0, 1)}</span>
												</div>
											)}
											<strong>{person.name}</strong>
											<span>{person.role ?? person.type ?? t("dialog.castFallback")}</span>
										</article>
									))}
								</div>
							) : (
								<p className="detail-empty">{t("dialog.noCast")}</p>
							)}
						</section>
					) : null}

					<section className="detail-section">
						<div className="detail-section-head">
							<p className="eyebrow">{t("dialog.moreLikeThis")}</p>
						</div>
						{similar.length ? (
							<div className="similar-grid">
								{similar.slice(0, 6).map((similarItem) => (
									<button
										key={similarItem.id}
										type="button"
										className="similar-card"
										onClick={() => onSelectSimilar?.(similarItem)}
										onMouseEnter={() =>
											void prefetchMediaDetails(similarItem).catch(() => undefined)
										}
										onFocus={() => void prefetchMediaDetails(similarItem).catch(() => undefined)}
									>
										{similarItem.posterUrl ? (
											<img
												src={similarItem.posterUrl}
												alt={similarItem.title}
												className="similar-poster"
											/>
										) : (
											<div className="similar-poster similar-poster-fallback" />
										)}
										<strong>{similarItem.title}</strong>
										<span>
											{[similarItem.year, similarItem.ageRating].filter(Boolean).join(" • ")}
										</span>
									</button>
								))}
							</div>
						) : (
							<p className="detail-empty">{t("dialog.noSimilar")}</p>
						)}
					</section>
				</div>
			</div>
		</div>
	);
}

/** An episode in the TV detail view: still, number, title; OK plays it. */
function TvEpisodeRow({
	episode,
	label,
	nextUp = false,
	onPlay,
}: {
	episode: MediaItem;
	/** Instead of "Episode 4" (another season's, "S2 · E1"). */
	label?: string;
	nextUp?: boolean;
	onPlay: () => void;
}) {
	const { t } = useI18n();
	return (
		<button
			type="button"
			className={`tv-episode-row${nextUp ? " tv-episode-next-up" : ""}${episode.played ? " tv-episode-watched" : ""}`}
			onClick={onPlay}
		>
			<div className="tv-episode-thumb-wrap">
				{(episode.backdropUrl ?? episode.posterUrl) ? (
					<img src={episode.backdropUrl ?? episode.posterUrl} alt="" className="tv-episode-thumb" />
				) : (
					<div className="tv-episode-thumb tv-episode-thumb-fallback">
						<span>{episode.episodeNumber}</span>
					</div>
				)}
				{episode.played ? (
					<div className="tv-episode-watched-overlay">
						<CheckCircle size={20} />
					</div>
				) : episode.progress ? (
					<div className="tv-episode-progress">
						<div className="tv-episode-progress-fill" style={{ width: `${episode.progress}%` }} />
					</div>
				) : null}
			</div>
			<div className="tv-episode-info">
				<span className="tv-episode-num">
					{label ?? `${t("generic.episode")} ${episode.episodeNumber}`}
					{nextUp ? <span className="tv-episode-next-badge">{t("dialog.nextUpReady")}</span> : null}
				</span>
				<strong className="tv-episode-title">{episode.title}</strong>
				{episode.runtimeMinutes ? (
					<span className="tv-episode-runtime">{episode.runtimeMinutes}m</span>
				) : null}
			</div>
			<Play size={18} fill="currentColor" className="tv-episode-play-icon" />
		</button>
	);
}

/**
 * The versions of a channel the provider lists (HD, HEVC, 4K, a raw feed),
 * best first, to watch another one than the list shows. The one you watch
 * last is the one the list shows next time.
 */
function ChannelVersions({
	current,
	variants,
	onPlay,
}: {
	current: string;
	variants: MediaItem[];
	onPlay?: (item: MediaItem) => void;
}) {
	const { t } = useI18n();
	if (variants.length < 2) return null;
	return (
		<section className="channel-versions">
			<p className="eyebrow">{t("iptv.versions")}</p>
			<ul>
				{variants.map((variant) => {
					const quality = qualityLabel(variant.title);
					const isCurrent = variant.id === current;
					return (
						<li key={variant.id}>
							<button
								type="button"
								className={`channel-version${isCurrent ? " channel-version-current" : ""}`}
								aria-current={isCurrent ? "true" : undefined}
								onClick={() => onPlay?.(variant)}
							>
								<Play size={14} fill="currentColor" aria-hidden="true" />
								<span className="channel-version-title">{variant.title}</span>
								{quality ? <span className="channel-version-quality">{quality}</span> : null}
								{variant.isFavorite ? (
									<Heart size={13} fill="currentColor" className="channel-version-favorite" />
								) : null}
								{isCurrent ? (
									<span className="channel-version-note">{t("iptv.versionThis")}</span>
								) : null}
							</button>
						</li>
					);
				})}
			</ul>
		</section>
	);
}

/** What's on a live channel now and next. */
function ChannelGuide({ epg, loading }: { epg?: MediaItem["epg"]; loading?: boolean }) {
	const { t } = useI18n();
	const now = epg?.now;
	const next = epg?.next;
	if (!now && !next) {
		return (
			<p className="dialog-overview">{loading ? t("dialog.loadingGuide") : t("dialog.noGuide")}</p>
		);
	}
	const progress = now
		? Math.min(100, Math.max(0, ((Date.now() - now.start) / (now.end - now.start)) * 100))
		: 0;
	return (
		<div className="channel-guide">
			{now ? (
				<div className="channel-guide-row channel-guide-now">
					<span className="channel-guide-time">
						{t("dialog.onNow")} · {formatClock(now.start)}–{formatClock(now.end)}
					</span>
					<strong>{now.title}</strong>
					<div className="channel-guide-progress">
						<span style={{ width: `${progress}%` }} />
					</div>
					{now.description ? <p>{now.description}</p> : null}
				</div>
			) : null}
			{next ? (
				<div className="channel-guide-row">
					<span className="channel-guide-time">
						{t("dialog.upNext")} · {formatClock(next.start)}
					</span>
					<strong>{next.title}</strong>
				</div>
			) : null}
		</div>
	);
}

/**
 * The day's guide for a channel. Earlier programmes the provider keeps in
 * its archive can be watched back from the start.
 */
function ChannelSchedule({
	channel,
	onPlay,
}: {
	channel: MediaItem;
	onPlay?: (item: MediaItem, queue?: MediaItem[]) => void;
}) {
	const { t } = useI18n();
	const listRef = useRef<HTMLOListElement>(null);
	const schedule = channel.schedule ?? [];
	const now = Date.now();
	const currentIndex = schedule.findIndex((programme) => programme.end > now);

	useEffect(() => {
		const current = listRef.current?.querySelector<HTMLElement>(".channel-schedule-now");
		if (current && listRef.current)
			listRef.current.scrollTop = Math.max(0, current.offsetTop - listRef.current.offsetTop - 80);
	}, [schedule.length]);

	if (schedule.length < 3) return null;

	function replay(programme: (typeof schedule)[number]) {
		if (!programme.replayId) return;
		onPlay?.({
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
		});
	}

	let lastDay = "";
	return (
		<section className="channel-schedule">
			<p className="eyebrow">{t("dialog.schedule")}</p>
			<ol ref={listRef}>
				{schedule.map((programme, index) => {
					const day = new Date(programme.start).toLocaleDateString([], {
						weekday: "long",
						day: "numeric",
						month: "long",
					});
					const showDay = day !== lastDay;
					lastDay = day;
					const state =
						index < currentIndex
							? "past"
							: index === currentIndex && programme.start <= now
								? "now"
								: "later";
					return (
						<li key={programme.start} className={`channel-schedule-${state}`}>
							{showDay ? <p className="channel-schedule-day">{day}</p> : null}
							<div className="channel-schedule-row">
								<span className="channel-schedule-time">{formatClock(programme.start)}</span>
								<span className="channel-schedule-copy">
									<strong>{programme.title}</strong>
									{programme.description ? <span>{programme.description}</span> : null}
								</span>
								{state === "now" ? (
									<button
										type="button"
										className="secondary-action channel-schedule-action"
										onClick={() => onPlay?.(channel)}
										data-tv-focusable="true"
									>
										<Play size={14} fill="currentColor" /> {t("dialog.watchLive")}
									</button>
								) : programme.replayId ? (
									<button
										type="button"
										className="secondary-action channel-schedule-action"
										onClick={() => replay(programme)}
										data-tv-focusable="true"
									>
										<RotateCcw size={14} /> {t("dialog.watchBack")}
									</button>
								) : null}
							</div>
						</li>
					);
				})}
			</ol>
		</section>
	);
}
