import React from "react";
import { AbsoluteFill, interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import { COLORS, FONTS } from "../theme";
import { GridBackdrop } from "../components/GridBackdrop";

export const SceneHook: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const painProgress = spring({
    frame,
    fps,
    config: { damping: 16, stiffness: 160 },
  });

  const revealFrame = Math.max(0, frame - 84);
  const brandSpring = spring({
    frame: revealFrame,
    fps,
    config: { damping: 14, stiffness: 180 },
  });

  const painOpacity = interpolate(frame, [74, 92], [1, 0], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  const brandOpacity = interpolate(frame, [80, 96], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  const pills = ["No Account", "Local-First", "27 Languages", "Free"];

  return (
    <AbsoluteFill>
      <GridBackdrop accentShift={0} />

      {/* Phase 1: Hook question */}
      <AbsoluteFill
        style={{
          padding: "160px 80px 320px",
          justifyContent: "center",
          alignItems: "center",
          opacity: painOpacity,
          scale: `${interpolate(painProgress, [0, 1], [0.92, 1])}`,
        }}
      >
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            gap: 28,
            textAlign: "center",
          }}
        >
          <div
            style={{
              backgroundColor: COLORS.surface,
              border: `1.5px solid ${COLORS.border}`,
              borderRadius: 10,
              padding: "12px 24px",
              fontFamily: FONTS.mono,
              fontSize: 28,
              color: COLORS.danger,
            }}
          >
            class User &#123; /* nulis ulang terus? */ &#125;
          </div>
          <h1
            style={{
              margin: 0,
              fontFamily: FONTS.sans,
              fontSize: 88,
              fontWeight: 800,
              lineHeight: 1.08,
              letterSpacing: "-0.03em",
              color: COLORS.fg,
            }}
          >
            Bikin Model API
            <br />
            <span style={{ color: COLORS.accent }}>Masih Manual?</span>
          </h1>
        </div>
      </AbsoluteFill>

      {/* Phase 2: Brand reveal */}
      <AbsoluteFill
        style={{
          padding: "160px 80px 320px",
          justifyContent: "center",
          alignItems: "center",
          opacity: brandOpacity,
          scale: `${interpolate(brandSpring, [0, 1], [0.88, 1])}`,
          translate: `0px ${interpolate(brandSpring, [0, 1], [36, 0])}px`,
        }}
      >
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            gap: 34,
            textAlign: "center",
          }}
        >
          {/* Brand icon + wordmark */}
          <div style={{ display: "flex", alignItems: "center", gap: 24 }}>
            <div
              style={{
                width: 112,
                height: 112,
                borderRadius: 24,
                backgroundColor: COLORS.surface,
                border: `2px solid ${COLORS.accent}`,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                boxShadow: "0 20px 56px rgba(201, 246, 90, 0.18)",
                fontFamily: FONTS.mono,
                fontSize: 52,
                fontWeight: 700,
                color: COLORS.accent,
              }}
            >
              &lt;&gt;
            </div>
            <div
              style={{
                fontFamily: FONTS.sans,
                fontSize: 112,
                fontWeight: 800,
                letterSpacing: "-0.04em",
                color: COLORS.fg,
              }}
            >
              yo<span style={{ color: COLORS.accent }}>api</span>
              <span
                style={{
                  display: "inline-block",
                  width: 18,
                  height: 18,
                  borderRadius: "50%",
                  backgroundColor: COLORS.accent,
                  marginLeft: 8,
                  verticalAlign: "baseline",
                }}
              />
            </div>
          </div>

          <p
            style={{
              margin: 0,
              fontFamily: FONTS.sans,
              fontSize: 44,
              fontWeight: 600,
              lineHeight: 1.3,
              color: COLORS.muted,
              maxWidth: 820,
            }}
          >
            REST API Workspace &amp; Typed Model Generator
          </p>

          <div
            style={{
              display: "flex",
              flexWrap: "wrap",
              justifyContent: "center",
              gap: 14,
              marginTop: 8,
            }}
          >
            {pills.map((label, idx) => {
              const p = spring({
                frame: Math.max(0, revealFrame - 12 - idx * 5),
                fps,
                config: { damping: 16, stiffness: 200 },
              });
              return (
                <div
                  key={label}
                  style={{
                    backgroundColor: COLORS.surface,
                    border: `1.5px solid ${COLORS.border}`,
                    borderRadius: 10,
                    padding: "12px 22px",
                    fontFamily: FONTS.mono,
                    fontSize: 26,
                    fontWeight: 600,
                    color: idx === 0 ? COLORS.accent : COLORS.fg,
                    opacity: p,
                    translate: `0px ${interpolate(p, [0, 1], [16, 0])}px`,
                  }}
                >
                  {label}
                </div>
              );
            })}
          </div>
        </div>
      </AbsoluteFill>
    </AbsoluteFill>
  );
};
