import type { Metadata } from "next";
import { ToolPage } from "@/app/base-page";
import { pageMetadata } from "@/app/metadata";
import { RecordLoader } from "@/components/record/loader";

export const metadata: Metadata = pageMetadata({
	title: "Recorder",
	description:
		"Record your screen, a window or a tab with a webcam bubble and microphone, right in your browser. Trim, download or convert. Nothing is uploaded.",
	path: "/record",
});

export default function RecordPage() {
	return (
		<ToolPage
			title="Recorder"
			description="Record your screen, webcam and microphone. Recordings stay on your device."
		>
			<RecordLoader />
		</ToolPage>
	);
}
