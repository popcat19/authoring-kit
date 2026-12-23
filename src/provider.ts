// Purpose: Define the boundary between KDL editing and project rules.
import type { Document, Node } from "@bgotink/kdl";
import type { Diagnostic, Range } from "vscode-languageserver";

export type { Diagnostic, Position, Range } from "vscode-languageserver";

export interface Source {
	uri: string;
	text: string;
	document: Document;
}

export interface Cursor {
	parents: Node[];
	node: Node;
	kind: "node" | "entry" | "value";
	property: string | null;
	prefix: string;
	range: Range;
}

export interface Suggestion {
	label: string;
	insertText?: string;
	detail?: string;
}

export interface Provider {
	accepts?(uri: string): boolean;
	diagnose(source: Source): Diagnostic[];
	complete(source: Source, cursor: Cursor): Suggestion[];
}
