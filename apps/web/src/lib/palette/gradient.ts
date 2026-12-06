/** CSS gradient builder. */
export type GradientStop = { id: string; color: string; position: number };

export type Gradient = {
	type: "linear" | "radial";
	angle: number;
	stops: GradientStop[];
};

export function gradientCss(gradient: Gradient): string {
	const stops = [...gradient.stops]
		.sort((a, b) => a.position - b.position)
		.map((stop) => `${stop.color} ${Math.round(stop.position)}%`)
		.join(", ");
	return gradient.type === "linear"
		? `linear-gradient(${Math.round(gradient.angle)}deg, ${stops})`
		: `radial-gradient(circle at center, ${stops})`;
}
