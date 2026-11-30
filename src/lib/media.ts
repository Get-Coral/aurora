import { iptvSeriesIdOf } from "./iptv/ids";

export type MediaSource = "jellyfin" | "plex" | "iptv";
export type MediaType = "movie" | "series" | "episode" | "collection" | "channel";

/** A programme in a live channel's guide. Times are epoch milliseconds. */
export interface MediaProgramme {
	title: string;
	start: number;
	end: number;
	description?: string;
	/** Item id that plays this programme from the provider's archive. */
	replayId?: string;
}

export interface MediaItem {
	id: string;
	source: MediaSource;
	type: MediaType;
	title: string;
	year?: number;
	runtimeMinutes?: number;
	/** Exact runtime from RunTimeTicks; runtimeMinutes is rounded for display. */
	runtimeSeconds?: number;
	overview?: string;
	rating?: number;
	ageRating?: string;
	genres: string[];
	posterUrl?: string;
	backdropUrl?: string;
	thumbUrl?: string;
	logoUrl?: string;
	progress?: number;
	playbackPositionTicks?: number;
	played?: boolean;
	isFavorite?: boolean;
	seriesTitle?: string;
	/** The series an episode belongs to. */
	seriesId?: string;
	/** That series' TMDB id (IPTV), for intro timestamps. */
	seriesTmdbId?: number;
	seasonNumber?: number;
	episodeNumber?: number;
	streamUrl?: string;
	childCount?: number;
	watchedAt?: string;
	/** A live channel: no seeking, no progress. */
	live?: boolean;
	/** The provider category an IPTV item belongs to. */
	group?: string;
	channelNumber?: number;
	/** A channel card standing for several versions of the channel (HD, HEVC, 4K…): how many. */
	variants?: number;
	epg?: { now?: MediaProgramme; next?: MediaProgramme };
	/** The day's guide for a live channel, earlier programmes included. */
	schedule?: MediaProgramme[];
	/** A guide programme this item stands for (search, catch-up). */
	airing?: MediaProgramme;
}

export interface MediaPerson {
	id: string;
	name: string;
	role?: string;
	type?: string;
	imageUrl?: string;
}

export interface DetailedMediaItem extends MediaItem {
	cast: MediaPerson[];
	studios: string[];
	tags: string[];
}

export interface SeriesDetailPayload {
	item: DetailedMediaItem;
	episodes: MediaItem[];
	nextUp: MediaItem[];
	similar: MediaItem[];
}

export interface UserProfileSummary {
	id: string;
	name: string;
	imageUrl?: string;
	hasPassword: boolean;
}

export interface AvatarPosterCandidate {
	itemId: string;
	name: string;
	imageUrl: string;
}

export interface AvatarPersonCandidate {
	personId: string;
	name: string;
	role?: string;
	imageUrl: string;
}

export interface AvatarCandidates {
	posters: AvatarPosterCandidate[];
	people: AvatarPersonCandidate[];
}

export function isResumable(
	item: Pick<MediaItem, "progress" | "playbackPositionTicks" | "played">,
) {
	return Boolean(
		!item.played &&
			((item.progress != null && item.progress > 0) ||
				(item.playbackPositionTicks != null && item.playbackPositionTicks > 0)),
	);
}

/**
 * The series an episode belongs to, enough to open its details (they load
 * the rest), or null when it isn't known. A catch-up recording is an
 * "episode" of a channel, so it has none.
 */
export function parentSeriesOf(item: MediaItem): MediaItem | null {
	if (item.type !== "episode") return null;
	const id = item.seriesId ?? iptvSeriesIdOf(item.id);
	if (!id) return null;
	return {
		id,
		source: item.source,
		type: "series",
		title: item.seriesTitle ?? "",
		genres: item.genres,
	};
}

/** "S1 · E3", or what's known of it; null for anything but an episode. */
export function episodeNumbering(item: Pick<MediaItem, "type" | "seasonNumber" | "episodeNumber">) {
	if (item.type !== "episode") return null;
	const parts = [
		item.seasonNumber != null ? `S${item.seasonNumber}` : null,
		item.episodeNumber != null ? `E${item.episodeNumber}` : null,
	].filter(Boolean);
	return parts.length ? parts.join(" · ") : null;
}

/**
 * The episode after `episode` in a series' episode list, if it's in there.
 * Matched by id, else by season and number (an item from another list).
 */
export function episodeAfter(episode: MediaItem, episodes: MediaItem[]) {
	let index = episodes.findIndex((candidate) => candidate.id === episode.id);
	if (index < 0 && episode.episodeNumber != null) {
		index = episodes.findIndex(
			(candidate) =>
				candidate.episodeNumber === episode.episodeNumber &&
				(candidate.seasonNumber ?? 1) === (episode.seasonNumber ?? 1),
		);
	}
	if (index < 0) return null;
	const next = episodes[index + 1];
	return next ? { next, index } : null;
}
