import { Command } from "commander";
import { DependAgent } from "./engine.js";
import type { OperationResult } from "./types.js";
import { PACKAGE_VERSION } from "./version.js";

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
		.option("--depth <number>", "maximum discovery depth", "5")
		.option(
			"--ignore <glob>",
			"ignored glob",
			(value, values: string[]) => [...values, value],
			[],
		)
		.action(
			async (
				projectPath: string | undefined,
				options: { json?: boolean; depth: string; ignore: string[] },
			) => {
				const result = await new DependAgent().check({
					projectPath,
					maxDepth: Number(options.depth),
					ignorePatterns: options.ignore,
				});
				print(result, Boolean(options.json));
			},
		);
	program
		.command("update")
		.argument("[packages...]")
		.option("--major")
		.option("--path <dir>")
		.option("--manifest <file>")
		.option("--dry-run")
		.option("--no-sync")
		.action(
			async (
				packages: string[],
				options: {
					major?: boolean;
					path?: string;
					manifest?: string;
					dryRun?: boolean;
					syncLockfile?: boolean;
				},
			) => {
				const manifestPaths = options.manifest ? [options.manifest] : undefined;
				const result = await new DependAgent().update({
					projectPath: options.path,
					packages,
					manifestPaths,
					allowMajor: Boolean(options.major),
					dryRun: Boolean(options.dryRun),
					syncLockfile: options.syncLockfile,
				});
				print(result, false);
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
