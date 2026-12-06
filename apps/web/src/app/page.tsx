import type { Metadata } from "next";
import { Header } from "@/components/header";
import { Footer } from "@/components/footer";
import { Hero } from "@/components/landing/hero";
import { ToolCards } from "@/components/landing/tool-cards";
import { OpenSource, PrivacyStrip } from "@/components/landing/privacy-strip";
import { SITE_URL } from "@/site/brand";

export const metadata: Metadata = {
	alternates: {
		canonical: SITE_URL,
	},
};

export default function Home() {
	return (
		<div>
			<Header />
			<Hero />
			<ToolCards />
			<PrivacyStrip />
			<OpenSource />
			<Footer />
		</div>
	);
}
