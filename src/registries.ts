import type { Ecosystem, RegistryClient } from "./types.js";

async function requestJson(url: string, timeoutMs: number): Promise<unknown> {
	const controller = new AbortController();
	const timer = setTimeout(() => controller.abort(), timeoutMs);
	try {
		const response = await fetch(url, {
			signal: controller.signal,
			headers: { accept: "application/json" },
		});
		if (!response.ok)
			throw new Error(`Registry request failed with HTTP ${response.status}`);
		return await response.json();
	} finally {
		clearTimeout(timer);
	}
}

export class RegistryService {
	private readonly cache = new Map<string, Promise<string>>();
	constructor(private readonly timeoutMs = 10000) {}
	getLatest(ecosystem: Ecosystem, packageName: string): Promise<string> {
		const key = `${ecosystem}:${packageName.toLowerCase()}`;
		const cached = this.cache.get(key);
		if (cached) return cached;
		const request = this.fetchLatest(ecosystem, packageName);
		this.cache.set(key, request);
		return request;
	}
	private async fetchLatest(
		ecosystem: Ecosystem,
		packageName: string,
	): Promise<string> {
		if (ecosystem === "npm") {
			const data = (await requestJson(
				`https://registry.npmjs.org/${encodeURIComponent(packageName)}/latest`,
				this.timeoutMs,
			)) as { version?: string };
			if (!data.version)
				throw new Error(`No npm version found for ${packageName}`);
			return data.version;
		}
		if (ecosystem === "pypi") {
			const data = (await requestJson(
				`https://pypi.org/pypi/${encodeURIComponent(packageName)}/json`,
				this.timeoutMs,
			)) as { info?: { version?: string } };
			if (!data.info?.version)
				throw new Error(`No PyPI version found for ${packageName}`);
			return data.info.version;
		}
		if (ecosystem === "crates") {
			const data = (await requestJson(
				`https://crates.io/api/v1/crates/${encodeURIComponent(packageName)}`,
				this.timeoutMs,
			)) as { crate?: { max_version?: string } };
			if (!data.crate?.max_version)
				throw new Error(`No crates.io version found for ${packageName}`);
			return data.crate.max_version;
		}
		const data = (await requestJson(
			`https://proxy.golang.org/${encodeURIComponent(packageName)}/@latest`,
			this.timeoutMs,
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
