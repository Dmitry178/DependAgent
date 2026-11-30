import { Command } from "commander";
import { DependAgent } from "./engine.js";
import type { MajorStrategy, OperationResult, UpdateRecord } from "./types.js";
import { PACKAGE_VERSION } from "./version.js";

export function exitCodeForResult(
	command: "check" | "update",
	result: OperationResult,
): number {
	if (result.discoveredManifests === 0) return 2;
	if (
		command === "check" &&
		result.manifests.some(
			(manifest) =>
				manifest.minor.length > 0 ||
				manifest.major.length > 0 ||
				manifest.pinned.length > 0,
		)
	)
		return 3;
	return 0;
}

function parseDepth(value: string | undefined): number | undefined {
	if (value === undefined) return undefined;
	const depth = Number(value);
	if (!Number.isInteger(depth) || depth < 0)
		throw new Error(`Invalid discovery depth: ${value}`);
	return depth;
}

function parseMajorStrategy(
	value: string | undefined,
): MajorStrategy | undefined {
	if (value === undefined) return undefined;
	if (value === "next" || value === "latest") return value;
	throw new Error(`Invalid major strategy: ${value}. Use 'next' or 'latest'.`);
}

function updateLine(item: UpdateRecord, suffix = ""): string {
	return `  - ${item.packageName}: ${item.currentVersion} -> ${item.latestVersion}${suffix}`;
}

function print(result: OperationResult, json: boolean): void {
	if (json) {
		console.log(JSON.stringify(result, null, 2));
		return;
	}
	if (!result.manifests.length) {
		console.log(
			result.discoveredManifests > 0
				? "No dependency updates found."
				: "No supported manifests found.",
		);
	} else {
		console.log("Dependency manifests:");
	}
	for (const manifest of result.manifests) {
		console.log(`- ${manifest.path}`);
		for (const item of manifest.minor) console.log(updateLine(item));
		for (const item of manifest.major)
			console.log(
				updateLine(
					item,
					` [major${item.majorPath ? `, ${item.majorPath}` : ""}]`,
				),
			);
		for (const item of manifest.pinned)
			console.log(updateLine(item, " [pinned - skipped]"));
		if (
			manifest.minor.length === 0 &&
			manifest.major.length === 0 &&
			manifest.pinned.length === 0
		)
			console.log("  - no updates found");
	}
	for (const change of result.changes) console.log(`Changed: ${change}`);
	if (result.warnings.length) {
		console.error("\nWarnings:");
		for (const warning of result.warnings) console.error(`- ${warning}`);
	}
}

export async function runCli(argv: string[]): Promise<void> {
	const program = new Command().name("dependagent").version(PACKAGE_VERSION);
	program
		.command("check", { isDefault: true })
		.argument("[path]")
		.option("--json")
		.option("--all", "include manifests without available updates")
		.option("--depth <number>", "maximum discovery depth")
		.option("--no-cache", "ignore and refresh the discovery cache")
		.option(
			"--ignore <glob>",
			"ignored glob",
			(value, values: string[]) => [...values, value],
			[],
		)
		.action(
			async (
				projectPath: string | undefined,
				options: {
					json?: boolean;
					all?: boolean;
					depth: string;
					ignore: string[];
					cache?: boolean;
				},
			) => {
				const result = await new DependAgent().check({
					projectPath,
					maxDepth: parseDepth(options.depth),
					ignorePatterns: options.ignore,
					noCache: options.cache === false,
					includeAll: options.all,
				});
				print(result, Boolean(options.json));
				process.exitCode = exitCodeForResult("check", result);
			},
		);
	program
		.command("update")
		.argument("[packages...]")
		.option("--major")
		.option(
			"--major-strategy <strategy>",
			"major update strategy: next or latest",
		)
		.option("--path <dir>")
		.option("--manifest <file>")
		.option("--depth <number>", "maximum discovery depth")
		.option(
			"--ignore <glob>",
			"ignored glob",
			(value, values: string[]) => [...values, value],
			[],
		)
		.option("--dry-run")
		.option("--no-sync")
		.option("--no-cache", "ignore and refresh the discovery cache")
		.action(
			async (
				packages: string[],
				options: {
					major?: boolean;
					all?: boolean;
					majorStrategy?: string;
					path?: string;
					manifest?: string;
					depth?: string;
					ignore: string[];
					dryRun?: boolean;
					syncLockfile?: boolean;
					cache?: boolean;
				},
			) => {
				const manifestPaths = options.manifest ? [options.manifest] : undefined;
				const result = await new DependAgent().update({
					projectPath: options.path,
					packages,
					manifestPaths,
					maxDepth: parseDepth(options.depth),
					ignorePatterns: options.ignore,
					allowMajor: Boolean(options.major),
					majorStrategy: parseMajorStrategy(options.majorStrategy),
					dryRun: Boolean(options.dryRun),
					syncLockfile: options.syncLockfile,
					noCache: options.cache === false,
				});
				print(result, false);
				process.exitCode = exitCodeForResult("update", result);
			},
		);
	program.command("mcp").action(async () => {
		await startMcp();
	});
	await program.parseAsync(argv);
}

async function startMcp(): Promise<void> {
	const { startMcpServer } = await import("./mcp.js");
	await startMcpServer();
}
