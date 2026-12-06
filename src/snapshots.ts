import { promises as fs } from "node:fs";
import path from "node:path";
import { resolveLockfileScope } from "./lockfiles.js";

interface SnapshotEntry {
	relativePath: string;
	existed: boolean;
	mode?: number;
}

export interface Snapshot {
	directory: string;
	projectPath: string;
	entries: SnapshotEntry[];
}

function snapshotName(): string {
	return new Date().toISOString().replaceAll(":", "-");
}

async function uniqueDirectory(root: string): Promise<string> {
	const base = snapshotName();
	for (let suffix = 0; ; suffix += 1) {
		const name = suffix === 0 ? base : `${base}-${suffix}`;
		const directory = path.join(root, name);
		try {
			await fs.mkdir(directory, { recursive: false });
			return directory;
		} catch (error) {
			if ((error as NodeJS.ErrnoException).code !== "EEXIST") throw error;
		}
	}
}

function lockfileNames(command: string): string[] {
	switch (command) {
		case "npm":
			return ["package-lock.json", "npm-shrinkwrap.json"];
		case "pnpm":
			return ["pnpm-lock.yaml"];
		case "yarn":
			return ["yarn.lock"];
		case "cargo":
			return ["Cargo.lock"];
		case "poetry":
			return ["poetry.lock"];
		case "uv":
			return ["uv.lock"];
		case "go":
			return ["go.sum"];
		default:
			return [];
	}
}

export async function createSnapshot(
	projectPath: string,
	manifestPaths: string[] | undefined,
): Promise<Snapshot> {
	const snapshotRoot = path.join(projectPath, ".depagent", "snapshots");
	await fs.mkdir(snapshotRoot, { recursive: true });
	const directory = await uniqueDirectory(snapshotRoot);
	const files = new Set<string>();
	for (const manifest of manifestPaths ?? []) {
		const manifestPath = path.resolve(projectPath, manifest);
		files.add(manifestPath);
		const scope = await resolveLockfileScope(manifestPath);
		for (const name of lockfileNames(scope.command))
			files.add(path.join(scope.cwd, name));
	}
	const entries: SnapshotEntry[] = [];
	for (const filePath of [...files].sort()) {
		const relativePath = path.relative(projectPath, filePath);
		if (!relativePath || relativePath.startsWith(`..${path.sep}`))
			throw new Error(`Snapshot file is outside project: ${filePath}`);
		const target = path.join(directory, relativePath);
		try {
			const stat = await fs.stat(filePath);
			await fs.mkdir(path.dirname(target), { recursive: true });
			await fs.copyFile(filePath, target);
			entries.push({ relativePath, existed: true, mode: stat.mode });
		} catch (error) {
			if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
			entries.push({ relativePath, existed: false });
		}
	}
	await fs.writeFile(
		path.join(directory, "snapshot.json"),
		JSON.stringify({ version: 1, projectPath, entries }, null, 2),
	);
	return { directory, projectPath, entries };
}

export async function restoreSnapshot(snapshot: Snapshot): Promise<void> {
	for (const entry of snapshot.entries) {
		const destination = path.resolve(snapshot.projectPath, entry.relativePath);
		if (!entry.existed) {
			await fs.rm(destination, { force: true });
			continue;
		}
		await fs.mkdir(path.dirname(destination), { recursive: true });
		await fs.copyFile(
			path.join(snapshot.directory, entry.relativePath),
			destination,
		);
		if (entry.mode !== undefined) await fs.chmod(destination, entry.mode);
	}
}

export async function removeSnapshot(snapshot: Snapshot): Promise<void> {
	await fs.rm(snapshot.directory, { recursive: true, force: true });
}
