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

	it("applies root gitignore patterns", async () => {
		const root = await fs.mkdtemp(
			path.join(os.tmpdir(), "dependagent-gitignore-"),
		);
		await fs.mkdir(path.join(root, "services", "api"), { recursive: true });
		await fs.mkdir(path.join(root, "examples", "sample"), { recursive: true });
		await fs.writeFile(path.join(root, ".gitignore"), "examples/**\n");
		await fs.writeFile(
			path.join(root, "services", "api", "go.mod"),
			"module example.com/api\n",
		);
		await fs.writeFile(
			path.join(root, "examples", "sample", "package.json"),
			"{}",
		);

		const files = await discoverManifests(root, {
			maxDepth: 5,
			ignorePatterns: [],
		});

		expect(files).toEqual([path.join(root, "services", "api", "go.mod")]);
	});

	it("applies custom ignore patterns", async () => {
		const root = await fs.mkdtemp(
			path.join(os.tmpdir(), "dependagent-custom-ignore-"),
		);
		await fs.mkdir(path.join(root, "apps", "web"), { recursive: true });
		await fs.mkdir(path.join(root, "apps", "admin"), { recursive: true });
		await fs.writeFile(path.join(root, "apps", "web", "package.json"), "{}");
		await fs.writeFile(path.join(root, "apps", "admin", "package.json"), "{}");

		const files = await discoverManifests(root, {
			maxDepth: 5,
			ignorePatterns: ["apps/admin/**"],
		});

		expect(files).toEqual([path.join(root, "apps", "web", "package.json")]);
	});

	it("prunes configured excluded directories", async () => {
		const root = await fs.mkdtemp(
			path.join(os.tmpdir(), "dependagent-excluded-directories-"),
		);
		await fs.mkdir(path.join(root, "src"), { recursive: true });
		await fs.mkdir(path.join(root, "generated", "nested"), { recursive: true });
		await fs.writeFile(path.join(root, "src", "package.json"), "{}");
		await fs.writeFile(
			path.join(root, "generated", "nested", "package.json"),
			"{}",
		);

		const files = await discoverManifests(root, {
			maxDepth: 5,
			ignorePatterns: [],
			excludedDirectories: ["generated/**"],
		});

		expect(files).toEqual([path.join(root, "src", "package.json")]);
	});

	it("does not descend beyond the configured depth", async () => {
		const root = await fs.mkdtemp(path.join(os.tmpdir(), "dependagent-depth-"));
		await fs.mkdir(path.join(root, "one", "two"), { recursive: true });
		await fs.writeFile(path.join(root, "package.json"), "{}");
		await fs.writeFile(path.join(root, "one", "package.json"), "{}");
		await fs.writeFile(path.join(root, "one", "two", "package.json"), "{}");

		const files = await discoverManifests(root, {
			maxDepth: 1,
			ignorePatterns: [],
		});

		expect(files).toEqual(
			[
				path.join(root, "one", "package.json"),
				path.join(root, "package.json"),
			].sort(),
		);
	});

	it("discovers Dockerfile and Compose manifests", async () => {
		const root = await fs.mkdtemp(
			path.join(os.tmpdir(), "dependagent-docker-"),
		);
		await fs.writeFile(path.join(root, "Dockerfile"), "FROM node:20.0.0\n");
		await fs.writeFile(path.join(root, "compose.yaml"), "services: {}\n");
		await expect(
			discoverManifests(root, { maxDepth: 1, ignorePatterns: [] }),
		).resolves.toEqual([
			path.join(root, "Dockerfile"),
			path.join(root, "compose.yaml"),
		]);
	});
});
