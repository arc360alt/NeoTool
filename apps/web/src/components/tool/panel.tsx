import { cn } from "@/utils/ui";

/** A bordered card used to group controls in tool pages. */
export function Panel({
	title,
	actions,
	children,
	className,
	contentClassName,
}: {
	title?: React.ReactNode;
	actions?: React.ReactNode;
	children: React.ReactNode;
	className?: string;
	contentClassName?: string;
}) {
	return (
		<section className={cn("bg-card flex flex-col rounded-xl border", className)}>
			{(title || actions) && (
				<div className="flex min-h-11 items-center justify-between gap-2 border-b px-4 py-2">
					{title && <h2 className="text-sm font-semibold">{title}</h2>}
					{actions && <div className="flex items-center gap-1.5">{actions}</div>}
				</div>
			)}
			<div className={cn("flex flex-col gap-4 p-4", contentClassName)}>{children}</div>
		</section>
	);
}

export function Field({
	label,
	children,
	className,
	hint,
}: {
	label: string;
	children: React.ReactNode;
	className?: string;
	hint?: React.ReactNode;
}) {
	return (
		<div className={cn("flex flex-col gap-1.5", className)}>
			<span className="text-muted-foreground text-xs font-medium">{label}</span>
			{children}
			{hint && <span className="text-muted-foreground text-xs">{hint}</span>}
		</div>
	);
}
