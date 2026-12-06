import { toast } from "sonner";

export async function copyText(text: string, label = "Copied") {
	try {
		await navigator.clipboard.writeText(text);
		toast.success(label, { description: text.length < 60 ? text : undefined });
	} catch {
		toast.error("Couldn't copy to the clipboard");
	}
}
