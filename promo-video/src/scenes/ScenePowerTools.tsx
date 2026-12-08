import React from "react";
import { AbsoluteFill, Img, interpolate, spring, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import { COLORS, FONTS } from "../theme";
import { GridBackdrop } from "../components/GridBackdrop";

const FEATURE_CARDS = [
  {
    tag: "CSV TABLE",
    title: "Sort & Filter Respon CSV",
    src: "screens/desktop-csv.png",
  },
  {
    tag: "SCHEMA DIFF",
    title: "Cek Field Baru / Berubah",
    src: "screens/desktop-diff.png",
  },
  {
    tag: "COLLECTIONS & ENV",
    title: "Postman v2.1 + {{var}}",
    src: "screens/desktop-collections.png",
  },
] as const;

export const ScenePowerTools: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const headerIn = spring({
    frame,
    fps,
    config: { damping: 18, stiffness: 170 },
  });

  // Cycle highlight across the 3 cards synced with voiceover (~70 frames per tool)
  const activeIdx = frame < 75 ? 0 : frame < 145 ? 1 : 2;

  return (
    <AbsoluteFill>
      <GridBackdrop accentShift={160} />

      <AbsoluteFill
        style={{
          padding: "130px 76px 300px",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "space-between",
        }}
      >
        <div
          style={{
            textAlign: "center",
            opacity: headerIn,
            translate: `0px ${interpolate(headerIn, [0, 1], [24, 0])}px`,
          }}
        >
          <h2
            style={{
              margin: 0,
              fontFamily: FONTS.sans,
              fontSize: 74,
              fontWeight: 800,
              lineHeight: 1.1,
              letterSpacing: "-0.03em",
              color: COLORS.fg,
            }}
          >
            Lebih Dari Sekadar
            <br />
            <span style={{ color: COLORS.accent }}>JSON Converter</span>
          </h2>
        </div>

        {/* 3 crisp stacked feature showcases */}
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            gap: 24,
            width: "100%",
          }}
        >
          {FEATURE_CARDS.map((card, idx) => {
            const enter = spring({
              frame: Math.max(0, frame - 8 - idx * 14),
              fps,
              config: { damping: 17, stiffness: 160 },
            });
            const isActive = idx === activeIdx;
            return (
              <div
                key={card.tag}
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 24,
                  backgroundColor: isActive ? COLORS.surface2 : COLORS.surface,
                  border: `2px solid ${isActive ? COLORS.accent : COLORS.border}`,
                  borderRadius: 16,
                  padding: 18,
                  boxShadow: isActive
                    ? "0 20px 48px rgba(201, 246, 90, 0.14)"
                    : "0 16px 36px rgba(0, 0, 0, 0.45)",
                  opacity: enter,
                  scale: `${isActive ? 1.02 : 0.98}`,
                  translate: `${interpolate(enter, [0, 1], [idx % 2 === 0 ? -40 : 40, 0])}px 0px`,
                }}
              >
                <div
                  style={{
                    width: 320,
                    height: 200,
                    borderRadius: 10,
                    overflow: "hidden",
                    border: `1px solid ${COLORS.border}`,
                    flexShrink: 0,
                    backgroundColor: COLORS.bg,
                  }}
                >
                  <Img
                    src={staticFile(card.src)}
                    style={{
                      width: "100%",
                      height: "100%",
                      objectFit: "cover",
                      objectPosition: idx === 2 ? "left top" : "center center",
                    }}
                  />
                </div>

                <div style={{ display: "flex", flexDirection: "column", gap: 10, flex: 1 }}>
                  <span
                    style={{
                      alignSelf: "flex-start",
                      backgroundColor: isActive ? "rgba(201, 246, 90, 0.15)" : COLORS.bg,
                      border: `1px solid ${isActive ? COLORS.accent : COLORS.border}`,
                      borderRadius: 6,
                      padding: "6px 12px",
                      fontFamily: FONTS.mono,
                      fontSize: 21,
                      fontWeight: 700,
                      color: isActive ? COLORS.accent : COLORS.muted,
                    }}
                  >
                    {card.tag}
                  </span>
                  <div
                    style={{
                      fontFamily: FONTS.sans,
                      fontSize: 36,
                      fontWeight: 700,
                      lineHeight: 1.2,
                      color: COLORS.fg,
                    }}
                  >
                    {card.title}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </AbsoluteFill>
    </AbsoluteFill>
  );
};
