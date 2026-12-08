import { loadFont as loadInter } from "@remotion/google-fonts/Inter";
import { loadFont as loadJetBrainsMono } from "@remotion/google-fonts/JetBrainsMono";

const inter = loadInter("normal", {
  weights: ["400", "500", "600", "700", "800"],
  subsets: ["latin"],
});

const jetbrains = loadJetBrainsMono("normal", {
  weights: ["400", "500", "600", "700"],
  subsets: ["latin"],
});

export const FONTS = {
  sans: inter.fontFamily,
  mono: jetbrains.fontFamily,
};

export const COLORS = {
  bg: "#0A0B0D",
  surface: "#12141A",
  surface2: "#171A21",
  border: "#232733",
  fg: "#E7E9EE",
  muted: "#8A91A3",
  accent: "#C9F65A",
  amber: "#FCD34D",
  sky: "#7DD3FC",
  danger: "#FF6B6B",
} as const;

export const VIDEO_FPS = 30;
export const TRANSITION_FRAMES = 12;

export const SCENE_DURATIONS = {
  hook: 218,
  codegen: 216,
  rest: 240,
  tools: 225,
  responsive: 250,
  outro: 225,
  yodevCredit: 72,
} as const;

export const TOTAL_DURATION_FRAMES =
  SCENE_DURATIONS.hook +
  SCENE_DURATIONS.codegen +
  SCENE_DURATIONS.rest +
  SCENE_DURATIONS.tools +
  SCENE_DURATIONS.responsive +
  SCENE_DURATIONS.outro +
  SCENE_DURATIONS.yodevCredit -
  6 * TRANSITION_FRAMES;
