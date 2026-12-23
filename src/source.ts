// Purpose: Locate KDL tokens at a UTF-16 cursor, including unfinished input.
import {
	type Document,
	getLocation,
	InvalidKdlError,
	type Node,
	parse,
} from "@bgotink/kdl";
import { TextDocument } from "vscode-languageserver-textdocument";
import type { Cursor } from "./provider";

export function positionAt(text: string, offset: number) {
	return TextDocument.create("", "kdl", 0, text).positionAt(offset);
}

function locate(
	document: Document,
	text: string,
	offset: number,
	inserted: number,
	parents: Node[] = [],
): Cursor | undefined {
	for (const node of document.nodes) {
		const bounds = getLocation(node);
		if (!bounds || offset < bounds.start.offset || offset > bounds.end.offset)
			continue;
		const token = (
			element: Parameters<typeof getLocation>[0],
			kind: Cursor["kind"],
			property: string | null = null,
		): Cursor | undefined => {
			const location = getLocation(element);
			if (
				!location ||
				location.start.offset > offset ||
				location.end.offset < offset + inserted
			)
				return;
			const start = location.start.offset;
			const end = location.end.offset - inserted;
			const prefix = text
				.slice(start, offset)
				.replace(/^#*"/, "")
				.replace(/"#*$/, "");
			return {
				node,
				parents,
				kind,
				property,
				prefix,
				range: { start: positionAt(text, start), end: positionAt(text, end) },
			};
		};
		const name = token(node.name, "node");
		if (name) return name;
		for (const entry of node.entries) {
			const key = entry.name && token(entry.name, "entry", entry.getName());
			if (key) return key;
			const value = token(
				entry.value,
				entry.name ? "value" : "entry",
				entry.getName(),
			);
			if (value) return value;
		}
		if (node.children)
			return locate(node.children, text, offset, inserted, [...parents, node]);
	}
}

export function cursorAt(
	text: string,
	offset: number,
): { document: Document; cursor: Cursor } | undefined {
	if (offset < 0 || offset > text.length) return;
	const before = text.slice(0, offset);
	const after = text.slice(offset);
	// Ask the parser about the original token first. Empty strings fill blank slots
	// without inventing identifiers, and a single quote closes a partial string.
	function attempt(patch: string, tail: string) {
		try {
			const document = parse(before + patch + tail, { storeLocations: true });
			const cursor = locate(document, text, offset, patch.length);
			if (cursor) return { document, cursor };
		} catch (error) {
			if (!(error instanceof InvalidKdlError)) throw error;
		}
	}
	// Never drop a broken suffix: doing so could leave half a token after the edit.
	for (let depth = 0; depth <= 4; depth++) {
		const tail = depth === 0 ? after : `${after}\n${"}".repeat(depth)}`;
		for (const patch of ["", '""', '"']) {
			const hit = attempt(patch, tail);
			if (hit) return hit;
		}
	}
}
