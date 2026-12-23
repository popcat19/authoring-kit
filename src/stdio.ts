// Purpose: Connect a project provider to synchronized KDL buffers over stdio.
import {
	createConnection,
	TextDocumentSyncKind,
	TextDocuments,
} from "vscode-languageserver/node.js";
import { TextDocument } from "vscode-languageserver-textdocument";
import { diagnostics } from "./diagnostics";
import type { Provider } from "./provider";
import { cursorAt } from "./source";

export function serve(provider: Provider) {
	const connection = createConnection();
	const documents = new TextDocuments(TextDocument);
	const accepts = (uri: string) => provider.accepts?.(uri) ?? true;
	connection.onInitialize(() => ({
		capabilities: {
			textDocumentSync: TextDocumentSyncKind.Incremental,
			completionProvider: { triggerCharacters: ["=", '"'] },
		},
	}));
	documents.onDidChangeContent(({ document }) => {
		const { uri, version } = document;
		if (!accepts(uri)) return;
		const issues = diagnostics(
			document.getText(),
			(source) => provider.diagnose(source),
			uri,
		);
		void connection.sendDiagnostics({ uri, version, diagnostics: issues });
	});
	documents.onDidClose(({ document: { uri } }) => {
		if (accepts(uri)) void connection.sendDiagnostics({ uri, diagnostics: [] });
	});
	connection.onCompletion(({ textDocument: { uri }, position }) => {
		const buffer = documents.get(uri);
		if (!buffer || !accepts(uri)) return [];
		const text = buffer.getText();
		const hit = cursorAt(text, buffer.offsetAt(position));
		if (!hit || hit.cursor.range.start.line !== hit.cursor.range.end.line)
			return [];
		return provider
			.complete({ uri, text, document: hit.document }, hit.cursor)
			.map(({ label, detail, insertText }) => ({
				label,
				detail,
				textEdit: { range: hit.cursor.range, newText: insertText ?? label },
			}));
	});
	documents.listen(connection);
	connection.listen();
}
