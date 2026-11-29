import { Command } from "commander";
import { DependAgent } from "./engine.js";
import type { OperationResult } from "./types.js";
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

function print(result: OperationResult, json: boolean): void {
	if (json) {
		console.log(JSON.stringify(result, null, 2));
		return;
	}
	for (const manifest of result.manifests) {
		console.log(`\n${manifest.path}`);
		if (manifest.minor.length) {
			console.log("  Minor updates:");
			for (const item of manifest.minor)
				console.log(
					`    ${item.packageName}: ${item.currentRange} -> ${item.latestVersion}`,
				);
		}
		if (manifest.major.length) {
			console.log("  Major updates:");
			for (const item of manifest.major)
				console.log(
					`    ${item.packageName}: ${item.currentRange} -> ${item.latestVersion}`,
				);
		}
		if (manifest.pinned.length) {
			console.log("  Pinned updates skipped:");
			for (const item of manifest.pinned)
				console.log(
					`    ${item.packageName}: ${item.currentRange} -> ${item.latestVersion} [pinned - skipped]`,
				);
		}
	}
	for (const change of result.changes) console.log(`Changed: ${change}`);
	for (const warning of result.warnings) console.error(warning);
}

export async function runCli(argv: string[]): Promise<void> {
	const program = new Command().name("dependagent").version(PACKAGE_VERSION);
	program
		.command("check", { isDefault: true })
		.argument("[path]")
		.option("--json")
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
				});
				print(result, Boolean(options.json));
				process.exitCode = exitCodeForResult("check", result);
			},
		);
	program
		.command("update")
		.argument("[packages...]")
		.option("--major")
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
