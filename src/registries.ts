import semver from "semver";
import { extractVersion } from "./semver.js";
import type {
	Ecosystem,
	MigrationHints,
	MigrationInfoMode,
	RegistryClient,
} from "./types.js";

export type RegistryFetcher = (
	input: string,
	init?: RequestInit,
) => Promise<Response>;

export interface PackageMetadata {
	peerDependencies: Record<string, string>;
	optionalPeerDependencies?: string[];
}
export type PublicationDates = Record<string, string>;

interface SourceMetadata {
	repositoryUrl?: string;
	homepageUrl?: string;
}

const CHANGELOG_PATHS = [
	"CHANGELOG.md",
	"HISTORY.md",
	"CHANGES.md",
	"docs/changelog.md",
] as const;
const MIGRATION_PATHS = [
	"MIGRATION.md",
	"UPGRADING.md",
	"docs/migration.md",
	"docs/upgrading.md",
] as const;
const MAX_SOURCE_CHARS = 12_000;

export class RegistryRequestError extends Error {
	readonly url: string;
	readonly status?: number;

	constructor(url: string, message: string, status?: number) {
		super(
			`Registry request failed${status ? ` with HTTP ${status}` : ""} at ${url}: ${message}`,
		);
		this.name = "RegistryRequestError";
		this.url = url;
		this.status = status;
	}
}

function normalizePackageName(
	ecosystem: Ecosystem,
	packageName: string,
): string {
	const normalized = packageName.trim().toLowerCase();
	return ecosystem === "pypi"
		? normalized.replace(/[-_.]+/g, "-").replace(/^-+|-+$/g, "")
		: normalized;
}

function encodePackageName(ecosystem: Ecosystem, packageName: string): string {
	if (ecosystem === "docker")
		return packageName.split("/").map(encodeURIComponent).join("/");
	if (ecosystem === "npm") {
		return packageName.split("/").map(encodeURIComponent).join("/");
	}
	if (ecosystem === "go") return escapeGoModulePath(packageName);
	return encodeURIComponent(packageName);
}

function escapeGoModulePath(packageName: string): string {
	return packageName
		.split("/")
		.map((segment) =>
			[...segment]
				.map((character) =>
					character === "!"
						? "!!"
						: /[A-Z]/.test(character)
							? `!${character.toLowerCase()}`
							: character,
				)
				.join(""),
		)
		.join("/");
}

export class RegistryService {
	private readonly cache = new Map<string, Promise<string>>();
	private readonly versionsCache = new Map<string, Promise<string[]>>();
	private readonly publicationCache = new Map<
		string,
		Promise<PublicationDates>
	>();
	private readonly metadataCache = new Map<string, Promise<PackageMetadata>>();
	private readonly migrationCache = new Map<string, Promise<MigrationHints>>();
	private activeRequests = 0;
	private readonly queuedRequests: Array<() => void> = [];

	constructor(
		private readonly timeoutMs = 10000,
		private readonly fetcher: RegistryFetcher = fetch,
		private readonly maxConcurrentRequests = 6,
	) {}

	private schedule<T>(task: () => Promise<T>): Promise<T> {
		return new Promise<T>((resolve, reject) => {
			this.queuedRequests.push(() => {
				this.activeRequests += 1;
				task()
					.then(resolve, reject)
					.finally(() => {
						this.activeRequests -= 1;
						this.startQueuedRequests();
					});
			});
			this.startQueuedRequests();
		});
	}

	private startQueuedRequests(): void {
		while (
			this.activeRequests < this.maxConcurrentRequests &&
			this.queuedRequests.length > 0
		) {
			this.queuedRequests.shift()?.();
		}
	}

	getLatest(ecosystem: Ecosystem, packageName: string): Promise<string> {
		const key = `${ecosystem}:${normalizePackageName(ecosystem, packageName)}`;
		const cached = this.cache.get(key);
		if (cached) return cached;
		const request = this.fetchLatest(ecosystem, packageName);
		this.cache.set(key, request);
		return request;
	}

