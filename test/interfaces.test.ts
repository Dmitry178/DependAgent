import { promises as fs } from "node:fs";
import os from "node:os";
import path from "node:path";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { describe, expect, it } from "vitest";
import { exitCodeForResult, runCli } from "../src/cli.js";
import { DependAgent } from "../src/engine.js";
import { createMcpServer } from "../src/mcp.js";
import type { OperationResult } from "../src/types.js";

function emptyResult(
	overrides: Partial<OperationResult> = {},
): OperationResult {
	return {
		projectPath: "/tmp/project",
		discoveredManifests: 1,
		manifests: [],
		changes: [],
		warnings: [],
		...overrides,
	};
}

describe("interfaces", () => {
	it("returns the documented CLI exit codes", () => {
		expect(exitCodeForResult("check", emptyResult())).toBe(0);
		expect(
			exitCodeForResult("check", emptyResult({ discoveredManifests: 0 })),
		).toBe(2);
		expect(
			exitCodeForResult(
				"check",
				emptyResult({
					manifests: [
						{
							path: "package.json",
							ecosystem: "npm",
							minor: [],
							major: [],
							pinned: [
								{
									manifestPath: "package.json",
									ecosystem: "npm",
									packageName: "example",
									currentRange: "1.0.0",
									currentVersion: "1.0.0",
									constraintKind: "pinned",
									latestVersion: "1.1.0",
									kind: "minor",
								},
							],
						},
					],
				}),
			),
		).toBe(3);
		expect(
			exitCodeForResult("update", emptyResult({ warnings: ["warning"] })),
		).toBe(0);
	});

	it("returns exit code 2 from the CLI when no manifests are found", async () => {
		const root = await fs.mkdtemp(path.join(os.tmpdir(), "dependagent-cli-"));
		const previousExitCode = process.exitCode;
		process.exitCode = undefined;
		try {
			await runCli(["node", "dependagent", "check", root, "--no-cache"]);
			expect(process.exitCode).toBe(2);
		} finally {
			process.exitCode = previousExitCode;
		}
	});

	it("registers all MCP tools with refresh cache schemas", async () => {
		const server = createMcpServer();
		const client = new Client({ name: "test-client", version: "1.0.0" });
		const [clientTransport, serverTransport] =
			InMemoryTransport.createLinkedPair();
		await Promise.all([
			server.connect(serverTransport),
			client.connect(clientTransport),
		]);
		try {
			const result = await client.listTools();
			expect(result.tools.map((tool) => tool.name)).toEqual([
				"check_dependencies",
				"update_minor_dependencies",
				"update_major_dependencies",
			]);
			const check = result.tools.find(
				(tool) => tool.name === "check_dependencies",
			);
			expect(check?.inputSchema.properties?.refreshCache).toBeDefined();
			expect(check?.inputSchema.properties?.includeAll).toBeDefined();
			const major = result.tools.find(
				(tool) => tool.name === "update_major_dependencies",
			);
			expect(major?.inputSchema.properties?.confirmMajor).toBeDefined();
			expect(major?.inputSchema.properties?.majorStrategy).toBeDefined();
			expect(major?.inputSchema.properties?.includeAll).toBeDefined();
			const previewRoot = await fs.mkdtemp(
				path.join(os.tmpdir(), "dependagent-mcp-preview-"),
			);
			const response = await client.callTool({
				name: "update_major_dependencies",
				arguments: { projectPath: previewRoot },
			});
			expect(response.isError).toBe(true);
			expect(JSON.stringify(response.content)).toContain(
				"MAJOR_CONFIRMATION_REQUIRED",
			);
		} finally {
			await client.close();
			await server.close();
		}
	});

	it("updates manifests in a polyglot monorepository fixture", async () => {
		const root = await fs.mkdtemp(
			path.join(os.tmpdir(), "dependagent-monorepo-"),
		);
		await fs.mkdir(path.join(root, "frontend"), { recursive: true });
		await fs.mkdir(path.join(root, "backend"), { recursive: true });
		await fs.writeFile(
			path.join(root, "frontend", "package.json"),
			'{"dependencies":{"alpha":"^1.0.0"}}\n',
		);
		await fs.writeFile(
			path.join(root, "backend", "pyproject.toml"),
			'[tool.poetry.dependencies]\nbeta = "^1.0.0"\n',
		);
		const registry = {
			getLatest: async (_ecosystem: string, name: string) =>
				name === "alpha" ? "1.1.0" : "1.2.0",
		};

		const result = await new DependAgent(registry).update({
			projectPath: root,
			syncLockfile: false,
			noCache: true,
		});

		expect(result.discoveredManifests).toBe(2);
		expect(result.changes).toHaveLength(2);
		expect(result.manifests.map((manifest) => manifest.path)).toEqual([
			"backend/pyproject.toml",
			"frontend/package.json",
		]);
		expect(
			await fs.readFile(path.join(root, "frontend", "package.json"), "utf8"),
		).toContain('"alpha":"^1.1.0"');
		expect(
			await fs.readFile(path.join(root, "backend", "pyproject.toml"), "utf8"),
		).toContain('beta = "^1.2.0"');
	});

	it("omits unchanged manifests by default and includes them with includeAll", async () => {
		const root = await fs.mkdtemp(
			path.join(os.tmpdir(), "dependagent-output-scope-"),
		);
		await fs.writeFile(
			path.join(root, "package.json"),
			'{"dependencies":{"alpha":"^1.0.0"}}\n',
		);
		const registry = { getLatest: async () => "1.0.0" };

		const compact = await new DependAgent(registry).check({
			projectPath: root,
			noCache: true,
		});
		const expanded = await new DependAgent(registry).check({
			projectPath: root,
			noCache: true,
			includeAll: true,
		});

		expect(compact.manifests).toHaveLength(0);
		expect(expanded.manifests.map((manifest) => manifest.path)).toEqual([
			"package.json",
		]);
	});

	it("supports stepping a major update to the next available major", async () => {
		const root = await fs.mkdtemp(
			path.join(os.tmpdir(), "dependagent-major-step-"),
		);
		await fs.writeFile(
			path.join(root, "package.json"),
			'{"dependencies":{"typescript":"^5.0.0"}}\n',
		);
		const registry = {
			getLatest: async () => "7.2.1",
			getVersions: async () => ["5.0.0", "6.19.0", "7.2.1"],
		};

		const result = await new DependAgent(registry).update({
			projectPath: root,
			allowMajor: true,
			majorStrategy: "next",
			syncLockfile: false,
			noCache: true,
		});

		expect(result.changes).toContain(
			"package.json: typescript ^5.0.0 -> ^6.19.0",
		);
		expect(result.manifests[0]?.major[0]?.majorPath).toBe("stepped");
		expect(result.manifests[0]?.major[0]?.majorGap).toBe(1);
	});

	it("requires a strategy for a multi-major update", async () => {
		const root = await fs.mkdtemp(
			path.join(os.tmpdir(), "dependagent-major-choice-"),
		);
		await fs.writeFile(
			path.join(root, "package.json"),
			'{"dependencies":{"typescript":"^5.0.0"}}\n',
		);

		await expect(
			new DependAgent({
				getLatest: async () => "7.2.1",
			}).update({
				projectPath: root,
				allowMajor: true,
				syncLockfile: false,
				noCache: true,
			}),
		).rejects.toMatchObject({ code: "MAJOR_STRATEGY_REQUIRED" });
	});

	it("treats Go zero-major minor-line changes as major updates", async () => {
		const root = await fs.mkdtemp(
			path.join(os.tmpdir(), "dependagent-go-major-"),
		);
		await fs.writeFile(
			path.join(root, "go.mod"),
			"module example.com/app\n\nrequire golang.org/x/crypto v0.38.0\n",
		);
		const registry = {
			getLatest: async () => "v0.59.0",
			getVersions: async () => ["v0.38.0", "v0.39.4", "v0.59.0"],
		};

		const result = await new DependAgent(registry).update({
			projectPath: root,
			allowMajor: true,
			majorStrategy: "next",
			syncLockfile: false,
			noCache: true,
		});

		expect(result.changes).toContain(
			"go.mod: golang.org/x/crypto v0.38.0 -> v0.39.4",
		);
		expect(result.manifests[0]?.major[0]?.majorPath).toBe("stepped");
	});
});
