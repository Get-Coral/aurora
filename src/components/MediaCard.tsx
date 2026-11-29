import { Check, CheckCircle, Heart, Info, Layers, Play, Plus, Radio, Star } from "lucide-react";
import { useState } from "react";
import { useI18n } from "../lib/i18n";
import { isResumable, type MediaItem } from "../lib/media";
import { airingLabel } from "../lib/search-labels";
import { useTvMode } from "../lib/tv-mode";
import { usePrefetchMediaDetails } from "./usePrefetchMediaDetails";

interface MediaCardProps {
	item: MediaItem;
	onClick?: () => void;
	priority?: boolean;
	variant?: "feature" | "poster" | "standard";
	onPlay?: (item: MediaItem) => void;
	onToggleFavorite?: (item: MediaItem) => void;
	/**
	 * The card sits in a row or channel grid where a TV shows only its artwork
	 * and title (see the TV rules in styles.css): the play hint isn't rendered.
	 */
	compact?: boolean;
}

/** Up to two initials for a channel without a logo: "SKY SPORTS ACTION" → "SS". */
function monogram(title: string) {
	const initials = title
		.split(/\s+/)
		.map((word) => word.match(/[\p{L}\p{N}]/u)?.[0] ?? "")
		.filter(Boolean)
		.slice(0, 2)
		.join("");
	return (initials || title.slice(0, 1)).toUpperCase();
}

