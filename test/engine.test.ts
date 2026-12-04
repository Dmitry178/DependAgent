import { promises as fs } from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { DepAgent } from "../src/engine.js";

describe("dependagent engine", () => {
	it("updates minor dependencies while skipping pinned dependencies", async () => {
		const root = await fs.mkdtemp(
			path.join(os.tmpdir(), "dependagent-engine-"),
		);
		const manifest = path.join(root, "package.json");
		await fs.writeFile(
			manifest,
			'{\n  "dependencies": {\n    "alpha": "^1.0.0",\n    "beta": "1.0.0"\n  }\n}\n',
		);
		const registry = {
			getLatest: async (_ecosystem: string, name: string) =>
				name === "alpha" ? "1.2.0" : "2.0.0",
		};
		const result = await new DepAgent(registry).update({
			projectPath: root,
			syncLockfile: false,
		});
		const source = await fs.readFile(manifest, "utf8");
		expect(source).toContain('"alpha": "^1.2.0"');
		expect(source).toContain('"beta": "1.0.0"');
		expect(result.changes).toHaveLength(1);
		expect(result.manifests[0]?.pinned[0]?.packageName).toBe("beta");
	});

	it("does not write files during a dry run", async () => {
		const root = await fs.mkdtemp(
			path.join(os.tmpdir(), "dependagent-dry-run-"),
		);
		const manifest = path.join(root, "package.json");
		const original = '{"dependencies":{"alpha":"^1.0.0"}}\n';
		await fs.writeFile(manifest, original);
		const registry = { getLatest: async () => "1.1.0" };
		const result = await new DepAgent(registry).update({
			projectPath: root,
			dryRun: true,
			syncLockfile: false,
		});
		expect(await fs.readFile(manifest, "utf8")).toBe(original);
		expect(result.changes).toHaveLength(1);
	});

	it("reports peer compatibility conflicts without blocking by default", async () => {
		const root = await fs.mkdtemp(
			path.join(os.tmpdir(), "dependagent-peer-warning-"),
		);
		const manifest = path.join(root, "package.json");
		await fs.writeFile(
			manifest,
			'{"dependencies":{"plugin":"^1.0.0","core":"^1.0.0"}}\n',
		);
		const registry = {
			getLatest: async (_ecosystem: string, name: string) =>
				name === "plugin" ? "2.0.0" : "3.0.0",
			getMetadata: async (
				_ecosystem: string,
				name: string,
				_version: string,
			) => ({
				peerDependencies:
					name === "plugin"
						? { core: "^2.0.0" }
						: ({} as Record<string, string>),
			}),
		};

		const result = await new DepAgent(registry).update({
			projectPath: root,
			syncLockfile: false,
			allowMajor: true,
			majorStrategy: "latest",
		});

		expect(result.compatibility).toHaveLength(1);
		expect(
			result.warnings.some((warning) =>
				warning.includes("Compatibility conflict"),
			),
		).toBe(true);
		expect(result.changes).toHaveLength(2);
	});

	it("rejects conflicting updates when compatibility policy is reject", async () => {
		const root = await fs.mkdtemp(
			path.join(os.tmpdir(), "dependagent-peer-reject-"),
		);
		const manifest = path.join(root, "package.json");
		await fs.writeFile(
			manifest,
			'{"dependencies":{"plugin":"^1.0.0","core":"^1.0.0"}}\n',
		);
		const registry = {
			getLatest: async (_ecosystem: string, name: string) =>
				name === "plugin" ? "2.0.0" : "3.0.0",
			getMetadata: async (
				_ecosystem: string,
				name: string,
				_version: string,
			) => ({
				peerDependencies:
					name === "plugin"
						? { core: "^2.0.0" }
						: ({} as Record<string, string>),
			}),
		};

		const result = await new DepAgent(registry).update({
			projectPath: root,
			syncLockfile: false,
			allowMajor: true,
			majorStrategy: "latest",
			compatibilityPolicy: "reject",
		});

		expect(result.compatibility).toHaveLength(1);
		expect(result.changes).toHaveLength(0);
		expect(await fs.readFile(manifest, "utf8")).toContain('"plugin":"^1.0.0"');
	});
});
