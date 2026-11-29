import { classifyUpdate, preservePrefix } from "./semver.js";
import type {
	DependencyRecord,
	ManifestReport,
	PlannedChange,
	UpdateRecord,
} from "./types.js";

export interface LatestDependency {
	dependency: DependencyRecord;
	latestVersion: string;
}

export interface ManifestUpdatePlan {
	report: ManifestReport;
	changes: PlannedChange[];
}

export function planManifestUpdates(
	manifestPath: string,
	ecosystem: ManifestReport["ecosystem"],
	items: LatestDependency[],
): ManifestUpdatePlan {
	const report: ManifestReport = {
		path: manifestPath,
		ecosystem,
		minor: [],
		major: [],
		pinned: [],
	};
	const changes: PlannedChange[] = [];

	for (const item of items) {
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
		changes.push({
			update,
			nextRange: preservePrefix(
				item.dependency.currentRange,
				item.latestVersion,
			),
		});
	}

	return { report, changes };
}
