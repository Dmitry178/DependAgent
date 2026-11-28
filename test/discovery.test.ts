import { promises as fs } from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { discoverManifests } from "../src/discovery.js";

describe("manifest discovery", () => {
	it("finds supported manifests and skips ignored directories", async () => {
		const root = await fs.mkdtemp(path.join(os.tmpdir(), "dependagent-"));
		await fs.mkdir(path.join(root, "app"), { recursive: true });
		await fs.mkdir(path.join(root, "node_modules", "nested"), {
			recursive: true,
		});
		await fs.writeFile(path.join(root, "app", "package.json"), "{}");
		await fs.writeFile(
			path.join(root, "node_modules", "nested", "package.json"),
			"{}",
		);
		const files = await discoverManifests(root, {
			maxDepth: 5,
			ignorePatterns: [],
		});
		expect(files).toEqual([path.join(root, "app", "package.json")]);
	});
});
