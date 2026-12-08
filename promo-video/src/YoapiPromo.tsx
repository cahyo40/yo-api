import React from "react";
import { AbsoluteFill, Sequence, staticFile } from "remotion";
import { Audio } from "@remotion/media";
import { TransitionSeries, linearTiming } from "@remotion/transitions";
import { fade } from "@remotion/transitions/fade";
import { slide } from "@remotion/transitions/slide";
import { SCENE_DURATIONS, TRANSITION_FRAMES } from "./theme";
import { CaptionBar, type CaptionCue } from "./components/CaptionBar";
import { SceneHook } from "./scenes/SceneHook";
import { SceneCodegen } from "./scenes/SceneCodegen";
import { SceneRestClient } from "./scenes/SceneRestClient";
import { ScenePowerTools } from "./scenes/ScenePowerTools";
import { SceneResponsive } from "./scenes/SceneResponsive";
import { SceneOutro } from "./scenes/SceneOutro";
import { YodevEndCredit } from "./scenes/YodevEndCredit";

const CUES_HOOK: readonly CaptionCue[] = [
  {
    startFrame: 8,
    endFrame: 96,
    text: "Masih nulis model API manual satu per satu?",
    highlight: "manual",
  },
  {
    startFrame: 97,
    endFrame: 205,
    text: "Kenalin yoapi, workspace API lokal tanpa login!",
    highlight: "yoapi",
  },
];

const CUES_CODEGEN: readonly CaptionCue[] = [
  {
    startFrame: 10,
    endFrame: 104,
    text: "Tempel JSON atau tembak endpoint langsung,",
    highlight: "JSON",
  },
  {
    startFrame: 105,
    endFrame: 204,
    text: "otomatis jadi kode model di 27 bahasa pemrograman.",
    highlight: "27 bahasa",
  },
];

const CUES_REST: readonly CaptionCue[] = [
  {
    startFrame: 10,
    endFrame: 73,
    text: "Nggak cuma converter.",
    highlight: "converter",
  },
  {
    startFrame: 74,
    endFrame: 228,
    text: "Ada REST client, import cURL sekali klik, & form key-value ala Postman.",
    highlight: "ala Postman",
  },
];

const CUES_TOOLS: readonly CaptionCue[] = [
  {
    startFrame: 10,
    endFrame: 110,
    text: "Respon JSON jadi tabel CSV interaktif & cek schema diff,",
    highlight: "tabel CSV",
  },
  {
    startFrame: 111,
    endFrame: 212,
    text: "plus simpan ke koleksi dan environment.",
    highlight: "koleksi",
  },
];

const CUES_RESPONSIVE: readonly CaptionCue[] = [
  {
    startFrame: 10,
    endFrame: 88,
    text: "Dan tampilannya full responsif.",
    highlight: "full responsif",
  },
  {
    startFrame: 89,
    endFrame: 238,
    text: "Kerja di desktop atau tes cepat lewat HP, semuanya tetap rapi.",
    highlight: "tetap rapi",
  },
];

const CUES_OUTRO: readonly CaptionCue[] = [
  {
    startFrame: 10,
    endFrame: 104,
    text: "Cobain sekarang di yo-api.vercel.app.",
    highlight: "yo-api.vercel.app",
  },
  {
    startFrame: 105,
    endFrame: 210,
    text: "Cepat, gratis, tanpa akun!",
    highlight: "tanpa akun",
  },
];

export const YoapiPromo: React.FC = () => {
  return (
    <AbsoluteFill>
      <TransitionSeries>
        <TransitionSeries.Sequence name="Hook" durationInFrames={SCENE_DURATIONS.hook}>
          <AbsoluteFill>
            <SceneHook />
            <Sequence from={6}>
              <Audio src={staticFile("audio/vo-1.mp3")} />
            </Sequence>
            <CaptionBar cues={CUES_HOOK} />
          </AbsoluteFill>
        </TransitionSeries.Sequence>

        <TransitionSeries.Transition
          presentation={slide({ direction: "from-right" })}
          timing={linearTiming({ durationInFrames: TRANSITION_FRAMES })}
        />

        <TransitionSeries.Sequence name="Codegen" durationInFrames={SCENE_DURATIONS.codegen}>
          <AbsoluteFill>
            <SceneCodegen />
            <Sequence from={8}>
              <Audio src={staticFile("audio/vo-2.mp3")} />
            </Sequence>
            <CaptionBar cues={CUES_CODEGEN} />
          </AbsoluteFill>
        </TransitionSeries.Sequence>

        <TransitionSeries.Transition
          presentation={slide({ direction: "from-bottom" })}
          timing={linearTiming({ durationInFrames: TRANSITION_FRAMES })}
        />

        <TransitionSeries.Sequence name="REST Client" durationInFrames={SCENE_DURATIONS.rest}>
          <AbsoluteFill>
            <SceneRestClient />
            <Sequence from={8}>
              <Audio src={staticFile("audio/vo-3.mp3")} />
            </Sequence>
            <CaptionBar cues={CUES_REST} />
          </AbsoluteFill>
        </TransitionSeries.Sequence>

        <TransitionSeries.Transition
          presentation={fade()}
          timing={linearTiming({ durationInFrames: TRANSITION_FRAMES })}
        />

        <TransitionSeries.Sequence name="Power Tools" durationInFrames={SCENE_DURATIONS.tools}>
          <AbsoluteFill>
            <ScenePowerTools />
            <Sequence from={8}>
              <Audio src={staticFile("audio/vo-4.mp3")} />
            </Sequence>
            <CaptionBar cues={CUES_TOOLS} />
          </AbsoluteFill>
        </TransitionSeries.Sequence>

        <TransitionSeries.Transition
          presentation={slide({ direction: "from-right" })}
          timing={linearTiming({ durationInFrames: TRANSITION_FRAMES })}
        />

        <TransitionSeries.Sequence name="Responsive" durationInFrames={SCENE_DURATIONS.responsive}>
          <AbsoluteFill>
            <SceneResponsive />
            <Sequence from={8}>
              <Audio src={staticFile("audio/vo-5.mp3")} />
            </Sequence>
            <CaptionBar cues={CUES_RESPONSIVE} />
          </AbsoluteFill>
        </TransitionSeries.Sequence>

        <TransitionSeries.Transition
          presentation={fade()}
          timing={linearTiming({ durationInFrames: TRANSITION_FRAMES })}
        />

        <TransitionSeries.Sequence name="Outro" durationInFrames={SCENE_DURATIONS.outro}>
          <AbsoluteFill>
            <SceneOutro />
            <Sequence from={8}>
              <Audio src={staticFile("audio/vo-6.mp3")} />
            </Sequence>
            <CaptionBar cues={CUES_OUTRO} />
          </AbsoluteFill>
        </TransitionSeries.Sequence>

        <TransitionSeries.Transition
          presentation={fade()}
          timing={linearTiming({ durationInFrames: TRANSITION_FRAMES })}
        />

        <TransitionSeries.Sequence
          name="yodev End-Credit"
          durationInFrames={SCENE_DURATIONS.yodevCredit}
        >
          <YodevEndCredit />
        </TransitionSeries.Sequence>
      </TransitionSeries>
    </AbsoluteFill>
  );
};
