import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, Link, redirect, useNavigate, useRouter } from "@tanstack/react-router";
import { Bug, ExternalLink, Github, Heart, Lock, Tv, Users } from "lucide-react";
import { useEffect, useState } from "react";
import { IptvSourcesSection } from "../components/IptvSourcesSection";
import { SetupDisclosure } from "../components/SetupDisclosure";
import type { Locale } from "../lib/i18n";
import { supportedLocales, useI18n } from "../lib/i18n";
import { getClientPlaybackContext } from "../lib/platform";
import {
	clearActiveUserRuntime,
	fetchAuthStatusRuntime,
	fetchMultiUserSettingsRuntime,
	fetchOpenSubtitlesKeyRuntime,
	fetchSetupStatusRuntime,
	fetchSourcesRuntime,
	saveOpenSubtitlesKeyRuntime,
	saveSettingsRuntime,
	setMultiUserModeRuntime,
	setRequireLoginRuntime,
} from "../lib/runtime-functions";
import { isNativeShell } from "../lib/runtime-mode";
import { useTvMode } from "../lib/tv-mode";

export const Route = createFileRoute("/settings")({
	loader: async () => {
		const [setupStatus, sources] = await Promise.all([
			fetchSetupStatusRuntime(),
			fetchSourcesRuntime(),
		]);
		if (!setupStatus?.configured && !sources.iptvEnabled) {
			throw redirect({ to: "/setup" });
		}
		const multiUser = await fetchMultiUserSettingsRuntime();
		const auth = await fetchAuthStatusRuntime();
		return { ...setupStatus, multiUser, auth };
	},
	component: SettingsPage,
});

const LOCALE_LABELS: Record<Locale, string> = {
	en: "English",
	nl: "Nederlands",
};

const REPOSITORY_URL = "https://github.com/Get-Coral/aurora";

const cardStyle = { padding: "2rem", gap: "1.25rem" } as const;
const fieldStyle = { width: "100%" } as const;
const formStyle = { display: "flex", flexDirection: "column", gap: "1rem" } as const;
const actionsStyle = { display: "flex", gap: "0.75rem", flexWrap: "wrap" } as const;

/** A section's title (styled as an eyebrow, but a real heading) and its intro. */
function SectionHead({ title, copy }: { title: string; copy?: string }) {
	return (
		<div style={{ display: "flex", flexDirection: "column", gap: "0.35rem" }}>
			<h2 className="eyebrow">{title}</h2>
			{copy ? (
				<p style={{ margin: 0, color: "var(--ink-muted)", fontSize: "0.9rem", lineHeight: 1.6 }}>
					{copy}
				</p>
			) : null}
		</div>
	);
}

/**
 * The Android TV app runs where there is no web browser (a Chromecast has
 * none), so links out of the app lead nowhere. Read after hydration, like the
 * TV mode itself, so the server's HTML and the first render agree.
 */
function useIsTvDevice() {
	const [isTvDevice, setIsTvDevice] = useState(false);
	useEffect(() => {
		setIsTvDevice(isNativeShell() && getClientPlaybackContext().platform === "android-tv");
	}, []);
	return isTvDevice;
}

