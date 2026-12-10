import { describe, expect, it } from "vitest";
import { exitCodeForResult, machineReadableResult } from "../src/output.js";
import type { OperationResult } from "../src/types.js";

function result(overrides: Partial<OperationResult> = {}): OperationResult {
	return {
		projectPath: "/tmp/project",
		discoveredManifests: 1,
		manifests: [
			{
				path: "package.json",
				ecosystem: "npm",
				minor: [
					{
						manifestPath: "package.json",
						ecosystem: "npm",
						packageName: "zeta",
						currentRange: "^1.0.0",
						currentVersion: "1.0.0",
						constraintKind: "range",
						latestVersion: "1.1.0",
						kind: "minor",
					},
				],
				major: [],
				pinned: [],
			},
		],
		changes: [],
		warnings: ["registry unavailable"],
		...overrides,
	};
}

describe("machine-readable output", () => {
	it("returns a stable envelope with sorted updates and diagnostics", () => {
		const output = machineReadableResult("check", result(), 3);

		expect(output).toMatchObject({
			schemaVersion: 1,
			command: "check",
			status: "updates-available",
			exitCode: 3,
			projectPath: "/tmp/project",
			summary: {
				manifests: 1,
				dependencies: 1,
				updates: 1,
				majorUpdates: 0,
				warnings: 1,
				errors: 0,
			},
		});
		expect(output.updates[0]).toMatchObject({
			packageName: "zeta",
			category: "minor",
		});
		expect(output.diagnostics).toEqual([
			{
				code: "OPERATION_WARNING",
				severity: "warning",
				message: "registry unavailable",
			},
		]);
		expect(output.skippedDockerUpdates).toEqual([]);
	});

	it("reports verification failures without losing rollback details", () => {
		const output = machineReadableResult(
			"update",
			result({
				manifests: [],
				verification: {
					command: "npm test",
					success: false,
					exitCode: 1,
					rolledBack: true,
					snapshotPath: ".depagent/snapshots/1",
				},
			}),
			0,
		);

		expect(output.status).toBe("verification-failed");
		expect(
			exitCodeForResult(
				"update",
				result({
					manifests: [],
					verification: output.verification,
				}),
			),
		).toBe(4);
		expect(output.verification?.rolledBack).toBe(true);
		expect(output.verification?.snapshotPath).toBe(".depagent/snapshots/1");
	});

	it("keeps the existing check exit code semantics", () => {
		expect(exitCodeForResult("check", result())).toBe(3);
		expect(exitCodeForResult("check", result({ discoveredManifests: 0 }))).toBe(
			2,
		);
		expect(exitCodeForResult("update", result())).toBe(0);
	});
});