	getVersions(ecosystem: Ecosystem, packageName: string): Promise<string[]> {
		const key = `${ecosystem}:${normalizePackageName(ecosystem, packageName)}`;
		const cached = this.versionsCache.get(key);
		if (cached) return cached;
		const request = this.fetchVersions(ecosystem, packageName);
		this.versionsCache.set(key, request);
		return request;
	}

	getPublicationDates(
		ecosystem: Ecosystem,
		packageName: string,
	): Promise<PublicationDates> {
		const key = `${ecosystem}:${normalizePackageName(ecosystem, packageName)}`;
		const cached = this.publicationCache.get(key);
		if (cached) return cached;
		const request = this.fetchPublicationDates(ecosystem, packageName);
		this.publicationCache.set(key, request);
		return request;
	}

	private async fetchPublicationDates(
		ecosystem: Ecosystem,
		packageName: string,
	): Promise<PublicationDates> {
		if (ecosystem === "npm") {
			const data = (await this.requestJson(
				`https://registry.npmjs.org/${encodePackageName("npm", packageName)}`,
			)) as { time?: Record<string, unknown> };
			return Object.fromEntries(
				Object.entries(data.time ?? {}).filter(
					(entry): entry is [string, string] => typeof entry[1] === "string",
				),
			);
		}
		if (ecosystem === "pypi") {
			const data = (await this.requestJson(
				`https://pypi.org/pypi/${encodePackageName("pypi", packageName)}/json`,
			)) as {
				releases?: Record<
					string,
					Array<{ upload_time_iso_8601?: unknown; upload_time?: unknown }>
				>;
			};
			return Object.fromEntries(
				Object.entries(data.releases ?? {}).flatMap(([version, files]) => {
					const value =
						files.find((file) => typeof file.upload_time_iso_8601 === "string")
							?.upload_time_iso_8601 ??
						files.find((file) => typeof file.upload_time === "string")
							?.upload_time;
					return typeof value === "string" ? [[version, value]] : [];
				}),
			);
		}
		if (ecosystem === "crates") {
			const data = (await this.requestJson(
				`https://crates.io/api/v1/crates/${encodePackageName("crates", packageName)}`,
			)) as { versions?: Array<{ num?: string; created_at?: string }> };
			return Object.fromEntries(
				(data.versions ?? []).flatMap((version) =>
					version.num && version.created_at
						? [[version.num, version.created_at]]
						: [],
				),
			);
		}
		if (ecosystem === "docker") return {};
		const versions = await this.fetchVersions(ecosystem, packageName);
		const dates = await Promise.all(
			versions.map(async (version) => {
				try {
					const data = (await this.requestJson(
						`https://proxy.golang.org/${encodePackageName("go", packageName)}/@v/${encodeURIComponent(version)}.info`,
					)) as { Time?: unknown };
					return typeof data.Time === "string"
						? ([version, data.Time] as const)
						: null;
				} catch {
					return null;
				}
			}),
		);
		return Object.fromEntries(
			dates.filter((item): item is readonly [string, string] => item !== null),
		);
	}

	getMetadata(
		ecosystem: Ecosystem,
		packageName: string,
		version: string,
	): Promise<PackageMetadata> {
		const key = `${ecosystem}:${normalizePackageName(ecosystem, packageName)}@${version}`;
		const cached = this.metadataCache.get(key);
		if (cached) return cached;
		const request = this.fetchMetadata(ecosystem, packageName, version);
		this.metadataCache.set(key, request);
		return request;
	}

	getMigrationHints(
		ecosystem: Ecosystem,
		packageName: string,
		version: string,
		mode: Exclude<MigrationInfoMode, "none">,
	): Promise<MigrationHints> {
		const key = `${ecosystem}:${normalizePackageName(ecosystem, packageName)}@${version}:${mode}`;
		const cached = this.migrationCache.get(key);
		if (cached) return cached;
		const request = this.fetchMigrationHints(
			ecosystem,
			packageName,
			version,
			mode,
		);
		this.migrationCache.set(key, request);
		return request;
	}

