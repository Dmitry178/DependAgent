import { promises as fs } from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { DependAgent } from "../src/engine.js";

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
		const result = await new DependAgent(registry).update({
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
		const result = await new DependAgent(registry).update({
			projectPath: root,
			dryRun: true,
			syncLockfile: false,
		});
		expect(await fs.readFile(manifest, "utf8")).toBe(original);
		expect(result.changes).toHaveLength(1);
	});
});
