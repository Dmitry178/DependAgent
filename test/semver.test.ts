import { describe, expect, it } from "vitest";
import {
	classifyUpdate,
	constraintKind,
	preservePrefix,
	selectMajorVersion,
	selectVersionForStrategy,
} from "../src/semver.js";

describe("version rules", () => {
	it("classifies same-major updates as minor", () => {
		expect(classifyUpdate("1.2.0", "1.4.5")).toBe("minor");
	});
	it("classifies major updates", () => {
		expect(classifyUpdate("^1.2.0", "2.0.0")).toBe("major");
	});
	it("treats Go zero-major minor-line changes as major-risk updates", () => {
		expect(classifyUpdate("v0.38.0", "v0.59.0", "go")).toBe("major");
		expect(classifyUpdate("v0.38.0", "v0.38.5", "go")).toBe("minor");
	});
	it("preserves prefixes", () => {
		expect(preservePrefix("^1.2.0", "1.4.5")).toBe("^1.4.5");
		expect(preservePrefix("v1.2.0", "1.3.0")).toBe("v1.3.0");
		expect(preservePrefix(">=1.2.0,<2.0.0", "1.4.5")).toBe(">=1.4.5,<2.0.0");
	});
	it("detects pinned constraints", () => {
		expect(constraintKind("1.2.3", "npm")).toBe("pinned");
		expect(constraintKind("==1.2.3", "pypi")).toBe("pinned");
	});
	it("selects the latest version from the next major line", () => {
		expect(
			selectMajorVersion(
				"^5.0.0",
				"7.2.1",
				["6.0.0", "6.19.0", "7.2.1"],
				"next",
			),
		).toEqual({ version: "6.19.0", path: "stepped" });
	});
	it("selects the latest version for a direct major update", () => {
		expect(
			selectMajorVersion("^5.0.0", "7.2.1", ["6.19.0", "7.2.1"], "latest"),
		).toEqual({ version: "7.2.1", path: "direct" });
	});
	it("steps Go zero-major modules by their minor version line", () => {
		expect(
			selectMajorVersion(
				"v0.38.0",
				"v0.59.0",
				["v0.38.0", "v0.39.4", "v0.59.0"],
				"next",
				"go",
			),
		).toEqual({ version: "v0.39.4", path: "stepped" });
	});
	it("selects the latest version within the current major", () => {
		expect(
			selectVersionForStrategy(
				"6.0.3",
				"7.0.2",
				["6.0.3", "6.9.0", "7.0.2"],
				"current-major",
			),
		).toEqual({ version: "6.9.0", path: "direct" });
	});
	it("selects an explicit target major", () => {
		expect(
			selectVersionForStrategy(
				"5.9.3",
				"7.0.2",
				["5.9.3", "6.9.0", "7.0.2"],
				"target-major",
				6,
			),
		).toEqual({ version: "6.9.0", path: "stepped" });
	});
	it("does not select prereleases for a target strategy", () => {
		expect(
			selectVersionForStrategy(
				"6.0.3",
				"7.0.2",
				["6.9.0", "6.10.0-beta.1", "7.0.2"],
				"current-major",
			),
		).toEqual({ version: "6.9.0", path: "direct" });
	});
});
