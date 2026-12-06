import type { MetadataRoute } from "next";
import { SITE_URL } from "@/site/brand";
import { TOOLS } from "@/site/tools";

export default function sitemap(): MetadataRoute.Sitemap {
	return ["", ...TOOLS.map((tool) => tool.href), "/privacy"].map((route) => ({
		url: `${SITE_URL}${route}`,
		lastModified: new Date(),
	}));
}
