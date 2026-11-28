import { promises as fs } from "node:fs";
import path from "node:path";
import type { DiscoveryOptions } from "./types.js";

export const ignoredDirectories = new Set([
	"node_modules",
	".git",
	".venv",
	"venv",
	"env",
	"__pycache__",
	"target",
	"vendor",
	"dist",
	"build",
	".next",
	".turbo",
	".cache",
]);

function globToRegExp(pattern: string): RegExp {
	const escaped = pattern
		.replace(/[.+^${}()|[\]\\]/g, "\\$&")
		.replace(/\*\*/g, ".*")
		.replace(/\*/g, "[^/]*");
	return new RegExp(`^${escaped}$`);
}

async function readGitignore(root: string): Promise<RegExp[]> {
	try {
		const content = await fs.readFile(path.join(root, ".gitignore"), "utf8");
		return content
			.split(/\r?\n/)
			.filter((line) => line && !line.startsWith("#"))
			.map(globToRegExp);
	} catch {
		return [];
	}
}

export async function discoverManifests(
	root: string,
	options: DiscoveryOptions,
): Promise<string[]> {
	const gitignore = await readGitignore(root);
	const custom = options.ignorePatterns.map(globToRegExp);
	const result: string[] = [];
	const supported = new Set([
		"package.json",
		"pyproject.toml",
		"go.mod",
		"Cargo.toml",
	]);

	async function visit(directory: string, depth: number): Promise<void> {
		if (depth > options.maxDepth) return;
		const relative = path.relative(root, directory).split(path.sep).join("/");
		if (
			relative &&
			[...gitignore, ...custom].some((pattern) => pattern.test(relative))
		)
			return;
		let entries: import("node:fs").Dirent[];
		try {
			entries = await fs.readdir(directory, { withFileTypes: true });
		} catch {
			return;
		}
		await Promise.all(
			entries.map(async (entry) => {
				if (entry.isDirectory()) {
					if (!ignoredDirectories.has(entry.name))
						await visit(path.join(directory, entry.name), depth + 1);
				} else if (supported.has(entry.name)) {
					result.push(path.join(directory, entry.name));
				}
			}),
		);
	}
	await visit(root, 0);
	return result.sort();
}
