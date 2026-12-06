import { Spinner } from "@/components/ui/spinner";

/** Placeholder shown while a client-only tool bundle loads. */
export function ToolLoading({ label = "Loading tool…" }: { label?: string }) {
	return (
		<div className="text-muted-foreground flex min-h-[50vh] items-center justify-center gap-2 text-sm">
			<Spinner />
			{label}
		</div>
	);
}
