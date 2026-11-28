import type { Ecosystem, RegistryClient } from "./types.js";

export type RegistryFetcher = (
	input: string,
	init?: RequestInit,
) => Promise<Response>;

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

	constructor(
		private readonly timeoutMs = 10000,
		private readonly fetcher: RegistryFetcher = fetch,
	) {}

	getLatest(ecosystem: Ecosystem, packageName: string): Promise<string> {
		const key = `${ecosystem}:${normalizePackageName(ecosystem, packageName)}`;
		const cached = this.cache.get(key);
		if (cached) return cached;
		const request = this.fetchLatest(ecosystem, packageName);
		this.cache.set(key, request);
		return request;
	}

	private async requestJson(url: string): Promise<unknown> {
		const controller = new AbortController();
		const timer = setTimeout(() => controller.abort(), this.timeoutMs);
		try {
			const response = await this.fetcher(url, {
				signal: controller.signal,
				headers: { accept: "application/json" },
			});
			if (!response.ok) {
				const suffix = response.status === 429 ? " rate limit exceeded" : "";
				throw new Error(
					`Registry request failed with HTTP ${response.status}${suffix}`,
				);
			}
			return await response.json();
		} finally {
			clearTimeout(timer);
		}
	}

	private async fetchLatest(
		ecosystem: Ecosystem,
		packageName: string,
	): Promise<string> {
		if (ecosystem === "npm") {
			const data = (await this.requestJson(
				`https://registry.npmjs.org/${encodePackageName("npm", packageName)}/latest`,
			)) as { version?: string };
			if (!data.version)
				throw new Error(`No npm version found for ${packageName}`);
			return data.version;
		}
		if (ecosystem === "pypi") {
			const data = (await this.requestJson(
				`https://pypi.org/pypi/${encodePackageName("pypi", packageName)}/json`,
			)) as { info?: { version?: string } };
			if (!data.info?.version)
				throw new Error(`No PyPI version found for ${packageName}`);
			return data.info.version;
		}
		if (ecosystem === "crates") {
			const data = (await this.requestJson(
				`https://crates.io/api/v1/crates/${encodePackageName("crates", packageName)}`,
			)) as { crate?: { max_version?: string } };
			if (!data.crate?.max_version)
				throw new Error(`No crates.io version found for ${packageName}`);
			return data.crate.max_version;
		}
		const data = (await this.requestJson(
			`https://proxy.golang.org/${encodePackageName("go", packageName)}/@latest`,
		)) as { Version?: string };
		if (!data.Version)
			throw new Error(`No Go version found for ${packageName}`);
		return data.Version;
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
