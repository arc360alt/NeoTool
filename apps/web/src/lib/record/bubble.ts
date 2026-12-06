/** Webcam bubble geometry for picture-in-picture recordings. */

export type BubbleShape = "circle" | "rounded";

export type Bubble = {
	/** Centre, as a fraction of the canvas width/height. */
	x: number;
	y: number;
	/** Diameter as a fraction of the canvas's shorter side. */
	size: number;
	shape: BubbleShape;
	mirror: boolean;
};

export const DEFAULT_BUBBLE: Bubble = { x: 0.86, y: 0.8, size: 0.28, shape: "circle", mirror: true };

export function bubbleRect(bubble: Bubble, width: number, height: number) {
	const d = bubble.size * Math.min(width, height);
	return { x: bubble.x * width - d / 2, y: bubble.y * height - d / 2, size: d };
}

/** Keeps the bubble fully inside the frame and within sane sizes. */
export function clampBubble(bubble: Bubble, width: number, height: number): Bubble {
	const size = Math.min(0.9, Math.max(0.08, bubble.size));
	const d = size * Math.min(width, height);
	const hx = d / 2 / width;
	const hy = d / 2 / height;
	return {
		...bubble,
		size,
		x: Math.min(1 - hx, Math.max(hx, bubble.x)),
		y: Math.min(1 - hy, Math.max(hy, bubble.y)),
	};
}

/** Source crop that fills a square from a video frame (object-fit: cover). */
export function coverCrop(srcW: number, srcH: number) {
	const side = Math.min(srcW, srcH);
	return { sx: (srcW - side) / 2, sy: (srcH - side) / 2, side };
}
