"use client";

import { useCallback, useEffect, useState } from "react";
import { deleteRecent, listRecent, type RecentItem } from "@/lib/storage";
import type { ToolId } from "@/site/tools";

/** Lists a tool's saved items from IndexedDB and keeps the list fresh. */
export function useRecent<T>(tool: ToolId) {
	const [items, setItems] = useState<RecentItem<T>[]>([]);
	const [loaded, setLoaded] = useState(false);

	const refresh = useCallback(async () => {
		try {
			setItems(await listRecent<T>(tool));
		} catch {
			setItems([]);
		} finally {
			setLoaded(true);
		}
	}, [tool]);

	useEffect(() => {
		void refresh();
	}, [refresh]);

	const remove = useCallback(
		async (id: string) => {
			await deleteRecent(id);
			await refresh();
		},
		[refresh],
	);

	return { items, loaded, refresh, remove };
}
