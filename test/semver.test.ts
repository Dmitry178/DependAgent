import { describe, expect, it } from "vitest";
import {
	classifyUpdate,
	constraintKind,
	preservePrefix,
} from "../src/semver.js";

describe("version rules", () => {
	it("classifies same-major updates as minor", () => {
		expect(classifyUpdate("1.2.0", "1.4.5")).toBe("minor");
	});
	it("classifies major updates", () => {
		expect(classifyUpdate("^1.2.0", "2.0.0")).toBe("major");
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
});
