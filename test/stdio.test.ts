// Purpose: Exercise a real Bun language server over framed stdio.
import { expect, test } from "bun:test";
import { spawn } from "node:child_process";
import { once } from "node:events";
import {
	type CompletionItem,
	createProtocolConnection,
	type InitializeResult,
	type PublishDiagnosticsParams,
} from "vscode-languageserver/node.js";

test("initialize, edit, complete, recover, close and shut down", async () => {
	const child = spawn(
		process.execPath,
		[`${import.meta.dir}/example.ts`, "--stdio"],
		{ stdio: ["pipe", "pipe", "inherit"], timeout: 4000 },
	);
	const exited = once(child, "exit");
	const client = createProtocolConnection(child.stdout, child.stdin);
	const reports: PublishDiagnosticsParams[] = [];
	client.onNotification(
		"textDocument/publishDiagnostics",
		(report: PublishDiagnosticsParams) => {
			reports.push(report);
		},
	);
	client.listen();
	try {
		const init = await client.sendRequest<InitializeResult>("initialize", {
			processId: null,
			rootUri: null,
			capabilities: {},
		});
		expect(init.capabilities.textDocumentSync).toBe(2);
		await client.sendNotification("initialized", {});
		const uri = "file:///lamps.kdl";
		const prefix = 'lamp "😀" mode=';
		const at = (character: number) => ({ line: 0, character });
		const complete = (character: number, target = uri) =>
			client.sendRequest<CompletionItem[]>("textDocument/completion", {
				textDocument: { uri: target },
				position: at(character),
			});
		const change = (version: number, contentChanges: unknown[]) =>
			client.sendNotification("textDocument/didChange", {
				textDocument: { uri, version },
				contentChanges,
			});
		for (const target of ["file:///other.kdl", uri]) {
			await client.sendNotification("textDocument/didOpen", {
				textDocument: {
					uri: target,
					languageId: "kdl",
					version: 1,
					text: `${prefix}bad`,
				},
			});
		}
		expect(await complete(prefix.length, "file:///other.kdl")).toEqual([]);
		expect(reports).toHaveLength(1);
		const start = at(prefix.length);
		expect(reports[0]).toMatchObject({
			uri,
			version: 1,
			diagnostics: [
				{
					message: "Expected bright or dim",
					range: { start, end: at(prefix.length + 3) },
				},
			],
		});
		await change(2, [
			{ range: { start, end: at(prefix.length + 3) }, text: "" },
			{ range: { start, end: start }, text: '"br' },
		]);
		const items = await complete(prefix.length + 3);
		expect(items).toEqual([
			{
				label: "bright",
				textEdit: {
					range: { start, end: at(prefix.length + 3) },
					newText: '"bright"',
				},
			},
		]);
		expect(reports[1].diagnostics.length).toBeGreaterThan(0);
		const edit = items[0].textEdit;
		if (!edit || !("range" in edit)) throw new Error("Expected a replacement");
		await change(3, [{ range: edit.range, text: edit.newText }]);
		await complete(prefix.length);
		expect(reports[2]).toEqual({ uri, version: 3, diagnostics: [] });
		await change(4, [{ text: `${prefix}dim` }]);
		await complete(prefix.length);
		expect(reports[3]).toEqual({ uri, version: 4, diagnostics: [] });
		await client.sendNotification("textDocument/didClose", {
			textDocument: { uri },
		});
		expect(await complete(prefix.length)).toEqual([]);
		expect(reports[4]).toEqual({ uri, diagnostics: [] });
		expect(await client.sendRequest("shutdown")).toBeNull();
		await client.sendNotification("exit");
		expect((await exited)[0]).toBe(0);
	} finally {
		client.dispose();
		if (child.exitCode === null) child.kill();
	}
});
