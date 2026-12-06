import { promises as fs } from "node:fs";
import path from "node:path";
import type { OperationResult } from "./types.js";

function logName(command: string): string {
	return `${new Date().toISOString().replaceAll(":", "-")}-${command}.log`;
}

export async function writeDiagnosticsLog(
	projectPath: string,
	command: string,
	result: OperationResult,
): Promise<string | undefined> {
	const verification = result.verification;
	if (!result.warnings.length && verification?.success !== false)
		return undefined;

	const directory = path.join(projectPath, ".depagent", "logs");
	await fs.mkdir(directory, { recursive: true });
	const baseName = logName(command);
	let filePath = path.join(directory, baseName);
	for (let suffix = 1; ; suffix += 1) {
		try {
			await fs.writeFile(filePath, formatLog(result), {
				flag: "wx",
				mode: 0o600,
			});
			return filePath;
		} catch (error) {
			if ((error as NodeJS.ErrnoException).code !== "EEXIST") throw error;
			filePath = path.join(directory, `${baseName.slice(0, -4)}-${suffix}.log`);
		}
	}
}

function formatLog(result: OperationResult): string {
	const lines = [
		"DepAgent diagnostics",
		`Project: ${result.projectPath}`,
		`Generated: ${new Date().toISOString()}`,
		"",
	];
	if (result.warnings.length) {
		lines.push("Warnings and errors:");
		lines.push(...result.warnings.map((warning) => `- ${warning}`));
	}
	const verification = result.verification;
	if (verification && !verification.success) {
		lines.push("", "Verification failure:");
		lines.push(`Command: ${verification.command}`);
		if (verification.packageName)
			lines.push(`Package: ${verification.packageName}`);
		if (verification.manifestPath)
			lines.push(`Manifest: ${verification.manifestPath}`);
		lines.push(`Exit code: ${verification.exitCode ?? "unknown"}`);
		if (verification.stdout) lines.push("", "stdout:", verification.stdout);
		if (verification.stderr) lines.push("", "stderr:", verification.stderr);
	}
	return `${lines.join("\n")}\n`;
}
