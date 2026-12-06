import { describe, expect, test } from "bun:test";
import {
	formatHsl,
	formatOklch,
	hexToHsl,
	hexToOklch,
	hexToRgb,
	hslToHex,
	normalizeHex,
	oklchToHex,
	paletteNames,
	rgbToHex,
} from "../color";
import { apcaContrast, contrastRatio, nearestPassingColor, wcagLevels } from "../contrast";
import { generatePalette, harmonyColors, HARMONY_OFFSETS, wrapHue } from "../harmony";
import { mulberry32 } from "../random";
import { SCALE_STEPS, tintsAndShades } from "../scale";
import { simulateCvd } from "../cvd";
import { gradientCss } from "../gradient";
import { decodePaletteHash, encodePaletteHash } from "../share";
import { parseAse, toAse, toCssVariables, toJson, toSvg, toTailwindConfig, toTailwindTheme } from "../export";
import { extractColors } from "../extract";

describe("colour conversions", () => {
	test("normalizeHex accepts many inputs", () => {
		expect(normalizeHex("#FFF")).toBe("#ffffff");
		expect(normalizeHex("0ea5e9")).toBe("#0ea5e9");
		expect(normalizeHex("rgb(255 0 0)")).toBe("#ff0000");
		expect(normalizeHex("hsl(120 100% 50%)")).toBe("#00ff00");
		expect(normalizeHex("not a colour")).toBeNull();
	});

	test("rgb round-trips", () => {
		expect(hexToRgb("#0ea5e9")).toEqual({ r: 14, g: 165, b: 233 });
		expect(rgbToHex({ r: 14, g: 165, b: 233 })).toBe("#0ea5e9");
		expect(rgbToHex({ r: 300, g: -5, b: 127.6 })).toBe("#ff0080");
	});

	test("hsl round-trips", () => {
		for (const hex of ["#0ea5e9", "#f97316", "#22c55e", "#7c3aed"]) {
			expect(hslToHex(hexToHsl(hex))).toBe(hex);
		}
		expect(formatHsl("#ff0000")).toBe("hsl(0 100% 50%)");
	});

	test("oklch round-trips within sRGB", () => {
		for (const hex of ["#0ea5e9", "#f97316", "#22c55e", "#7c3aed", "#111111"]) {
			expect(oklchToHex(hexToOklch(hex))).toBe(hex);
		}
		expect(formatOklch("#ffffff")).toStartWith("oklch(100.0% 0.000");
	});

	test("oklchToHex clamps out-of-gamut colours", () => {
		const hex = oklchToHex({ l: 0.7, c: 0.4, h: 150 });
		expect(hex).toMatch(/^#[0-9a-f]{6}$/);
	});

	test("palette names are unique", () => {
		const names = paletteNames(["#0ea5e9", "#0284c7", "#ef4444", "#808080"]);
		expect(new Set(names).size).toBe(4);
		expect(names[2]).toBe("red");
		expect(names[3]).toBe("gray");
	});
});

describe("contrast", () => {
	test("WCAG ratio matches known values", () => {
		expect(contrastRatio("#000000", "#ffffff")).toBeCloseTo(21, 5);
		expect(contrastRatio("#ffffff", "#ffffff")).toBeCloseTo(1, 5);
		expect(contrastRatio("#777777", "#ffffff")).toBeCloseTo(4.48, 2);
		expect(contrastRatio("#ffffff", "#0ea5e9")).toBeCloseTo(contrastRatio("#0ea5e9", "#ffffff"), 10);
	});

	test("WCAG levels", () => {
		expect(wcagLevels(4.5)).toMatchObject({ aaNormal: true, aaaNormal: false, aaaLarge: true });
		expect(wcagLevels(3.2)).toMatchObject({ aaNormal: false, aaLarge: true, nonText: true });
		expect(wcagLevels(7.1).aaaNormal).toBe(true);
	});

	test("APCA matches the reference implementation", () => {
		expect(apcaContrast("#000000", "#ffffff")).toBeCloseTo(106.04, 1);
		expect(apcaContrast("#ffffff", "#000000")).toBeCloseTo(-107.88, 1);
		expect(apcaContrast("#888888", "#ffffff")).toBeCloseTo(63.06, 1);
		expect(apcaContrast("#ffffff", "#888888")).toBeCloseTo(-68.54, 1);
		expect(apcaContrast("#777777", "#777777")).toBe(0);
	});

	test("nearest passing colour passes and stays close", () => {
		const fg = "#7dd3fc";
		const bg = "#ffffff";
		const fixed = nearestPassingColor(fg, bg, 4.5);
		expect(fixed).not.toBeNull();
		expect(contrastRatio(fixed as string, bg)).toBeGreaterThanOrEqual(4.5);
		// Keeps the hue roughly.
		expect(Math.abs(hexToOklch(fixed as string).h - hexToOklch(fg).h)).toBeLessThan(15);
		expect(nearestPassingColor("#000000", "#ffffff", 4.5)).toBe("#000000");
	});
});

describe("harmonies", () => {
	const hueDiff = (a: string, b: string) => {
		const d = Math.abs(wrapHue(hexToOklch(a).h - hexToOklch(b).h));
		return Math.min(d, 360 - d);
	};

	test("each harmony starts with the base and has the right count", () => {
		for (const harmony of Object.keys(HARMONY_OFFSETS) as (keyof typeof HARMONY_OFFSETS)[]) {
			const colors = harmonyColors({ base: "#0ea5e9", harmony, count: 5, rng: mulberry32(1) });
			expect(colors).toHaveLength(5);
			expect(colors[0]).toBe("#0ea5e9");
			for (const c of colors) expect(c).toMatch(/^#[0-9a-f]{6}$/);
		}
	});

	test("complementary puts the second colour opposite", () => {
		const [base, comp] = harmonyColors({ base: "#0ea5e9", harmony: "complementary", count: 2, rng: mulberry32(2) });
		expect(hueDiff(base, comp)).toBeGreaterThan(165);
	});

	test("triadic spaces hues ~120° apart", () => {
		const [a, b, c] = harmonyColors({ base: "#e11d48", harmony: "triadic", count: 3, rng: mulberry32(3) });
		expect(hueDiff(a, b)).toBeGreaterThan(105);
		expect(hueDiff(a, c)).toBeGreaterThan(105);
	});

	test("monochrome keeps the hue", () => {
		const colors = harmonyColors({ base: "#2563eb", harmony: "monochrome", count: 5, rng: mulberry32(4) });
		for (const c of colors.slice(1)) expect(hueDiff(c, "#2563eb")).toBeLessThan(12);
	});

	test("generation keeps locked swatches and is deterministic", () => {
		const swatches = [
			{ hex: "#111111", locked: false },
			{ hex: "#0ea5e9", locked: true },
			{ hex: "#222222", locked: false },
		];
		const a = generatePalette({ swatches, harmony: "analogous", rng: mulberry32(9) });
		const b = generatePalette({ swatches, harmony: "analogous", rng: mulberry32(9) });
		expect(a).toEqual(b);
		expect(a[1]).toBe("#0ea5e9");
		expect(a).toHaveLength(3);
	});
});

describe("tints and shades", () => {
	test("has 11 steps, contains the base, and gets darker", () => {
		const scale = tintsAndShades("#0ea5e9");
		expect(scale.map((s) => s.step)).toEqual([...SCALE_STEPS]);
		expect(scale.some((s) => s.hex === "#0ea5e9")).toBe(true);
		const lightness = scale.map((s) => hexToOklch(s.hex).l);
		for (let i = 1; i < lightness.length; i++) expect(lightness[i]).toBeLessThan(lightness[i - 1]);
	});
});

describe("colour blindness", () => {
	test("greys are unchanged and red/green collapse for deuteranopia", () => {
		expect(simulateCvd("#808080", "protanopia")).toBe("#808080");
		expect(simulateCvd("#ff0000", "achromatopsia")).toMatch(/^#([0-9a-f]{2})\1\1$/);
		const red = hexToOklch(simulateCvd("#d62728", "deuteranopia"));
		const green = hexToOklch(simulateCvd("#2ca02c", "deuteranopia"));
		expect(Math.abs(red.h - green.h)).toBeLessThan(40);
	});
});

describe("gradients", () => {
	test("sorts stops and formats CSS", () => {
		expect(
			gradientCss({
				type: "linear",
				angle: 45,
				stops: [
					{ id: "b", color: "#ffffff", position: 100 },
					{ id: "a", color: "#000000", position: 0 },
				],
			}),
		).toBe("linear-gradient(45deg, #000000 0%, #ffffff 100%)");
		expect(gradientCss({ type: "radial", angle: 0, stops: [{ id: "a", color: "red", position: 10 }] })).toBe(
			"radial-gradient(circle at center, red 10%)",
		);
	});
});

describe("URL hash sharing", () => {
	test("round-trips colours and name", () => {
		const hash = encodePaletteHash({ name: "Ocean & sand", colors: ["#0EA5E9", "#22c55e"] });
		expect(hash).toBe("#c=0ea5e9-22c55e&n=Ocean+%26+sand");
		expect(decodePaletteHash(hash)).toEqual({ name: "Ocean & sand", colors: ["#0ea5e9", "#22c55e"] });
	});

	test("ignores junk and empty hashes", () => {
		expect(decodePaletteHash("")).toBeNull();
		expect(decodePaletteHash("#foo=bar")).toBeNull();
		expect(decodePaletteHash("#c=zzzzzz-12")).toBeNull();
		expect(decodePaletteHash("#c=0ea5e9-nothex-ffffff")).toEqual({ name: undefined, colors: ["#0ea5e9", "#ffffff"] });
	});
});

describe("exports", () => {
	const palette = { name: "Test", colors: ["#0ea5e9", "#ef4444"] };

	test("CSS variables", () => {
		expect(toCssVariables(palette)).toBe(":root {\n  --color-sky: #0ea5e9;\n  --color-red: #ef4444;\n}\n");
	});

	test("Tailwind outputs contain full scales", () => {
		const theme = toTailwindTheme(palette);
		expect(theme).toStartWith("@theme {");
		expect(theme).toContain("--color-sky-50:");
		expect(theme).toContain("--color-red-950:");
		const config = toTailwindConfig(palette);
		expect(config).toContain('"sky": {');
		expect(config).toContain('DEFAULT: "#0ea5e9"');
	});

	test("JSON is valid", () => {
		const parsed = JSON.parse(toJson(palette));
		expect(parsed.colors[1]).toEqual({ name: "red", hex: "#ef4444", rgb: { r: 239, g: 68, b: 68 } });
	});

	test("SVG has one rect per colour", () => {
		const svg = toSvg(palette);
		expect(svg.match(/<rect /g)).toHaveLength(2);
		expect(svg).toContain('fill="#ef4444"');
	});

	test("ASE round-trips", () => {
		const bytes = toAse(palette);
		expect(String.fromCharCode(...bytes.slice(0, 4))).toBe("ASEF");
		expect(parseAse(bytes)).toEqual({ name: "Test", colors: ["#0ea5e9", "#ef4444"] });
	});
});

describe("image extraction", () => {
	test("finds the dominant colours", () => {
		const pixels = new Uint8ClampedArray(100 * 4);
		for (let i = 0; i < 100; i++) {
			const [r, g, b] = i < 70 ? [255, 0, 0] : [0, 0, 255];
			pixels.set([r, g, b, 255], i * 4);
		}
		const colors = extractColors({ data: pixels, count: 2, rng: mulberry32(1) });
		expect(colors).toEqual(["#ff0000", "#0000ff"]);
	});
});
