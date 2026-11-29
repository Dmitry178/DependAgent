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
		expect(
			await fs.readFile(path.join(root, "frontend", "package.json"), "utf8"),
		).toContain('"alpha":"^1.1.0"');
		expect(
			await fs.readFile(path.join(root, "backend", "pyproject.toml"), "utf8"),
		).toContain('beta = "^1.2.0"');
	});
});