	private async requestJson(url: string): Promise<unknown> {
		return this.schedule(() => this.requestJsonNow(url));
	}

	private async requestJsonNow(url: string): Promise<unknown> {
		const controller = new AbortController();
		const timer = setTimeout(() => controller.abort(), this.timeoutMs);
		try {
			let response: Response;
			try {
				response = await this.fetcher(url, {
					signal: controller.signal,
					headers: {
						accept: "application/json",
						"user-agent": "depagent",
					},
				});
			} catch (error) {
				throw new RegistryRequestError(
					url,
					error instanceof Error ? error.message : String(error),
				);
			}
			if (!response.ok) {
				throw new RegistryRequestError(
					url,
					response.status === 429
						? "rate limit exceeded"
						: response.statusText || "HTTP error",
					response.status,
				);
			}
			try {
				return await response.json();
			} catch (error) {
				throw new RegistryRequestError(
					url,
					`invalid JSON response: ${
						error instanceof Error ? error.message : String(error)
					}`,
				);
			}
		} finally {
			clearTimeout(timer);
		}
	}

	private async requestText(url: string): Promise<string> {
		return this.schedule(() => this.requestTextNow(url));
	}

	private async requestTextNow(url: string): Promise<string> {
		const controller = new AbortController();
		const timer = setTimeout(() => controller.abort(), this.timeoutMs);
		try {
			let response: Response;
			try {
				response = await this.fetcher(url, {
					signal: controller.signal,
					headers: {
						accept: "text/plain, application/json",
						"user-agent": "depagent",
					},
				});
			} catch (error) {
				throw new RegistryRequestError(
					url,
					error instanceof Error ? error.message : String(error),
				);
			}
			if (!response.ok) {
				throw new RegistryRequestError(
					url,
					response.status === 429
						? "rate limit exceeded"
						: response.statusText || "HTTP error",
					response.status,
				);
			}
			try {
				return await response.text();
			} catch (error) {
				throw new RegistryRequestError(
					url,
					`invalid text response: ${
						error instanceof Error ? error.message : String(error)
					}`,
				);
			}
		} finally {
			clearTimeout(timer);
		}
	}

	private async fetchLatest(
		ecosystem: Ecosystem,
		packageName: string,
	): Promise<string> {
		if (ecosystem === "npm") {
			const url = `https://registry.npmjs.org/${encodePackageName("npm", packageName)}/latest`;
			const data = (await this.requestJson(url)) as { version?: string };
			if (!data.version)
				throw new Error(`No npm version found for ${packageName} at ${url}`);
			return data.version;
		}
		if (ecosystem === "pypi") {
			const url = `https://pypi.org/pypi/${encodePackageName("pypi", packageName)}/json`;
			const data = (await this.requestJson(url)) as {
				info?: { version?: string };
			};
			if (!data.info?.version)
				throw new Error(`No PyPI version found for ${packageName} at ${url}`);
			return data.info.version;
		}
		if (ecosystem === "crates") {
			const url = `https://crates.io/api/v1/crates/${encodePackageName("crates", packageName)}`;
			const data = (await this.requestJson(url)) as {
				crate?: { max_version?: string };
			};
			if (!data.crate?.max_version)
				throw new Error(
					`No crates.io version found for ${packageName} at ${url}`,
				);
			return data.crate.max_version;
		}
		if (ecosystem === "docker") {
			const versions = await this.fetchVersions(ecosystem, packageName);
			const selected = versions
				.map((version) => ({
					original: version,
					parsed: extractVersion(version),
				}))
				.filter(
					(item): item is { original: string; parsed: string } =>
						item.parsed !== null && semver.valid(item.parsed) !== null,
				)
				.sort((left, right) => semver.rcompare(left.parsed, right.parsed))[0];
			if (!selected)
				throw new Error(`No versioned Docker tag found for ${packageName}`);
			return selected.original;
		}
		const url = `https://proxy.golang.org/${encodePackageName("go", packageName)}/@latest`;
		try {
			let data: { Version?: string };
			try {
				data = (await this.requestJson(url)) as { Version?: string };
			} catch (error) {
				if (
					!(error instanceof RegistryRequestError) ||
					error.status !== undefined
				)
					throw error;
				data = (await this.requestJson(url)) as { Version?: string };
			}
			if (!data.Version)
				throw new Error(`No Go version found for ${packageName} at ${url}`);
			return data.Version;
		} catch (error) {
			if (!(error instanceof RegistryRequestError) || error.status !== 404)
				throw error;
			try {
				const versions = await this.fetchVersions(ecosystem, packageName);
				const selected = versions
					.map((version) => ({
						original: version,
						parsed: semver.valid(version),
					}))
					.filter(
						(item): item is { original: string; parsed: string } =>
							item.parsed !== null,
					)
					.sort((left, right) => semver.rcompare(left.parsed, right.parsed))[0];
				if (selected) return selected.original;
			} catch {
				// Preserve the original @latest diagnostic when version listing also fails.
			}
			throw error;
		}
	}

