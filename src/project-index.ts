import { promises as fs } from "node:fs";
import path from "node:path";
import {
	type CachedManifestInfo,
	discoverCachedManifests,
	type ManifestDiscoveryOptions,
} from "./manifest-cache.js";

const INDEX_SCHEMA_VERSION = 1 as const;

export interface ProjectIndex {
	schemaVersion: typeof INDEX_SCHEMA_VERSION;
	projectRoot: string;
	createdAt: string;
	updatedAt: string;
	manifests: CachedManifestInfo[];
}

export interface IndexOperationResult {
	index: ProjectIndex;
	added: string[];
	removed: string[];
	created: boolean;
}

function indexPath(projectRoot: string): string {
	return path.join(projectRoot, ".depagent", "index.json");
}

export async function readProjectIndex(
	projectRoot: string,
): Promise<ProjectIndex | null> {
	try {
		const value: unknown = JSON.parse(
			await fs.readFile(indexPath(projectRoot), "utf8"),
		);
		if (
			!value ||
			typeof value !== "object" ||
			(value as { schemaVersion?: unknown }).schemaVersion !==
				INDEX_SCHEMA_VERSION
		)
			return null;
		return value as ProjectIndex;
	} catch {
		return null;
	}
}

export async function writeProjectIndex(
	projectRoot: string,
	manifests: CachedManifestInfo[],
	previous: ProjectIndex | null,
): Promise<IndexOperationResult> {
	const now = new Date().toISOString();
	const next: ProjectIndex = {
		schemaVersion: INDEX_SCHEMA_VERSION,
		projectRoot: await fs.realpath(projectRoot).catch(() => projectRoot),
		createdAt: previous?.createdAt ?? now,
		updatedAt: now,
		manifests: [...manifests].sort((left, right) =>
			left.relativePath.localeCompare(right.relativePath),
		),
	};
	await fs.mkdir(path.dirname(indexPath(projectRoot)), { recursive: true });
	const temporary = `${indexPath(projectRoot)}.${process.pid}.tmp`;
	await fs.writeFile(temporary, `${JSON.stringify(next, null, 2)}\n`, "utf8");
	await fs.rename(temporary, indexPath(projectRoot));
	const oldPaths = new Set(
		previous?.manifests.map((manifest) => manifest.relativePath) ?? [],
	);
	const newPaths = new Set(
		next.manifests.map((manifest) => manifest.relativePath),
	);
	return {
		index: next,
		created: previous === null,
		added: [...newPaths].filter((item) => !oldPaths.has(item)),
		removed: [...oldPaths].filter((item) => !newPaths.has(item)),
	};
}

export async function indexProject(
	projectPath: string,
	options: Omit<ManifestDiscoveryOptions, "projectPath"> = {
		ignorePatterns: [],
		noCache: true,
	},
): Promise<IndexOperationResult> {
	const root = path.resolve(projectPath);
	const previous = await readProjectIndex(root);
	const discovery = await discoverCachedManifests({
		...options,
		projectPath: root,
		noCache: true,
		manifestPaths: undefined,
	});
	return writeProjectIndex(root, discovery.manifests, previous);
}

export function indexManifestPaths(index: ProjectIndex): string[] {
	return index.manifests.map((manifest) => manifest.relativePath);
}

export function projectIndexPath(): string {
	return ".depagent/index.json";
}

export async function initializeProject(
	projectPath: string,
): Promise<{ created: boolean; index: IndexOperationResult }> {
	const root = path.resolve(projectPath);
	const directory = path.join(root, ".depagent");
	const configPath = path.join(directory, "config.toml");
	const gitignorePath = path.join(directory, ".gitignore");
	const existed = await readProjectIndex(root);
	await fs.mkdir(directory, { recursive: true });
	try {
		await fs.access(gitignorePath);
	} catch {
		await fs.writeFile(gitignorePath, "*\n", "utf8");
	}
	try {
		await fs.access(configPath);
	} catch {
		await fs.writeFile(
			configPath,
			[
				"# DepAgent project settings",
				"max_depth = 5",
				"ignore_patterns = []",
				'compatibility_policy = "warn"',
				'migration_info = "none"',
				"# cooldown_days = 7",
				"",
				"# Optional: restrict discovery to selected manifests",
				'# manifests = ["apps/web/package.json", "services/api/pyproject.toml"]',
				"",
				"# Optional: ignore additional paths during discovery",
				'# ignore_patterns = ["examples/**", "vendor/**"]',
				"",
				"# Optional: use a different discovery depth",
				"# max_depth = 8",
				"",
				"# Optional: select update strategies for specific manifests or packages",
				"# [[rules]]",
				'# manifest_path = "apps/web/package.json"',
				'# packages = ["typescript", "react"]',
				'# strategy = "current-major"',
				"",
				"# [[rules]]",
				'# manifest_path = "services/api/pyproject.toml"',
				'# strategy = "target-major"',
				"# target_major = 3",
				"",
			].join("\n"),
			"utf8",
		);
	}
	const index = await indexProject(root);
	return { created: existed === null, index };
}