export function MediaCard({
	item,
	onClick,
	priority = false,
	variant = "standard",
	onPlay,
	onToggleFavorite,
	compact = false,
}: MediaCardProps) {
	const { t } = useI18n();
	const { tvMode } = useTvMode();
	const resumable = isResumable(item);
	const prefetchMediaDetails = usePrefetchMediaDetails();
	const [imageFailed, setImageFailed] = useState(false);
	const channel = item.type === "channel";
	// TV mode hides the hover actions on every card, the play hint on posters
	// and compact cards, and the badges on top of posters (OK opens the card,
	// the remote's play key plays it). Hidden or not, those are up to six SVG
	// icons per card, so on a TV they aren't rendered at all: a page of rows
	// holds hundreds of cards and a slow TV spent seconds creating them.
	const showHoverActions = !tvMode;
	const showPlayHint = !tvMode || (!compact && variant !== "poster");
	const showTopline = !tvMode || variant !== "poster";
	const hasArtwork = Boolean(item.backdropUrl ?? item.posterUrl) && !imageFailed;
	// Without artwork a film or series shows its title large in the artwork's
	// place, so the line below doesn't repeat it. (An episode's stand-in names
	// its series; the episode title stays below.)
	const titleInArtwork = !hasArtwork && !channel && item.type !== "episode";
	// A programme from the guide (search results) shows itself, on its channel.
	const airing = item.airing;
	const onNow = airing ?? item.epg?.now;
	const liveProgress =
		onNow && onNow.start <= Date.now()
			? Math.min(100, Math.max(0, ((Date.now() - onNow.start) / (onNow.end - onNow.start)) * 100))
			: null;

	// A channel with more versions (HD, HEVC, 4K…) to pick from in its details.
	const variantsLabel =
		item.variants && item.variants > 1
			? t("iptv.versionsCount", { count: item.variants })
			: undefined;
	const variantsBadge = (className: string) =>
		variantsLabel ? (
			<span className={className} title={variantsLabel} role="img" aria-label={variantsLabel}>
				<Layers size={12} aria-hidden="true" /> {item.variants}
			</span>
		) : null;

	function handlePrefetch() {
		void prefetchMediaDetails(item).catch(() => undefined);
	}

	return (
		<div
			className={`media-card media-card-${variant}${channel ? " media-card-channel" : ""}${item.played && !channel ? " media-card-watched" : ""}`}
			onClick={onClick}
			onMouseEnter={handlePrefetch}
			onFocus={handlePrefetch}
			onTouchStart={handlePrefetch}
			role="button"
			tabIndex={0}
			onKeyDown={(e) => {
				// OK opens the details, as on Plex and Jellyfin; the remote's
				// play key starts playback straight from the card.
				if (e.key === "Enter") {
					e.preventDefault();
					onClick?.();
				} else if (tvMode && onPlay && (e.key === "MediaPlayPause" || e.key === "MediaPlay")) {
					e.preventDefault();
					onPlay(item);
				}
			}}
			data-tv-focusable="true"
		>
			{hasArtwork ? (
				<img
					onError={() => setImageFailed(true)}
					onLoad={(event) => {
						// Some providers answer a missing poster with a 1×1 pixel
						// image; that is no artwork either. (Channel logos can be SVGs
						// without a size of their own, so they are left alone.)
						const image = event.currentTarget;
						if (!channel && image.naturalWidth < 8 && image.naturalHeight < 8) setImageFailed(true);
					}}
					referrerPolicy="no-referrer"
					src={
						variant === "poster"
							? (item.posterUrl ?? item.backdropUrl)
							: (item.backdropUrl ?? item.posterUrl)
					}
					alt={item.title}
					loading={priority ? "eager" : "lazy"}
				/>
			) : channel ? (
				// In the logo's place, above the name, never over it.
				<div className="media-card-fallback media-card-fallback-channel" aria-hidden="true">
					<span>{monogram(item.title)}</span>
				</div>
			) : (
				// A title without artwork gets a poster of its own: its name on
				// the app's gradient, where the artwork would be.
				<div
					className="media-card-fallback media-card-fallback-title"
					aria-hidden={!titleInArtwork}
				>
					<span>{titleInArtwork ? item.title : (item.seriesTitle ?? item.title)}</span>
				</div>
			)}

			<div className="card-overlay" />

			{/* On a TV a channel card hides its top line, so the versions
			    marker sits in the corner on its own. */}
			{tvMode ? variantsBadge("card-variants card-variants-corner") : null}

			{channel ? (
				liveProgress != null ? (
					<div className="card-progress-bar">
						<div className="card-progress-fill" style={{ width: `${liveProgress}%` }} />
					</div>
				) : null
			) : item.played ? (
				<div className="card-watched-badge" aria-hidden="true">
					<CheckCircle size={14} />
				</div>
			) : item.progress != null && item.progress > 0 ? (
				<div className="card-progress-bar">
					<div className="card-progress-fill" style={{ width: `${item.progress}%` }} />
				</div>
			) : null}

			{showTopline ? (
				<div className="card-topline">
					{/* Only kinds that need saying get a label; a film is the default. */}
					{channel || item.type === "series" || item.type === "episode" ? (
						<span className={channel ? "card-format card-format-live" : "card-format"}>
							{channel ? (
								<>
									<Radio size={12} /> {t("card.live")}
								</>
							) : item.type === "series" ? (
								t("card.series")
							) : (
								t("card.episode")
							)}
						</span>
					) : (
						<span />
					)}
					<div className="card-badges">
						{tvMode ? null : variantsBadge("card-variants")}
						{item.isFavorite ? (
							<span className="card-favorite">
								<Heart size={12} fill="currentColor" /> {t("card.favorite")}
							</span>
						) : null}
						{item.rating != null ? (
							<span className="card-rating">
								<Star size={12} fill="currentColor" /> {item.rating.toFixed(1)}
							</span>
						) : null}
					</div>
				</div>
			) : null}

			{showHoverActions ? (
				<div className="card-hover-actions">
					<button
						type="button"
						className="card-action-button card-action-primary"
						onClick={(event) => {
							event.stopPropagation();
							onPlay?.(item);
						}}
						aria-label={resumable ? t("card.resume") : t("card.play")}
					>
						<Play size={14} fill="currentColor" />
						<span className="card-action-label">
							{resumable ? t("card.resume") : t("card.play")}
						</span>
					</button>
					<button
						type="button"
						className="card-action-button"
						onClick={(event) => {
							event.stopPropagation();
							onClick?.();
						}}
						aria-label={t("card.details")}
					>
						<Info size={14} />
						<span className="card-action-label">{t("card.details")}</span>
					</button>
					<button
						type="button"
						className="card-action-button"
						onClick={(event) => {
							event.stopPropagation();
							onToggleFavorite?.(item);
						}}
						aria-label={item.isFavorite ? t("card.removeFromMyList") : t("card.addToMyList")}
					>
						{item.isFavorite ? (
							<>
								<Check size={14} />
								<span className="card-action-label card-action-label-wide">
									{t("card.inMyList")}
								</span>
							</>
						) : (
							<>
								<Plus size={14} />
								<span className="card-action-label">{t("card.myList")}</span>
							</>
						)}
					</button>
				</div>
			) : null}

			<div className="card-body">
				<div className="card-copy">
					{titleInArtwork ? null : (
						<p className="card-title">{airing ? airing.title : item.title}</p>
					)}
					<p className="card-subtitle">
						{channel
							? airing
								? `${airingLabel(t, airing)} · ${item.title}`
								: onNow
									? t("card.onNow", { title: onNow.title })
									: (item.group ?? t("card.live"))
							: [
									item.type === "episode" && item.seriesTitle ? item.seriesTitle : null,
									item.year,
									item.ageRating,
									item.runtimeMinutes ? `${item.runtimeMinutes}m` : null,
								]
									.filter(Boolean)
									.join(" • ")}
					</p>
				</div>

				{showPlayHint ? (
					<span className="card-action" aria-hidden="true">
						<Play size={14} fill="currentColor" />
					</span>
				) : null}
			</div>
		</div>
	);
}