	private async fetchVersions(
		ecosystem: Ecosystem,
		packageName: string,
	): Promise<string[]> {
		if (ecosystem === "npm") {
			const data = (await this.requestJson(
				`https://registry.npmjs.org/${encodePackageName("npm", packageName)}`,
			)) as { versions?: Record<string, unknown> };
			return Object.keys(data.versions ?? {});
		}
		if (ecosystem === "pypi") {
			const data = (await this.requestJson(
				`https://pypi.org/pypi/${encodePackageName("pypi", packageName)}/json`,
			)) as { info?: { releases?: Record<string, unknown> } };
			return Object.keys(data.info?.releases ?? {});
		}
		if (ecosystem === "crates") {
			const data = (await this.requestJson(
				`https://crates.io/api/v1/crates/${encodePackageName("crates", packageName)}`,
			)) as {
				versions?: Array<{ num?: string; yanked?: boolean }>;
			};
			return (data.versions ?? [])
				.filter((version) => version.yanked !== true && version.num)
				.map((version) => version.num as string);
		}
		if (ecosystem === "docker") {
			if (packageName.startsWith("ghcr.io/")) {
				const name = packageName.slice("ghcr.io/".length);
				const data = (await this.requestJson(
					`https://ghcr.io/v2/${encodePackageName("docker", name)}/tags/list`,
				)) as { tags?: unknown };
				return Array.isArray(data.tags)
					? data.tags.filter((tag): tag is string => typeof tag === "string")
					: [];
			}
			const repository = packageName.includes("/")
				? packageName
				: `library/${packageName}`;
			const data = (await this.requestJson(
				`https://hub.docker.com/v2/repositories/${encodePackageName("docker", repository)}/tags?page_size=100`,
			)) as { results?: Array<{ name?: unknown }> };
			return (data.results ?? []).flatMap((tag) =>
				typeof tag.name === "string" ? [tag.name] : [],
			);
		}
		const data = await this.requestText(
			`https://proxy.golang.org/${encodePackageName("go", packageName)}/@v/list`,
		);
		return data.split(/\r?\n/).filter(Boolean);
	}

