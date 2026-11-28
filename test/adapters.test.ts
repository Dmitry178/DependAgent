import { describe, expect, it } from "vitest";
import { adapters } from "../src/adapters.js";

describe("ecosystem adapters", () => {
	it("parses npm dependency sections and preserves the range prefix", () => {
		const adapter = adapters.find((item) => item.ecosystem === "npm");
		expect(adapter).toBeDefined();
		const source = JSON.stringify(
			{ dependencies: { alpha: "^1.2.0" }, devDependencies: { beta: "2.0.0" } },
			null,
			2,
		);
		const dependencies = adapter?.parse(source, "package.json") ?? [];
		expect(dependencies.map((item) => item.packageName)).toEqual([
			"alpha",
			"beta",
		]);
		expect(dependencies[0]?.constraintKind).toBe("range");
		expect(dependencies[1]?.constraintKind).toBe("pinned");
		const alpha = dependencies[0];
		expect(alpha).toBeDefined();
		if (adapter && alpha) {
			expect(adapter.replace(source, alpha, "^1.4.0")).toContain(
				'"alpha": "^1.4.0"',
			);
		}
	});

	it("parses Python Poetry dependencies", () => {
		const adapter = adapters.find((item) => item.ecosystem === "pypi");
		const source =
			'[tool.poetry.dependencies]\nrequests = "^2.30.0"\npython = ">=3.11"\n';
		const dependencies = adapter?.parse(source, "pyproject.toml") ?? [];
		expect(dependencies).toHaveLength(1);
		expect(dependencies[0]?.packageName).toBe("requests");
	});

	it("parses Go module requirements", () => {
		const adapter = adapters.find((item) => item.ecosystem === "go");
		const dependencies =
			adapter?.parse("require example.com/alpha v1.2.3\n", "go.mod") ?? [];
		expect(dependencies[0]?.packageName).toBe("example.com/alpha");
		expect(dependencies[0]?.currentVersion).toBe("1.2.3");
	});

	it("parses Cargo dependency versions", () => {
		const adapter = adapters.find((item) => item.ecosystem === "crates");
		const dependencies =
			adapter?.parse('[dependencies]\nserde = "1.0.0"\n', "Cargo.toml") ?? [];
		expect(dependencies[0]?.packageName).toBe("serde");
		expect(dependencies[0]?.constraintKind).toBe("pinned");
	});
});
