import { promises as fs } from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { initializeProject } from "../src/project-index.js";

describe("project initialization", () => {
	it("adds the excluded Docker ecosystem example when repairing config", async () => {
		const root = await fs.mkdtemp(path.join(os.tmpdir(), "dependagent-init-"));
		await initializeProject(root);
		const configPath = path.join(root, ".depagent", "config.toml");
		let content = await fs.readFile(configPath, "utf8");
		expect(content).toContain('# excluded_ecosystems = ["docker"]');

		content = content.replace('# excluded_ecosystems = ["docker"]\n', "");
		await fs.writeFile(configPath, content, "utf8");
		await expect(
			initializeProject(root, { force: true }),
		).resolves.toMatchObject({
			repaired: true,
		});
		expect(await fs.readFile(configPath, "utf8")).toContain(
			'# excluded_ecosystems = ["docker"]',
		);
	});
});