	private async fetchMetadata(
		ecosystem: Ecosystem,
		packageName: string,
		version: string,
	): Promise<PackageMetadata> {
		if (ecosystem !== "npm") return { peerDependencies: {} };
		const data = (await this.requestJson(
			`https://registry.npmjs.org/${encodePackageName("npm", packageName)}/${encodeURIComponent(version)}`,
		)) as { peerDependencies?: unknown; peerDependenciesMeta?: unknown };
		const peers = data.peerDependencies;
		if (!peers || typeof peers !== "object" || Array.isArray(peers))
			return { peerDependencies: {} };
		const optional = new Set(
			data.peerDependenciesMeta &&
				typeof data.peerDependenciesMeta === "object" &&
				!Array.isArray(data.peerDependenciesMeta)
				? Object.entries(data.peerDependenciesMeta)
						.filter(
							(entry) =>
								!!entry[1] &&
								typeof entry[1] === "object" &&
								(entry[1] as { optional?: unknown }).optional === true,
						)
						.map(([name]) => name)
				: [],
		);
		return {
			peerDependencies: Object.fromEntries(
				Object.entries(peers).filter(
					(entry): entry is [string, string] =>
						typeof entry[1] === "string" && !optional.has(entry[0]),
				),
			),
			...(optional.size ? { optionalPeerDependencies: [...optional] } : {}),
		};
	}

	private async fetchMigrationHints(
		ecosystem: Ecosystem,
		packageName: string,
		version: string,
		mode: Exclude<MigrationInfoMode, "none">,
	): Promise<MigrationHints> {
		const source = await this.fetchSourceMetadata(
			ecosystem,
			packageName,
			version,
		);
		const hints: MigrationHints = {
			repositoryUrl: source.repositoryUrl,
			homepageUrl: source.homepageUrl,
		};
		const warnings: string[] = [];
		const github = source.repositoryUrl
			? githubRepository(source.repositoryUrl)
			: null;
		if (!github) {
			warnings.push("no GitHub repository was found in registry metadata");
			return { ...hints, warnings };
		}

		hints.releaseUrl = `https://github.com/${github.owner}/${github.repo}/releases/tag/v${version}`;
		hints.changelogUrl = `https://github.com/${github.owner}/${github.repo}/blob/HEAD/CHANGELOG.md`;
		hints.migrationGuideUrl = `https://github.com/${github.owner}/${github.repo}/blob/HEAD/MIGRATION.md`;
		if (mode === "links") return hints;

		const releaseNotes = await this.fetchReleaseNotes(github, version);
		if (releaseNotes) {
			hints.releaseNotes = truncateSource(releaseNotes);
			const links = extractLinks(releaseNotes);
			hints.migrationGuideUrl =
				links.find((url) => /migrat|upgrad|breaking/i.test(url)) ??
				hints.migrationGuideUrl;
		} else warnings.push(`GitHub release notes for ${version} were not found`);
		hints.changelogExcerpt = await this.fetchFirstSource(
			github,
			CHANGELOG_PATHS,
		);
		hints.migrationGuideExcerpt = await this.fetchFirstSource(
			github,
			MIGRATION_PATHS,
		);
		if (!hints.changelogExcerpt)
			warnings.push("a changelog file was not found");
		if (!hints.migrationGuideExcerpt)
			warnings.push("a migration guide file was not found");
		if (warnings.length) hints.warnings = warnings;
		return hints;
	}

	private async fetchSourceMetadata(
		ecosystem: Ecosystem,
		packageName: string,
		version: string,
	): Promise<SourceMetadata> {
		if (ecosystem === "npm") {
			const data = (await this.requestJson(
				`https://registry.npmjs.org/${encodePackageName("npm", packageName)}/${encodeURIComponent(version)}`,
			)) as {
				repository?: unknown;
				homepage?: unknown;
			};
			return {
				repositoryUrl: repositoryUrl(data.repository),
				homepageUrl:
					typeof data.homepage === "string" ? data.homepage : undefined,
			};
		}
		if (ecosystem === "pypi") {
			const data = (await this.requestJson(
				`https://pypi.org/pypi/${encodePackageName("pypi", packageName)}/${encodeURIComponent(version)}/json`,
			)) as {
				info?: {
					home_page?: unknown;
					project_urls?: unknown;
				};
			};
			const urls =
				data.info?.project_urls &&
				typeof data.info.project_urls === "object" &&
				!Array.isArray(data.info.project_urls)
					? Object.entries(data.info.project_urls).filter(
							(entry): entry is [string, string] =>
								typeof entry[1] === "string",
						)
					: [];
			const repository = urls.find(([name]) =>
				/source|repository|github/i.test(name),
			)?.[1];
			return {
				repositoryUrl: repository ?? undefined,
				homepageUrl:
					typeof data.info?.home_page === "string"
						? data.info.home_page
						: undefined,
			};
		}
		if (ecosystem === "crates") {
			const data = (await this.requestJson(
				`https://crates.io/api/v1/crates/${encodePackageName("crates", packageName)}/${encodeURIComponent(version)}`,
			)) as {
				version?: {
					repository?: unknown;
					homepage?: unknown;
					documentation?: unknown;
				};
			};
			return {
				repositoryUrl:
					typeof data.version?.repository === "string"
						? data.version.repository
						: undefined,
				homepageUrl:
					typeof data.version?.homepage === "string"
						? data.version.homepage
						: typeof data.version?.documentation === "string"
							? data.version.documentation
							: undefined,
			};
		}
		return {};
	}

