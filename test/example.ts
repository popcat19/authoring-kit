// Purpose: Run a small project provider against a single KDL file.
import type { Provider } from "authoring-kit";
import { diagnostic } from "authoring-kit/diagnostics";
import { serve } from "authoring-kit/stdio";

const modes = ["bright", "dim"];
const provider: Provider = {
	accepts: (uri) => uri.endsWith("/lamps.kdl"),
	diagnose({ text, document }) {
		return document.nodes.flatMap((node) => {
			const mode = node.getPropertyEntry("mode");
			if (
				node.getName() !== "lamp" ||
				!mode ||
				modes.includes(String(mode.getValue()))
			)
				return [];
			return [diagnostic(text, mode.value, "Expected bright or dim")];
		});
	},
	complete(_, cursor) {
		if (
			cursor.node.getName() !== "lamp" ||
			cursor.kind !== "value" ||
			cursor.property !== "mode"
		)
			return [];
		return modes
			.filter((mode) => mode.startsWith(cursor.prefix))
			.map((label) => ({ label, insertText: JSON.stringify(label) }));
	},
};
serve(provider);
