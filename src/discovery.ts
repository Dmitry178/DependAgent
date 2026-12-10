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
	".depagent",
]);

interface IgnoreRule {
	pattern: string;
	negated: boolean;
}

function normalizePattern(pattern: string): string {
	return pattern
		.trim()
		.replaceAll("\\", "/")
		.replace(/^\/+/, "")
		.replace(/\/+$/, "");
}

function globToRegExp(pattern: string): RegExp {
	const normalized = normalizePattern(pattern);
	let expression = "";
	for (let index = 0; index < normalized.length; index += 1) {
		const character = normalized[index];
		const next = normalized[index + 1];
		if (character === "*" && next === "*") {
			expression += ".*";
			index += 1;
		} else if (character === "*") {
			expression += "[^/]*";
		} else if (character === "?") {
			expression += "[^/]";
		} else {
			expression += character?.replace(/[.+^${}()|[\]\\]/g, "\\$&") ?? "";
		}
	}
	return new RegExp(`^${expression}$`);
}

function matchesExcludedDirectory(
	relativePath: string,
	pattern: string,
): boolean {
	return (
		matchesIgnorePattern(relativePath, pattern) ||
		matchesIgnorePattern(relativePath, pattern.replace(/\/\*\*$/, ""))
	);
}

export function matchesIgnorePattern(
	relativePath: string,
	pattern: string,
): boolean {
	const normalizedPath = relativePath.replaceAll("\\", "/").replace(/^\/+/, "");
	const normalizedPattern = normalizePattern(pattern);
	if (!normalizedPattern) return false;
	if (!normalizedPattern.includes("/")) {
		const segmentPattern = globToRegExp(normalizedPattern);
		return normalizedPath
			.split("/")
			.some((segment) => segmentPattern.test(segment));
	}
	if (globToRegExp(normalizedPattern).test(normalizedPath)) return true;
	return (
		normalizedPattern.endsWith("/**") &&
		normalizedPath.startsWith(`${normalizedPattern.slice(0, -3)}/`)
	);
}

function parseIgnoreRules(content: string): IgnoreRule[] {
	return content
		.split(/\r?\n/)
		.map((line) => line.trim())
		.filter((line) => line && !line.startsWith("#"))
		.map((line) => ({
			pattern: line.startsWith("\\!") ? line.slice(1) : line.replace(/^!/, ""),
			negated: line.startsWith("!") && !line.startsWith("\\!"),
		}));
}

async function readGitignore(root: string): Promise<IgnoreRule[]> {
	try {
		return parseIgnoreRules(
			await fs.readFile(path.join(root, ".gitignore"), "utf8"),
		);
	} catch {
		return [];
	}
}

function isIgnored(relativePath: string, rules: IgnoreRule[]): boolean {
	let ignored = false;
	for (const rule of rules) {
		if (matchesIgnorePattern(relativePath, rule.pattern))
			ignored = !rule.negated;
	}
	return ignored;
}

export async function discoverManifests(
	root: string,
	options: DiscoveryOptions,
): Promise<string[]> {
	const gitignore = await readGitignore(root);
	const custom = options.ignorePatterns.map((pattern) => ({
		pattern: pattern.replace(/^!/, ""),
		negated: pattern.startsWith("!"),
	}));
	const rules = [...gitignore, ...custom];
	const excludedDirectories = options.excludedDirectories ?? [];
	const result: string[] = [];
	const supported = new Set([
		"package.json",
		"pyproject.toml",
		"go.mod",
		"Cargo.toml",
		"Dockerfile",
		"docker-compose.yml",
		"docker-compose.yaml",
		"compose.yml",
		"compose.yaml",
	]);

	async function visit(directory: string, depth: number): Promise<void> {
		if (depth > options.maxDepth) return;
		const relative = path.relative(root, directory).split(path.sep).join("/");
		if (relative && isIgnored(relative, rules)) return;
		if (
			relative &&
			excludedDirectories.some((pattern) =>
				matchesExcludedDirectory(relative, pattern),
			)
		)
			return;
		let entries: import("node:fs").Dirent[];
		try {
			entries = await fs.readdir(directory, { withFileTypes: true });
		} catch {
			return;
		}
		for (const entry of entries) {
			const entryPath = path.join(directory, entry.name);
			const relativeEntry = path
				.relative(root, entryPath)
				.split(path.sep)
				.join("/");
			if (isIgnored(relativeEntry, rules)) continue;
			if (entry.isDirectory()) {
				if (
					!ignoredDirectories.has(entry.name) &&
					!excludedDirectories.some((pattern) =>
						matchesExcludedDirectory(relativeEntry, pattern),
					)
				)
					await visit(entryPath, depth + 1);
			} else if (
				supported.has(entry.name) ||
				entry.name.startsWith("Dockerfile.")
			) {
				result.push(entryPath);
			}
		}
	}
	await visit(root, 0);
	return result.sort();
}
