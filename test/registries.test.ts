import { describe, expect, it } from "vitest";
import { RegistryService } from "../src/registries.js";
import type { Ecosystem } from "../src/types.js";

describe("registry service", () => {
	it.each([
		[
			"npm",
			"alpha",
			"https://registry.npmjs.org/alpha/latest",
			{ version: "1.2.3" },
		],
		[
			"pypi",
			"alpha",
			"https://pypi.org/pypi/alpha/json",
			{ info: { version: "2.3.4" } },
		],
		[
			"crates",
			"alpha",
			"https://crates.io/api/v1/crates/alpha",
			{ crate: { max_version: "3.4.5" } },
		],
		[
			"go",
			"example.com/alpha",
			"https://proxy.golang.org/example.com/alpha/@latest",
			{ Version: "v4.5.6" },
		],
	] as const)(
		"reads the latest version from the %s registry",
		async (ecosystem, packageName, url, body) => {
			const calls: string[] = [];
			const service = new RegistryService(1000, async (input) => {
				calls.push(input);
				return new Response(JSON.stringify(body), { status: 200 });
			});

			const version = await service.getLatest(
				ecosystem as Ecosystem,
				packageName,
			);

			expect(version).toMatch(/^\d+\.\d+\.\d+|^v\d+\.\d+\.\d+$/);
			expect(calls).toEqual([url]);
		},
	);

	it("escapes uppercase Go module path segments for the proxy", async () => {
		const service = new RegistryService(1000, async (input) => {
			expect(input).toBe(
				"https://proxy.golang.org/github.com/!click!house/!azure/@latest",
			);
			return new Response(JSON.stringify({ Version: "v1.2.3" }), {
				status: 200,
			});
		});
		await expect(
			service.getLatest("go", "github.com/ClickHouse/Azure"),
		).resolves.toBe("v1.2.3");
	});

	it("falls back to the Go version list when @latest is unavailable", async () => {
		const calls: string[] = [];
		const service = new RegistryService(1000, async (input) => {
			calls.push(input);
			if (input.endsWith("/@latest"))
				return new Response("not found", { status: 404 });
			return new Response("v1.0.0\nv1.4.0\n", { status: 200 });
		});
		await expect(service.getLatest("go", "example.com/module")).resolves.toBe(
			"v1.4.0",
		);
		expect(calls).toHaveLength(2);
	});

	it("retries transient Go @latest request failures", async () => {
		let calls = 0;
		const service = new RegistryService(1000, async () => {
			calls += 1;
			if (calls === 1) throw new Error("This operation was aborted");
			return new Response(JSON.stringify({ Version: "v1.2.3" }), {
				status: 200,
			});
		});
		await expect(service.getLatest("go", "example.com/module")).resolves.toBe(
			"v1.2.3",
		);
		expect(calls).toBe(2);
	});

	it("deduplicates concurrent lookups using normalized cache keys", async () => {
		let calls = 0;
		const service = new RegistryService(1000, async () => {
			calls += 1;
			return new Response(JSON.stringify({ info: { version: "2.0.0" } }), {
				status: 200,
			});
		});

		const versions = await Promise.all([
			service.getLatest("pypi", "Requests"),
			service.getLatest("pypi", "requests"),
			service.getLatest("pypi", "requests_"),
		]);

		expect(versions).toEqual(["2.0.0", "2.0.0", "2.0.0"]);
		expect(calls).toBe(1);
	});

	it("limits concurrent registry requests", async () => {
		let active = 0;
		let maximum = 0;
		const service = new RegistryService(
			1000,
			async () => {
				active += 1;
				maximum = Math.max(maximum, active);
				await new Promise((resolve) => setTimeout(resolve, 1));
				active -= 1;
				return new Response(JSON.stringify({ info: { version: "2.0.0" } }), {
					status: 200,
				});
			},
			2,
		);

		await Promise.all(
			["alpha", "bravo", "charlie", "delta"].map((name) =>
				service.getLatest("pypi", name),
			),
		);

		expect(maximum).toBe(2);
	});

	it("reports HTTP rate limit failures", async () => {
		const service = new RegistryService(
			1000,
			async () => new Response("rate limited", { status: 429 }),
		);

		await expect(service.getLatest("npm", "alpha")).rejects.toThrow(
			"rate limit exceeded",
		);
	});

	it("includes the registry URL for network failures", async () => {
		const service = new RegistryService(1000, async () => {
			throw new TypeError("fetch failed");
		});

		await expect(service.getLatest("pypi", "alpha")).rejects.toThrow(
			"https://pypi.org/pypi/alpha/json",
		);
	});

	it("reads Docker Hub tags and selects the highest semantic version", async () => {
		const service = new RegistryService(1000, async (input) => {
			expect(input).toContain(
				"hub.docker.com/v2/repositories/library/node/tags",
			);
			return new Response(
				JSON.stringify({ results: [{ name: "20.10.0" }, { name: "20.11.1" }] }),
				{ status: 200 },
			);
		});
		await expect(service.getLatest("docker", "node")).resolves.toBe("20.11.1");
	});

	it("reads and caches npm version history", async () => {
		let calls = 0;
		const service = new RegistryService(1000, async (input) => {
			calls += 1;
			expect(input).toBe("https://registry.npmjs.org/alpha");
			return new Response(
				JSON.stringify({
					versions: {
						"5.0.0": {},
						"6.19.0": {},
						"7.2.1": {},
					},
				}),
				{ status: 200 },
			);
		});

		const versions = await Promise.all([
			service.getVersions("npm", "alpha"),
			service.getVersions("npm", "alpha"),
		]);

		expect(versions[0]).toEqual(["5.0.0", "6.19.0", "7.2.1"]);
		expect(versions[1]).toEqual(versions[0]);
		expect(calls).toBe(1);
	});

	it("reads npm peer dependency metadata for a proposed version", async () => {
		const service = new RegistryService(1000, async (input) => {
			expect(input).toBe("https://registry.npmjs.org/plugin/2.0.0");
			return new Response(
				JSON.stringify({ peerDependencies: { core: "^2.0.0" } }),
				{ status: 200 },
			);
		});

		await expect(
			service.getMetadata("npm", "plugin", "2.0.0"),
		).resolves.toEqual({
			peerDependencies: { core: "^2.0.0" },
		});
	});

	it("returns repository and release links without fetching source content", async () => {
		const calls: string[] = [];
		const service = new RegistryService(1000, async (input) => {
			calls.push(input);
			return new Response(
				JSON.stringify({
					repository: "git+https://github.com/acme/widget.git",
					homepage: "https://acme.example/widget",
				}),
				{ status: 200 },
			);
		});

		await expect(
			service.getMigrationHints("npm", "widget", "2.0.0", "links"),
		).resolves.toMatchObject({
			repositoryUrl: "https://github.com/acme/widget",
			homepageUrl: "https://acme.example/widget",
			releaseUrl: "https://github.com/acme/widget/releases/tag/v2.0.0",
			changelogUrl: "https://github.com/acme/widget/blob/HEAD/CHANGELOG.md",
		});
		expect(calls).toEqual(["https://registry.npmjs.org/widget/2.0.0"]);
	});
});
