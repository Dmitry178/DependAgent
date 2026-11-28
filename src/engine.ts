import { spawn } from "node:child_process";
import { promises as fs } from "node:fs";
import path from "node:path";
import { adapters } from "./adapters.js";
import { discoverManifests } from "./discovery.js";
import { RegistryService } from "./registries.js";
import { classifyUpdate, preservePrefix } from "./semver.js";
import type {
	DependencyRecord,
	ManifestReport,
	OperationResult,
	UpdateRecord,
} from "./types.js";

export interface OperationOptions {
	projectPath?: string;
	maxDepth?: number;
	ignorePatterns?: string[];
	manifestPaths?: string[];
	packages?: string[];
	allowMajor?: boolean;
	dryRun?: boolean;
	syncLockfile?: boolean;
}

function selected(
	filePath: string,
	root: string,
	options: OperationOptions,
): boolean {
	const relative = path.relative(root, filePath).split(path.sep).join("/");
	if (
		options.manifestPaths?.length &&
		!options.manifestPaths.some(
			(item) => item === relative || path.resolve(root, item) === filePath,
		)
	)
		return false;
	if (options.packages?.length) return true;
	return true;
}

export class DependAgent {
	constructor(private readonly registry = new RegistryService()) {}

	async check(options: OperationOptions = {}): Promise<OperationResult> {
		return this.run(
			{ ...options, allowMajor: true, syncLockfile: false },
			false,
		);
	}

	async update(options: OperationOptions = {}): Promise<OperationResult> {
		return this.run(
			{ ...options, syncLockfile: options.syncLockfile ?? true },
			true,
		);
	}

	private async run(
		options: OperationOptions,
		mutate: boolean,
	): Promise<OperationResult> {
		const projectPath = path.resolve(options.projectPath ?? process.cwd());
		const files = await discoverManifests(projectPath, {
			maxDepth: options.maxDepth ?? 5,
			ignorePatterns: options.ignorePatterns ?? [],
		});
		const manifests: ManifestReport[] = [];
		const changes: string[] = [];
		const warnings: string[] = [];
		const syncedScopes = new Set<string>();
		for (const filePath of files) {
			if (!selected(filePath, projectPath, options)) continue;
			const adapter = adapters.find((item) => item.canHandle(filePath));
			if (!adapter) continue;
			const source = await fs.readFile(filePath, "utf8");
			let dependencies: DependencyRecord[] = [];
			try {
				dependencies = adapter.parse(source, filePath);
			} catch (error) {
				warnings.push(
					`Could not parse ${path.relative(projectPath, filePath)}: ${String(error)}`,
				);
				continue;
			}
			const filtered = options.packages?.length
				? dependencies.filter((item) =>
						options.packages?.includes(item.packageName),
					)
				: dependencies;
			const latest = await Promise.all(
				filtered.map(async (dependency) => {
					try {
						return {
							dependency,
							latestVersion: await this.registry.getLatest(
								dependency.ecosystem,
								dependency.packageName,
							),
						};
					} catch (error) {
						warnings.push(
							`Could not check ${dependency.packageName}: ${String(error)}`,
						);
						return null;
					}
				}),
			);
			const report: ManifestReport = {
				path: path.relative(projectPath, filePath).split(path.sep).join("/"),
				ecosystem: adapter.ecosystem,
				minor: [],
				major: [],
				pinned: [],
			};
			let updatedSource = source;
			for (const item of latest) {
				if (!item) continue;
				const kind = classifyUpdate(
					item.dependency.currentVersion,
					item.latestVersion,
				);
				if (!kind) continue;
				const update: UpdateRecord = {
					...item.dependency,
					latestVersion: item.latestVersion,
					kind,
				};
				if (item.dependency.constraintKind === "pinned") {
					report.pinned.push(update);
					continue;
				}
				if (kind === "major") report.major.push(update);
				else report.minor.push(update);
				const shouldUpdate = mutate && (options.allowMajor || kind === "minor");
				if (shouldUpdate) {
					const next = preservePrefix(
						item.dependency.currentRange,
						item.latestVersion,
					);
					updatedSource = adapter.replace(updatedSource, item.dependency, next);
					changes.push(
						`${report.path}: ${item.dependency.packageName} ${item.dependency.currentRange} -> ${next}`,
					);
				}
			}
			if (mutate && !options.dryRun && updatedSource !== source) {
				await fs.writeFile(filePath, updatedSource);
				if (options.syncLockfile !== false) {
					const scope = await this.resolveSyncScope(filePath);
					if (!syncedScopes.has(scope.key)) {
						syncedScopes.add(scope.key);
						await this.syncLockfile(
							scope.manifestPath,
							scope.cwd,
							projectPath,
							warnings,
						);
					}
				}
			}
			if (report.minor.length || report.major.length || report.pinned.length)
				manifests.push(report);
		}
		return { projectPath, manifests, changes, warnings };
	}

