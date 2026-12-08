import React from "react";
import { AbsoluteFill, interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import { COLORS, FONTS } from "../theme";
import { GridBackdrop } from "../components/GridBackdrop";
import { BrowserFrame } from "../components/DeviceFrames";

const METHODS = [
  { label: "GET", color: COLORS.accent },
  { label: "POST", color: COLORS.amber },
  { label: "PUT", color: COLORS.sky },
  { label: "PATCH", color: COLORS.sky },
  { label: "DELETE", color: COLORS.danger },
] as const;

export const SceneRestClient: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const headerIn = spring({
    frame,
    fps,
    config: { damping: 18, stiffness: 170 },
  });

  const browserIn = spring({
    frame: Math.max(0, frame - 10),
    fps,
    config: { damping: 18, stiffness: 140 },
  });

  const zoom = interpolate(frame, [20, 230], [1.0, 1.08], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
  const panY = 0;

  const badges = [
    "Import / Copy cURL",
    "Key-Value Form + Bulk Edit",
    "Params & Auth Headers",
  ];

  return (
    <AbsoluteFill>
      <GridBackdrop accentShift={95} />

      <AbsoluteFill
        style={{
          padding: "130px 70px 300px",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "space-between",
        }}
      >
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
          {/* Method pills */}
          <div style={{ display: "flex", gap: 10, flexWrap: "wrap", justifyContent: "center" }}>
            {METHODS.map((m, idx) => {
              const pop = spring({
                frame: Math.max(0, frame - idx * 4),
                fps,
                config: { damping: 16, stiffness: 220 },
              });
              return (
                <span
                  key={m.label}
                  style={{
                    backgroundColor: COLORS.surface,
                    border: `1.5px solid ${COLORS.border}`,
                    borderRadius: 8,
                    padding: "8px 16px",
                    fontFamily: FONTS.mono,
                    fontSize: 24,
                    fontWeight: 700,
                    color: m.color,
                    opacity: pop,
                    scale: `${interpolate(pop, [0, 1], [0.85, 1])}`,
                  }}
                >
                  {m.label}
                </span>
              );
            })}
          </div>

          <h2
            style={{
              margin: 0,
              fontFamily: FONTS.sans,
              fontSize: 74,
              fontWeight: 800,
              lineHeight: 1.08,
              letterSpacing: "-0.03em",
              color: COLORS.fg,
            }}
          >
            REST Client Lengkap
            <br />
            <span style={{ color: COLORS.accent }}>Ala Postman</span>
          </h2>
        </div>

        <div
          style={{
            opacity: browserIn,
            scale: `${interpolate(browserIn, [0, 1], [0.92, 1])}`,
            translate: `0px ${interpolate(browserIn, [0, 1], [36, 0])}px`,
          }}
        >
          <BrowserFrame
            src="screens/desktop-form.png"
            width={930}
            zoom={zoom}
            panY={panY}
          />
        </div>

        <div
          style={{
            display: "flex",
            flexWrap: "wrap",
            justifyContent: "center",
            gap: 14,
          }}
        >
          {badges.map((b, idx) => {
            const p = spring({
              frame: Math.max(0, frame - 35 - idx * 8),
              fps,
              config: { damping: 16, stiffness: 200 },
            });
            return (
              <div
                key={b}
                style={{
                  backgroundColor: COLORS.surface,
                  border: `1.5px solid ${COLORS.border}`,
                  borderRadius: 10,
                  padding: "12px 20px",
                  fontFamily: FONTS.mono,
                  fontSize: 24,
                  fontWeight: 600,
                  color: COLORS.fg,
                  opacity: p,
                  translate: `0px ${interpolate(p, [0, 1], [14, 0])}px`,
                }}
              >
                <span style={{ color: COLORS.accent, marginRight: 8 }}>✓</span>
                {b}
              </div>
            );
          })}
        </div>
      </AbsoluteFill>
    </AbsoluteFill>
  );
};