function SettingsPage() {
	const { t, locale, setLocale } = useI18n();
	const { tvMode, setTvMode } = useTvMode();
	const isTvDevice = useIsTvDevice();
	const navigate = useNavigate();
	const router = useRouter();
	const loaderData = Route.useLoaderData();
	const setupStatus = loaderData;
	const { multiUser, auth } = loaderData;
	const [requireLogin, setRequireLoginState] = useState(auth.requireLogin);

	const [url, setUrl] = useState(setupStatus.current.url);
	const [apiKey, setApiKey] = useState("");
	const [userId, setUserId] = useState(setupStatus.current.userId);
	const [username, setUsername] = useState(setupStatus.current.username);
	const [password, setPassword] = useState("");

	const multiUserMutation = useMutation({
		mutationFn: async (enabled: boolean) => {
			await setMultiUserModeRuntime(enabled);
			if (!enabled) await clearActiveUserRuntime();
		},
		onSuccess: async (_, enabled) => {
			if (enabled) await navigate({ to: "/profiles" });
			else await navigate({ to: "/" });
		},
	});

	const requireLoginMutation = useMutation({
		mutationFn: async (enabled: boolean) => {
			await setRequireLoginRuntime(enabled);
			return enabled;
		},
		onSuccess: (enabled) => {
			setRequireLoginState(enabled);
		},
	});

	const queryClient = useQueryClient();

	const { data: existingOsKey } = useQuery({
		queryKey: ["opensubtitles-key"],
		queryFn: () => fetchOpenSubtitlesKeyRuntime(),
		enabled: auth.isAdmin,
	});
	const [osApiKey, setOsApiKey] = useState("");

	const saveOsMutation = useMutation({
		mutationFn: () => saveOpenSubtitlesKeyRuntime(osApiKey),
		onSuccess: () => {
			void queryClient.invalidateQueries({ queryKey: ["opensubtitles-key"] });
			void queryClient.invalidateQueries({ queryKey: ["opensubtitles-available"] });
		},
	});

	const saveMutation = useMutation({
		mutationFn: () => saveSettingsRuntime({ url, apiKey, userId, username, password }),
		onSuccess: () => {
			void queryClient.invalidateQueries({ queryKey: ["current-user"] });
			// A first connection brings the sections that need Jellyfin.
			if (!setupStatus.configured) void router.invalidate();
		},
	});

	const jellyfinSection = auth.isAdmin ? (
		<section key="jellyfin" className="overview-card" style={cardStyle}>
			<SectionHead
				title={t("settings.jellyfinSection")}
				copy={
					setupStatus.configured ? t("settings.jellyfinCopy") : t("settings.jellyfinConnectCopy")
				}
			/>

			<SetupDisclosure configured={setupStatus.configured} label={t("settings.connectJellyfin")}>
				{(cancel) => (
					<form
						style={formStyle}
						onSubmit={(e) => {
							e.preventDefault();
							saveMutation.mutate();
						}}
					>
						<label className="library-select-shell">
							<span>{t("setup.serverUrl")}</span>
							<input
								className="library-select"
								style={fieldStyle}
								value={url}
								onChange={(e) => setUrl(e.target.value)}
								placeholder="http://localhost:8096"
							/>
						</label>

						<label className="library-select-shell">
							<span>{t("setup.apiKey")}</span>
							<input
								className="library-select"
								style={fieldStyle}
								value={apiKey}
								onChange={(e) => setApiKey(e.target.value)}
								placeholder={setupStatus.configured ? t("settings.apiKeyPlaceholder") : undefined}
							/>
						</label>

						<label className="library-select-shell">
							<span>{t("setup.userId")}</span>
							<input
								className="library-select"
								style={fieldStyle}
								value={userId}
								onChange={(e) => setUserId(e.target.value)}
							/>
						</label>

						<label className="library-select-shell">
							<span>{t("setup.username")}</span>
							<input
								className="library-select"
								style={fieldStyle}
								value={username}
								onChange={(e) => setUsername(e.target.value)}
							/>
						</label>

						<label className="library-select-shell">
							<span>{t("setup.password")}</span>
							<input
								type="password"
								className="library-select"
								style={fieldStyle}
								value={password}
								onChange={(e) => setPassword(e.target.value)}
								placeholder={setupStatus.configured ? t("settings.passwordPlaceholder") : undefined}
							/>
						</label>

						{saveMutation.error ? (
							<p className="detail-empty">
								{saveMutation.error instanceof Error
									? saveMutation.error.message
									: t("settings.errorFallback")}
							</p>
						) : null}

						{saveMutation.isSuccess ? (
							<p className="eyebrow" style={{ opacity: 0.7 }}>
								{t("settings.saved")}
							</p>
						) : null}

						<div style={actionsStyle}>
							<button
								type="submit"
								className="primary-action"
								style={{ flex: 1 }}
								disabled={saveMutation.isPending}
							>
								{saveMutation.isPending ? t("settings.saving") : t("settings.save")}
							</button>
							{cancel ? (
								<button
									type="button"
									className="secondary-action"
									onClick={cancel}
									disabled={saveMutation.isPending}
								>
									{t("settings.cancel")}
								</button>
							) : null}
						</div>
					</form>
				)}
			</SetupDisclosure>
		</section>
	) : null;

	const iptvSection = auth.isAdmin ? <IptvSourcesSection key="iptv" /> : null;

	const profilesSection =
		setupStatus.configured && (auth.isAdmin || multiUser.multiUserMode) ? (
			<section key="profiles" className="overview-card" style={cardStyle}>
				<SectionHead title={t("settings.userProfilesSection")} />

				{auth.isAdmin ? (
					<div className="settings-toggle-row">
						<div className="settings-toggle-copy">
							<div className="settings-toggle-label">
								<Users size={16} />
								{t("settings.userProfiles.toggle")}
							</div>
						</div>
						<button
							type="button"
							role="switch"
							aria-checked={multiUser.multiUserMode}
							className={`toggle-switch${multiUser.multiUserMode ? " toggle-switch-on" : ""}`}
							disabled={multiUser.locked || multiUserMutation.isPending}
							onClick={() => multiUserMutation.mutate(!multiUser.multiUserMode)}
							aria-label={t("settings.userProfiles.toggle")}
						>
							<span className="toggle-switch-thumb" />
						</button>
					</div>
				) : null}

				{auth.isAdmin && multiUser.locked ? (
					<p className="settings-locked-note">{t("settings.userProfiles.lockedNote")}</p>
				) : null}

				{multiUser.multiUserMode ? (
					<div className="settings-multi-user-links">
						<Link to="/profiles" className="settings-multi-user-link">
							{t("settings.userProfiles.switchProfile")} →
						</Link>
						{auth.isAdmin ? (
							<Link to="/admin" className="settings-multi-user-link">
								{t("settings.userProfiles.manageUsers")} →
							</Link>
						) : null}
					</div>
				) : null}
			</section>
		) : null;

	const securitySection =
		setupStatus.configured && auth.isAdmin ? (
			<section key="security" className="overview-card" style={cardStyle}>
				<SectionHead title={t("settings.securitySection")} />

				<div className="settings-toggle-row">
					<div className="settings-toggle-copy">
						<div className="settings-toggle-label">
							<Lock size={16} />
							{t("settings.security.requireLogin")}
						</div>
						<p className="settings-toggle-description">{t("settings.security.requireLoginCopy")}</p>
					</div>
					<button
						type="button"
						role="switch"
						aria-checked={requireLogin}
						className={`toggle-switch${requireLogin ? " toggle-switch-on" : ""}`}
						disabled={auth.locked || requireLoginMutation.isPending}
						onClick={() => requireLoginMutation.mutate(!requireLogin)}
						aria-label={t("settings.security.requireLogin")}
					>
						<span className="toggle-switch-thumb" />
					</button>
				</div>

				{auth.locked ? (
					<p className="settings-locked-note">{t("settings.security.lockedNote")}</p>
				) : null}

				{requireLoginMutation.error ? (
					<p className="detail-empty">
						{requireLoginMutation.error instanceof Error
							? requireLoginMutation.error.message
							: t("settings.errorFallback")}
					</p>
				) : null}
			</section>
		) : null;

	const openSubtitlesSection = auth.isAdmin ? (
		<section key="opensubtitles" className="overview-card" style={cardStyle}>
			<SectionHead
				title={t("settings.openSubtitlesSection")}
				copy={t("settings.openSubtitlesCopy")}
			/>

			<SetupDisclosure configured={Boolean(existingOsKey)} label={t("settings.setupOpenSubtitles")}>
				{(cancel) => (
					<form
						style={formStyle}
						onSubmit={(e) => {
							e.preventDefault();
							saveOsMutation.mutate();
						}}
					>
						<label className="library-select-shell">
							<span>{t("settings.openSubtitlesApiKey")}</span>
							<input
								className="library-select"
								style={fieldStyle}
								value={osApiKey}
								onChange={(e) => setOsApiKey(e.target.value)}
								placeholder={existingOsKey ? t("settings.apiKeyPlaceholder") : undefined}
							/>
						</label>

						{saveOsMutation.isSuccess ? (
							<p className="eyebrow" style={{ opacity: 0.7 }}>
								{t("settings.saved")}
							</p>
						) : null}

						<div style={actionsStyle}>
							<button
								type="submit"
								className="primary-action"
								style={{ flex: 1 }}
								disabled={saveOsMutation.isPending || !osApiKey}
							>
								{saveOsMutation.isPending ? t("settings.saving") : t("settings.save")}
							</button>
							{cancel ? (
								<button
									type="button"
									className="secondary-action"
									onClick={cancel}
									disabled={saveOsMutation.isPending}
								>
									{t("settings.cancel")}
								</button>
							) : null}
						</div>
					</form>
				)}
			</SetupDisclosure>
		</section>
	) : null;

	// Links out of the app need a browser; a TV has none to offer.
	const showWebLinks = !tvMode && !isTvDevice;
	const aboutSection = (
		<section key="about" className="settings-about-card">
			<div className="settings-about-head">
				<Heart size={15} className="settings-about-heart" />
				<h2>Aurora Cinema</h2>
			</div>
			<p className="settings-about-copy">{t("settings.aboutCopy")}</p>
			{showWebLinks ? (
				<div className="settings-about-links">
					<a
						href={`${REPOSITORY_URL}/issues/new?template=bug_report.md`}
						target="_blank"
						rel="noreferrer"
						className="settings-about-link settings-about-link-bug"
					>
						<Bug size={15} />
						{t("footer.reportBug")}
						<ExternalLink size={12} className="settings-about-link-ext" />
					</a>
					<a href={REPOSITORY_URL} target="_blank" rel="noreferrer" className="settings-about-link">
						<Github size={15} />
						{t("footer.contribute")}
						<ExternalLink size={12} className="settings-about-link-ext" />
					</a>
				</div>
			) : (
				// The address to visit on a phone or computer instead.
				<p className="settings-about-copy">{REPOSITORY_URL.replace("https://", "")}</p>
			)}
		</section>
	);

	const appearanceSection = (
		<section key="appearance" className="overview-card" style={cardStyle}>
			<h2 className="eyebrow">{t("settings.appearanceSection")}</h2>

			<label className="library-select-shell">
				<span>{t("settings.language")}</span>
				<select
					value={locale}
					className="library-select"
					onChange={(e) => setLocale(e.target.value as Locale)}
					aria-label={t("locale.label")}
				>
					{supportedLocales.map((l) => (
						<option key={l} value={l}>
							{LOCALE_LABELS[l]}
						</option>
					))}
				</select>
			</label>

			<div className="settings-toggle-row settings-toggle-row-tv">
				<div className="settings-toggle-copy">
					<div className="settings-toggle-label">
						<Tv size={16} />
						{t("settings.tvMode")}
					</div>
					<p className="settings-toggle-description">{t("settings.tvModeCopy")}</p>
				</div>
				<button
					type="button"
					role="switch"
					aria-checked={tvMode}
					className={`toggle-switch${tvMode ? " toggle-switch-on" : ""}`}
					onClick={() => setTvMode(!tvMode)}
					aria-label={t("settings.tvMode")}
				>
					<span className="toggle-switch-thumb" />
				</button>
			</div>
		</section>
	);

	// Without Jellyfin, the IPTV sources are what this page is for: first. On a
	// TV, language and TV mode come before everything else, so the remote
	// doesn't have to step through every form to reach them.
	const sections = [
		tvMode ? appearanceSection : null,
		...(setupStatus.configured ? [jellyfinSection, iptvSection] : [iptvSection, jellyfinSection]),
		profilesSection,
		securitySection,
		openSubtitlesSection,
		aboutSection,
		tvMode ? null : appearanceSection,
	];

	return (
		<main className="library-shell">
			<div className="page-wrap library-head">
				<div className="library-copy">
					<p className="eyebrow">{t("settings.subtitle")}</p>
					<h1 className="library-title">{t("settings.title")}</h1>
				</div>
			</div>

			<div
				className="page-wrap"
				style={{
					display: "grid",
					gap: "1.5rem",
					paddingTop: "2rem",
					paddingBottom: "4rem",
					maxWidth: "48rem",
					marginInline: "auto",
				}}
			>
				{sections}
			</div>
		</main>
	);
}
