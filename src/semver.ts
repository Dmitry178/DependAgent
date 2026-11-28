import semver from "semver";
import type { ConstraintKind, UpdateKind } from "./types.js";

export function extractVersion(value: string): string | null {
	const match = value.match(/(\d+)\.(\d+)\.(\d+(?:[-+][0-9A-Za-z.-]+)?)/);
	return match?.[1] && match[2] && match[3]
		? `${match[1]}.${match[2]}.${match[3]}`
		: null;
}

export function constraintKind(
	value: string,
	ecosystem: string,
): ConstraintKind {
	const trimmed = value.trim();
	if (/^(?:\^|~|>=|>|<=|<|==|=|v|\*|\^)/.test(trimmed)) {
		return trimmed.startsWith("==") ||
			(trimmed.startsWith("=") && !trimmed.startsWith("=>"))
			? "pinned"
			: "range";
	}
	if (ecosystem === "go" && trimmed.startsWith("v")) return "range";
	return extractVersion(trimmed) === trimmed ? "pinned" : "range";
}

export function classifyUpdate(
	current: string,
	latest: string,
): UpdateKind | null {
	const currentVersion = extractVersion(current);
	const latestVersion = extractVersion(latest);
	if (
		!currentVersion ||
		!latestVersion ||
		!semver.valid(currentVersion) ||
		!semver.valid(latestVersion)
	)
		return null;
	if (!semver.gt(latestVersion, currentVersion)) return null;
	return semver.major(latestVersion) === semver.major(currentVersion)
		? "minor"
		: "major";
}

export function preservePrefix(current: string, latest: string): string {
	const version = extractVersion(latest) ?? latest;
	const match = current.match(/^\s*([~^<>=!v]*)/);
	return `${match?.[1] ?? ""}${version}`;
}
