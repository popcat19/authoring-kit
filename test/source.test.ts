// Purpose: Exercise KDL editing positions and error recovery.
import { expect, test } from "bun:test";
import { diagnostic, diagnostics } from "authoring-kit/diagnostics";
import { cursorAt, positionAt } from "authoring-kit/source";

test("unfinished nested property keeps its parent and includes the opening quote", () => {
	const text = 'section one {\r\n item "😀" mode="br';
	const hit = cursorAt(text, text.length);
	expect(hit?.cursor.parents[0].getArgument(0)).toBe("one");
	expect(hit?.cursor.node.getName()).toBe("item");
	expect(hit?.cursor).toMatchObject({
		kind: "value",
		property: "mode",
		prefix: "br",
		range: {
			start: { line: 1, character: 16 },
			end: { line: 1, character: 19 },
		},
	});
});

test("UTF-16 positions and diagnostics use offsets, not parser columns", () => {
	const text = "a\r\nb 😀 key=bad";
	expect(positionAt(text, text.indexOf("bad"))).toEqual({
		line: 1,
		character: 9,
	});
	const issues = diagnostics(text, ({ document }) => [
		diagnostic(text, document.nodes[1].entries[1].value, "invalid"),
	]);
	expect(issues).toEqual([
		{
			severity: 1,
			message: "invalid",
			range: {
				start: { line: 1, character: 9 },
				end: { line: 1, character: 12 },
			},
		},
	]);
});

test("an empty value retains following nodes; closing quotes stay in the edit", () => {
	const text = "item mode=\nnext two";
	const hit = cursorAt(text, 10);
	expect(hit?.document.nodes[1].getName()).toBe("next");
	expect(hit?.cursor).toMatchObject({
		kind: "value",
		property: "mode",
		prefix: "",
		range: {
			start: { line: 0, character: 10 },
			end: { line: 0, character: 10 },
		},
	});
	const quoted = 'item mode="brilliant"';
	for (const offset of [11, 13, 20, 21]) {
		expect(cursorAt(quoted, offset)?.cursor.range).toEqual({
			start: { line: 0, character: 10 },
			end: { line: 0, character: 21 },
		});
	}
});

test("repairing an open block preserves the rest of a token and its siblings", () => {
	for (const token of ['"bright"', "bright"]) {
		const text = `section {\n lamp mode=${token}\n lamp mode=dim`;
		const hit = cursorAt(text, text.indexOf("ight"));
		if (!hit) throw new Error("Expected a completion");
		const { start, end } = hit.cursor.range;
		const line = text.split("\n")[1];
		expect(
			[
				line.slice(0, start.character),
				'"bright"',
				line.slice(end.character),
			].join(""),
		).toBe(' lamp mode="bright"');
		expect(hit.cursor.parents[0].children?.nodes).toHaveLength(2);
	}
	const broken = 'lamp mode="bright"\nother =';
	expect(cursorAt(broken, broken.indexOf("ight"))).toBeUndefined();
});

test("distinguish keys, arguments, blank slots and ignored text", () => {
	for (const [text, kind, prefix] of [
		["", "node", ""],
		["s { t { it", "node", "it"],
		["a ", "entry", ""],
		["a foo", "entry", "foo"],
		["a x=foo", "value", "foo"],
	]) {
		expect(cursorAt(text, text.length)?.cursor).toMatchObject({ kind, prefix });
	}
	expect(cursorAt("a mode=on", 4)?.cursor).toMatchObject({
		kind: "entry",
		property: "mode",
		prefix: "mo",
	});
	for (const text of ["a // text", "a /- off", "a /* text */"])
		expect(cursorAt(text, text.length - 1)).toBeUndefined();
});

test("every prefix of a Unicode document keeps ranges inside the buffer", () => {
	const input = 'a {\r\n b "😀" key="é"; c #true\n}\n// text';
	for (let i = 0; i <= input.length; i++) {
		const text = input.slice(0, i);
		const range = cursorAt(text, i)?.cursor.range;
		if (range) expect(range.end).toEqual(positionAt(text, i));
		for (const issue of diagnostics(text, () => []))
			expect(issue.range.end.line).toBeLessThanOrEqual(
				positionAt(text, i).line,
			);
	}
});

test("syntax errors preempt domain checks and clear on repair", () => {
	expect(
		diagnostics("item mode=", () => {
			throw Error("unreachable");
		}),
	).not.toHaveLength(0);
	expect(diagnostics("item mode=bright", () => [])).toEqual([]);
});