	private async resolveSyncScope(
		manifestPath: string,
	): Promise<{ key: string; manifestPath: string; cwd: string }> {
		const fileName = path.basename(manifestPath);
		if (fileName !== "package.json" && fileName !== "Cargo.toml") {
			return {
				key: manifestPath,
				manifestPath,
				cwd: path.dirname(manifestPath),
			};
		}
		let current = path.dirname(manifestPath);
		const filesystemRoot = path.parse(current).root;
		while (true) {
			const workspaceMarker =
				fileName === "Cargo.toml"
					? path.join(current, "Cargo.toml")
					: path.join(current, "pnpm-workspace.yaml");
			const packageMarker = path.join(current, "package.json");
			const hasWorkspaceMarker =
				(await this.exists(workspaceMarker)) &&
				(fileName === "Cargo.toml"
					? (await fs.readFile(workspaceMarker, "utf8")).includes("[workspace]")
					: true);
			let hasPackageWorkspace = false;
			if (await this.exists(packageMarker)) {
				try {
					const packageJson: unknown = JSON.parse(
						await fs.readFile(packageMarker, "utf8"),
					);
					hasPackageWorkspace = Boolean(
						packageJson &&
							typeof packageJson === "object" &&
							"workspaces" in packageJson,
					);
				} catch {
					/* Ignore unrelated malformed parent package files. */
				}
			}
			if (hasWorkspaceMarker || hasPackageWorkspace) {
				return {
					key: current,
					manifestPath: path.join(current, fileName),
					cwd: current,
				};
			}
			if (current === filesystemRoot) break;
			current = path.dirname(current);
		}
		return { key: manifestPath, manifestPath, cwd: path.dirname(manifestPath) };
	}

	private async exists(filePath: string): Promise<boolean> {
		try {
			await fs.access(filePath);
			return true;
		} catch {
			return false;
		}
	}

	private async syncLockfile(
		manifestPath: string,
		workingDirectory: string,
		projectPath: string,
		warnings: string[],
	): Promise<void> {
		const name = path.basename(manifestPath);
		const command =
			name === "package.json"
				? "npm"
				: name === "pyproject.toml"
					? "uv"
					: name === "go.mod"
						? "go"
						: "cargo";
		const args =
			name === "package.json"
				? ["install"]
				: name === "pyproject.toml"
					? ["lock"]
					: name === "go.mod"
						? ["mod", "tidy"]
						: ["update"];
		await new Promise<void>((resolve) => {
			const child = spawn(command, args, {
				cwd: workingDirectory,
				stdio: "ignore",
			});
			child.on("error", () => {
				warnings.push(
					`Warning: '${command}' not found in PATH, lockfile was not updated for ${path.relative(projectPath, workingDirectory)}`,
				);
				resolve();
			});
			child.on("close", (code) => {
				if (code !== 0)
					warnings.push(
						`Warning: '${command}' failed, lockfile was not updated for ${path.relative(projectPath, workingDirectory)}`,
					);
				resolve();
			});
		});
	}
}
