import path from "node:path";
import { constraintKind, extractVersion } from "./semver.js";
import type { Adapter, DependencyRecord, Ecosystem } from "./types.js";

function record(
	manifestPath: string,
	ecosystem: Ecosystem,
	packageName: string,
	currentRange: string,
): DependencyRecord | null {
	const currentVersion = extractVersion(currentRange);
	if (!currentVersion) return null;
	return {
		manifestPath,
		ecosystem,
		packageName,
		currentRange,
		currentVersion,
		constraintKind: constraintKind(currentRange, ecosystem),
	};
}

function replaceFirst(
	source: string,
	name: string,
	current: string,
	next: string,
): string {
	const escapedName = name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
	const escapedCurrent = current.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
	return source.replace(
		new RegExp(
			`(["']${escapedName}["']\\s*[:=]\\s*["'])${escapedCurrent}(["'])`,
		),
		`$1${next}$2`,
	);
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
				if (typeof range === "string") {
					const item = record(manifestPath, "npm", name, range);
					if (item) result.push(item);
				}
			}
		}
		return result;
	}
	replace(
		content: string,
		dependency: DependencyRecord,
		version: string,
	): string {
		return replaceFirst(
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
	parse(content: string, manifestPath: string): DependencyRecord[] {
		const result: DependencyRecord[] = [];
		let section = "";
		for (const line of content.split(/\r?\n/)) {
			const header = line.match(/^\s*\[([^\]]+)\]/)?.[1];
			if (header) section = header;
			const inlineMatch = line.match(
				/^\s*([A-Za-z0-9_.@/-]+)\s*=\s*\{[^}]*\bversion\s*=\s*["']([^"']+)["']/,
			);
			const match = line.match(
				/^\s*([A-Za-z0-9_.@/-]+)\s*=\s*(?:"([^"]+)"|['"]([^'"]+)['"])/,
			);
			const dependencyString =
				this.ecosystem === "pypi" && section === "project"
					? line.match(/["']([A-Za-z0-9_.-]+)\s*([<>=!~^].*)["']/)
					: null;
			if (dependencyString) {
				const item = record(
					manifestPath,
					"pypi",
					dependencyString[1] ?? "",
					dependencyString[2] ?? "",
				);
				if (item) result.push(item);
			}
			if (inlineMatch) {
				const inlineName = inlineMatch[1] ?? "";
				const inlineRange = inlineMatch[2] ?? "";
				if (
					section === "dependencies" ||
					section === "workspace.dependencies"
				) {
					const item = record(
						manifestPath,
						this.ecosystem,
						inlineName,
						inlineRange,
					);
					if (item) result.push(item);
				}
			}
			if (!match) continue;
			const name = match[1] ?? "";
			const range = match[2] ?? match[3] ?? "";
			const relevant =
				this.ecosystem === "pypi"
					? (section === "project" && name === "dependencies") ||
						section === "tool.poetry.dependencies"
					: section === "dependencies" || section === "workspace.dependencies";
			if (relevant && name !== "dependencies" && name !== "python") {
				const item = record(manifestPath, this.ecosystem, name, range);
				if (item) result.push(item);
			}
			if (
				this.ecosystem === "pypi" &&
				section === "project" &&
				name === "dependencies"
			) {
				for (const dependency of range.split(",")) {
					const dependencyMatch = dependency
						.trim()
						.match(/^([A-Za-z0-9_.-]+)\s*(.*)$/);
					if (dependencyMatch) {
						const item = record(
							manifestPath,
							"pypi",
							dependencyMatch[1] ?? "",
							dependencyMatch[2] || "1.0.0",
						);
						if (item) result.push(item);
					}
				}
			}
		}
		return result;
	}
	replace(
		content: string,
		dependency: DependencyRecord,
		version: string,
	): string {
		return replaceFirst(
			content,
			dependency.packageName,
			dependency.currentRange,
			version,
		);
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
				/^\s*(?:require\s+)?([^\s]+)\s+v?(\d+\.\d+\.\d+(?:[-+][^\s]+)?)\s*$/,
			);
			if (match) {
				const item = record(
					manifestPath,
					"go",
					match[1] ?? "",
					`v${match[2] ?? ""}`,
				);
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
		return content.replace(
			new RegExp(
				`(${dependency.packageName.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\s+)v?\\d+\\.\\d+\\.\\d+`,
			),
			`$1${version.replace(/^v/, "v")}`,
		);
	}
}

export const adapters: Adapter[] = [
	new PackageJsonAdapter(),
	new TomlAdapter("pypi", "pyproject.toml"),
	new GoModAdapter(),
	new TomlAdapter("crates", "Cargo.toml"),
];
