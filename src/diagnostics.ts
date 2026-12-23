// Purpose: Report KDL syntax and project errors using UTF-16 editor ranges.
import {
	type Document,
	getLocation,
	InvalidKdlError,
	parse,
} from "@bgotink/kdl";
import type { Diagnostic, Provider } from "./provider";
import { positionAt } from "./source";

function issue(
	text: string,
	message: string,
	start: number,
	end: number,
): Diagnostic {
	return {
		message,
		severity: 1,
		range: { start: positionAt(text, start), end: positionAt(text, end) },
	};
}

export function diagnostic(
	text: string,
	element: Parameters<typeof getLocation>[0] | undefined,
	message: string,
): Diagnostic {
	const location = element && getLocation(element);
	return issue(
		text,
		message,
		location?.start.offset ?? 0,
		location?.end.offset ?? 0,
	);
}

export function diagnostics(
	text: string,
	diagnose: Provider["diagnose"],
	uri = "",
): Diagnostic[] {
	let document: Document;
	try {
		document = parse(text, { storeLocations: true });
	} catch (error) {
		if (!(error instanceof InvalidKdlError)) throw error;
		return Array.from(error.flat(), (part) => {
			const start = part.start?.offset ?? 0;
			return issue(text, part.message, start, part.end?.offset ?? start);
		});
	}
	return diagnose({ uri, text, document });
}