	private async fetchReleaseNotes(
		github: { owner: string; repo: string },
		version: string,
	): Promise<string | null> {
		for (const tag of [`v${version}`, version]) {
			try {
				const data = (await this.requestJson(
					`https://api.github.com/repos/${github.owner}/${github.repo}/releases/tags/${encodeURIComponent(tag)}`,
				)) as { body?: unknown };
				if (typeof data.body === "string") return data.body;
			} catch {
				// Try the next conventional tag without turning best-effort lookup into a failure.
			}
		}
		return null;
	}

	private async fetchFirstSource(
		github: { owner: string; repo: string },
		paths: readonly string[],
	): Promise<string | undefined> {
		for (const branch of ["main", "master"]) {
			for (const filePath of paths) {
				try {
					const source = await this.requestText(
						`https://raw.githubusercontent.com/${github.owner}/${github.repo}/${branch}/${filePath}`,
					);
					return truncateSource(source);
				} catch {
					// Continue through conventional branches and filenames.
				}
			}
		}
		return undefined;
	}
}

function repositoryUrl(value: unknown): string | undefined {
	if (typeof value === "string") return normalizeRepositoryUrl(value);
	if (value && typeof value === "object" && "url" in value) {
		const url = value.url;
		return typeof url === "string" ? normalizeRepositoryUrl(url) : undefined;
	}
	return undefined;
}

function normalizeRepositoryUrl(value: string): string {
	return value
		.replace(/^git\+/, "")
		.replace(/^git@github\.com:/, "https://github.com/")
		.replace(/\.git$/, "")
		.replace(/\/$/, "");
}

function githubRepository(
	value: string,
): { owner: string; repo: string } | null {
	try {
		const url = new URL(value);
		if (url.hostname.toLowerCase() !== "github.com") return null;
		const parts = url.pathname.split("/").filter(Boolean);
		if (parts.length < 2) return null;
		return { owner: parts[0] ?? "", repo: parts[1] ?? "" };
	} catch {
		return null;
	}
}

function truncateSource(value: string): string {
	return value.length > MAX_SOURCE_CHARS
		? `${value.slice(0, MAX_SOURCE_CHARS)}\n[truncated by depagent]`
		: value;
}

function extractLinks(value: string): string[] {
	return [...value.matchAll(/https?:\/\/[^\s)>\]]+/g)].map((match) =>
		(match[0] ?? "").replace(/[.,;:]+$/, ""),
	);
}

export const registryClients: Record<
	Ecosystem,
	(service: RegistryService) => RegistryClient
> = {
	npm: (service) => ({ getLatest: (name) => service.getLatest("npm", name) }),
	pypi: (service) => ({ getLatest: (name) => service.getLatest("pypi", name) }),
	go: (service) => ({ getLatest: (name) => service.getLatest("go", name) }),
	crates: (service) => ({
		getLatest: (name) => service.getLatest("crates", name),
	}),
	docker: (service) => ({
		getLatest: (name) => service.getLatest("docker", name),
	}),
};
