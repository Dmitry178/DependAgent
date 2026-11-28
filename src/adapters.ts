import path from "node:path";
import { constraintKind, extractVersion } from "./semver.js";
import type { Adapter, DependencyRecord, Ecosystem } from "./types.js";

function createRecord(
	manifestPath: string,
	ecosystem: Ecosystem,
	packageName: string,
	currentRange: string,
): DependencyRecord | null {
	const normalizedRange = currentRange.trim();
	const currentVersion = extractVersion(normalizedRange);
	if (!packageName || !currentVersion) return null;
	return {
		manifestPath,
		ecosystem,
		packageName,
		currentRange: normalizedRange,
		currentVersion,
		constraintKind: constraintKind(normalizedRange, ecosystem),
	};
}

function escapeRegExp(value: string): string {
	return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function replaceQuotedValue(
	source: string,
	name: string,
	current: string,
	next: string,
): string {
	const pattern = new RegExp(
		`(["']${escapeRegExp(name)}["']\\s*[:=]\\s*["'])${escapeRegExp(current)}(["'])`,
	);
	return source.replace(pattern, `$1${next}$2`);
}

function replaceTomlDependency(
	source: string,
	dependency: DependencyRecord,
	version: string,
): string {
	const name = escapeRegExp(dependency.packageName);
	const current = escapeRegExp(dependency.currentRange);
	const simple = new RegExp(`(^\\s*${name}\\s*=\\s*["'])${current}(["'])`, "m");
	if (simple.test(source)) return source.replace(simple, `$1${version}$2`);
	const inline = new RegExp(
		`(^\\s*${name}\\s*=\\s*\\{[^\\n}]*?\\bversion\\s*=\\s*["'])${current}(["'])`,
		"m",
	);
	return source.replace(inline, `$1${version}$2`);
}

class PackageJsonAdapter implements Adapter {
	ecosystem = "npm" as const;

	canHandle(filePath: string): boolean {
		return path.basename(filePath) === "package.json";
	}

	parse(content: string, manifestPath: string): DependencyRecord[] {
		const parsed: unknown = JSON.parse(content);
		if (!parsed || typeof parsed !== "object") return [];
		const result: DependencyRecord[] = [];
		for (const section of [
			"dependencies",
			"devDependencies",
			"peerDependencies",
			"optionalDependencies",
		]) {
			const values = (parsed as Record<string, unknown>)[section];
			if (!values || typeof values !== "object") continue;
			for (const [name, range] of Object.entries(values)) {
				if (typeof range !== "string") continue;
				const item = createRecord(manifestPath, "npm", name, range);
				if (item) result.push(item);
			}
		}
		return result;
	}

	replace(
		content: string,
		dependency: DependencyRecord,
		version: string,
	): string {
		return replaceQuotedValue(
			content,
			dependency.packageName,
			dependency.currentRange,
			version,
		);
	}
}

class TomlAdapter implements Adapter {
	constructor(
		public readonly ecosystem: "pypi" | "crates",
		private readonly fileName: string,
	) {}

	canHandle(filePath: string): boolean {
		return path.basename(filePath) === this.fileName;
	}

	isWorkspaceRoot(content: string): boolean {
		return (
			this.ecosystem === "crates" && /^\s*\[workspace\]\s*$/m.test(content)
		);
	}

	parse(content: string, manifestPath: string): DependencyRecord[] {
		const result: DependencyRecord[] = [];
		let section = "";
		for (const line of content.split(/\r?\n/)) {
			const header = line.match(/^\s*\[([^\]]+)\]\s*(?:#.*)?$/)?.[1];
			if (header) section = header;

			if (this.ecosystem === "pypi") {
				if (section === "tool.poetry.dependencies") {
					const poetry = line.match(
						/^\s*([A-Za-z0-9_.-]+)\s*=\s*(?:"([^"]+)"|'([^']+)'|\{[^}]*?\bversion\s*=\s*["']([^"']+)["'])/,
					);
					const name = poetry?.[1];
					const range = poetry?.[2] ?? poetry?.[3] ?? poetry?.[4];
					if (name && name !== "python" && range) {
						const item = createRecord(manifestPath, "pypi", name, range);
						if (item) result.push(item);
					}
				}
				if (section === "project") {
					const requirement = line.match(
						/["']([A-Za-z0-9_.-]+)(?:\[[^\]]+\])?\s*([<>=!~^][^"']*)["']/,
					);
					if (requirement) {
						const item = createRecord(
							manifestPath,
							"pypi",
							requirement[1] ?? "",
							requirement[2] ?? "",
						);
						if (item) result.push(item);
					}
				}
				continue;
			}

			if (section !== "dependencies" && section !== "workspace.dependencies") {
				continue;
			}
			const dependency = line.match(
				/^\s*([A-Za-z0-9_.@/-]+)\s*=\s*(?:"([^"]+)"|'([^']+)'|\{[^}]*?\bversion\s*=\s*["']([^"']+)["'])/,
			);
			const name = dependency?.[1];
			const range = dependency?.[2] ?? dependency?.[3] ?? dependency?.[4];
			if (name && range) {
				const item = createRecord(manifestPath, "crates", name, range);
				if (item) result.push(item);
			}
		}
		return result;
	}

	replace(
		content: string,
		dependency: DependencyRecord,
		version: string,
	): string {
		return replaceTomlDependency(content, dependency, version);
	}
}

class GoModAdapter implements Adapter {
	ecosystem = "go" as const;

	canHandle(filePath: string): boolean {
		return path.basename(filePath) === "go.mod";
	}

	parse(content: string, manifestPath: string): DependencyRecord[] {
		const result: DependencyRecord[] = [];
		for (const line of content.split(/\r?\n/)) {
			const match = line.match(
				/^\s*(?:require\s+)?([^\s]+)\s+v?(\d+\.\d+\.\d+(?:[-+][^\s]+)?)\s*(?:\/\/.*)?$/,
			);
			if (!match) continue;
			const item = createRecord(
				manifestPath,
				"go",
				match[1] ?? "",
				`v${match[2] ?? ""}`,
			);
			if (item) result.push(item);
		}
		return result;
	}

	replace(
		content: string,
		dependency: DependencyRecord,
		version: string,
	): string {
		const pattern = new RegExp(
			`(${escapeRegExp(dependency.packageName)}\\s+)v?\\d+\\.\\d+\\.\\d+`,
		);
		return content.replace(pattern, `$1${version.replace(/^v/, "v")}`);
	}
}

export const adapters: Adapter[] = [
	new PackageJsonAdapter(),
	new TomlAdapter("pypi", "pyproject.toml"),
	new GoModAdapter(),
	new TomlAdapter("crates", "Cargo.toml"),
];
