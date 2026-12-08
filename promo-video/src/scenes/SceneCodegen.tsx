import React from "react";
import { AbsoluteFill, interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import { COLORS, FONTS } from "../theme";
import { GridBackdrop } from "../components/GridBackdrop";
import { BrowserFrame } from "../components/DeviceFrames";

const TARGET_LANGS = [
  "Dart",
  "TypeScript",
  "Go",
  "Python",
  "Swift",
  "Kotlin",
  "Rust",
  "C#",
  "Java",
  "Zod",
];

export const SceneCodegen: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const headerIn = spring({
    frame,
    fps,
    config: { damping: 18, stiffness: 170 },
  });

  const frameIn = spring({
    frame: Math.max(0, frame - 8),
    fps,
    config: { damping: 18, stiffness: 140 },
  });

  const zoom = interpolate(frame, [0, 210], [1.0, 1.07], {
    extrapolateRight: "clamp",
  });
  const panX = 0;

  const countValue = Math.round(
    interpolate(frame, [10, 65], [1, 27], {
      extrapolateLeft: "clamp",
      extrapolateRight: "clamp",
    })
  );

  return (
    <AbsoluteFill>
      <GridBackdrop accentShift={40} />

      <AbsoluteFill
        style={{
          padding: "130px 70px 300px",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "space-between",
        }}
      >
        {/* Top headline */}
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            textAlign: "center",
            gap: 20,
            opacity: headerIn,
            translate: `0px ${interpolate(headerIn, [0, 1], [24, 0])}px`,
          }}
        >
          <div
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: 12,
              backgroundColor: "rgba(201, 246, 90, 0.12)",
              border: `1.5px solid rgba(201, 246, 90, 0.45)`,
              borderRadius: 10,
              padding: "10px 22px",
              fontFamily: FONTS.mono,
              fontSize: 28,
              fontWeight: 700,
              color: COLORS.accent,
            }}
          >
            <span>JSON / URL</span>
            <span style={{ color: COLORS.fg }}>→</span>
            <span>{countValue} BAHASA</span>
          </div>

          <h2
            style={{
              margin: 0,
              fontFamily: FONTS.sans,
              fontSize: 76,
              fontWeight: 800,
              lineHeight: 1.08,
              letterSpacing: "-0.03em",
              color: COLORS.fg,
            }}
          >
            Sekali Paste,
            <br />
            <span style={{ color: COLORS.accent }}>Langsung Jadi Model</span>
          </h2>
        </div>

        {/* Browser showcase */}
        <div
          style={{
            opacity: frameIn,
            scale: `${interpolate(frameIn, [0, 1], [0.92, 1])}`,
            translate: `0px ${interpolate(frameIn, [0, 1], [40, 0])}px`,
          }}
        >
          <BrowserFrame
            src="screens/desktop-json.png"
            width={930}
            zoom={zoom}
            panX={panX}
          />
        </div>

        {/* Language chips */}
        <div
          style={{
            display: "flex",
            flexWrap: "wrap",
            justifyContent: "center",
            gap: 12,
            maxWidth: 920,
          }}
        >
          {TARGET_LANGS.map((lang, idx) => {
            const p = spring({
              frame: Math.max(0, frame - 24 - idx * 4),
              fps,
              config: { damping: 16, stiffness: 210 },
            });
            return (
              <div
                key={lang}
                style={{
                  backgroundColor: idx === 0 ? "rgba(201, 246, 90, 0.14)" : COLORS.surface,
                  border: `1.5px solid ${idx === 0 ? COLORS.accent : COLORS.border}`,
                  borderRadius: 8,
                  padding: "10px 18px",
                  fontFamily: FONTS.mono,
                  fontSize: 24,
                  fontWeight: 600,
                  color: idx === 0 ? COLORS.accent : COLORS.fg,
                  opacity: p,
                  scale: `${interpolate(p, [0, 1], [0.85, 1])}`,
                }}
              >
                {lang}
              </div>
            );
          })}
        </div>
      </AbsoluteFill>
    </AbsoluteFill>
  );
};
