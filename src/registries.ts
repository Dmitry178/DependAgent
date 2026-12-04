import type { Ecosystem, RegistryClient } from "./types.js";

export type RegistryFetcher = (
	input: string,
	init?: RequestInit,
) => Promise<Response>;

export interface PackageMetadata {
	peerDependencies: Record<string, string>;
	optionalPeerDependencies?: string[];
}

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
	if (ecosystem === "npm" || ecosystem === "go") {
		return packageName.split("/").map(encodeURIComponent).join("/");
	}
	return encodeURIComponent(packageName);
}

export class RegistryService {
	private readonly cache = new Map<string, Promise<string>>();
	private readonly versionsCache = new Map<string, Promise<string[]>>();
	private readonly metadataCache = new Map<string, Promise<PackageMetadata>>();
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
		const url = `https://proxy.golang.org/${encodePackageName("go", packageName)}/@latest`;
		const data = (await this.requestJson(url)) as { Version?: string };
		if (!data.Version)
			throw new Error(`No Go version found for ${packageName} at ${url}`);
		return data.Version;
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
};
