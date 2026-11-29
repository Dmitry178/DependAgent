import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";
import { DependAgent } from "./engine.js";
import { PACKAGE_VERSION } from "./version.js";

const input = {
	projectPath: z.string().optional(),
	manifestPaths: z.array(z.string()).optional(),
	packages: z.array(z.string()).optional(),
	syncLockfile: z.boolean().optional(),
	refreshCache: z.boolean().optional(),
};

export async function startMcpServer(): Promise<void> {
	const server = new McpServer({
		name: "dependagent",
		version: PACKAGE_VERSION,
	});
	server.tool(
		"check_dependencies",
		"Recursively scan a project for outdated JavaScript, Python, Go, and Rust dependencies. Results are grouped by manifest path and divided into minor, major, and pinned updates. This tool never changes files.",
		{
			projectPath: z.string().optional(),
			maxDepth: z.number().optional(),
			ignorePatterns: z.array(z.string()).optional(),
			manifestPaths: z.array(z.string()).optional(),
			refreshCache: z.boolean().optional(),
		},
		async (args) => ({
			content: [
				{
					type: "text",
					text: JSON.stringify(
						await new DependAgent().check({
							...args,
							noCache: args.refreshCache,
						}),
						null,
						2,
					),
				},
			],
		}),
	);
	server.tool(
		"update_minor_dependencies",
		"Update non-pinned dependencies within their current major version. Manifest formatting is preserved. Optionally synchronize lockfiles; failures are returned as warnings.",
		input,
		async (args) => ({
			content: [
				{
					type: "text",
					text: JSON.stringify(
						await new DependAgent().update({
							...args,
							allowMajor: false,
							noCache: args.refreshCache,
						}),
						null,
						2,
					),
				},
			],
		}),
	);
	server.tool(
		"update_major_dependencies",
		"Explicitly update non-pinned dependencies across major versions. This may introduce breaking changes. Use manifestPaths or packages for controlled monorepository updates and review the returned warnings.",
		input,
		async (args) => ({
			content: [
				{
					type: "text",
					text: JSON.stringify(
						await new DependAgent().update({
							...args,
							allowMajor: true,
							noCache: args.refreshCache,
						}),
						null,
						2,
					),
				},
			],
		}),
	);
	await server.connect(new StdioServerTransport());
}
