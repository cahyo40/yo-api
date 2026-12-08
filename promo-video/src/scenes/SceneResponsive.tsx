import React from "react";
import { AbsoluteFill, interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import { COLORS, FONTS } from "../theme";
import { GridBackdrop } from "../components/GridBackdrop";
import { BrowserFrame, PhoneFrame } from "../components/DeviceFrames";

export const SceneResponsive: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const headerIn = spring({
    frame,
    fps,
    config: { damping: 18, stiffness: 170 },
  });

  const desktopIn = spring({
    frame: Math.max(0, frame - 6),
    fps,
    config: { damping: 18, stiffness: 140 },
  });

  const phoneIn = spring({
    frame: Math.max(0, frame - 42),
    fps,
    config: { damping: 15, stiffness: 150 },
  });

  // Switch mobile screen smoothly from URL Form to JSON Codegen midway
  const showMobileJson = frame >= 150;
  const mobileSrc = showMobileJson ? "screens/mobile-json.png" : "screens/mobile-url.png";

  const desktopScale = interpolate(frame, [40, 90], [1, 0.88], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
  const desktopTranslateY = interpolate(frame, [40, 90], [0, -130], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
  const desktopOpacity = interpolate(frame, [40, 90], [1, 0.72], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  return (
    <AbsoluteFill>
      <GridBackdrop accentShift={220} />

      <AbsoluteFill
        style={{
          padding: "130px 70px 300px",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
        }}
      >
        {/* Top title */}
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            textAlign: "center",
            gap: 18,
            opacity: headerIn,
            translate: `0px ${interpolate(headerIn, [0, 1], [20, 0])}px`,
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
            <span
              style={{
                backgroundColor: COLORS.surface,
                border: `1.5px solid ${COLORS.border}`,
                borderRadius: 8,
                padding: "8px 16px",
                fontFamily: FONTS.mono,
                fontSize: 24,
                fontWeight: 600,
                color: COLORS.fg,
              }}
            >
              Desktop 1440px
            </span>
            <span style={{ color: COLORS.accent, fontFamily: FONTS.mono, fontSize: 28 }}>⇄</span>
            <span
              style={{
                backgroundColor: "rgba(201, 246, 90, 0.14)",
                border: `1.5px solid ${COLORS.accent}`,
                borderRadius: 8,
                padding: "8px 16px",
                fontFamily: FONTS.mono,
                fontSize: 24,
                fontWeight: 700,
                color: COLORS.accent,
              }}
            >
              Mobile 390px
            </span>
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
            Full Responsif
            <br />
            <span style={{ color: COLORS.accent }}>Desktop &amp; Mobile</span>
          </h2>
        </div>

        {/* Layered Desktop + Mobile composition */}
        <div
          style={{
            position: "relative",
            width: "100%",
            flex: 1,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          {/* Desktop backdrop frame */}
          <div
            style={{
              position: "absolute",
              opacity: desktopIn * desktopOpacity,
              scale: `${interpolate(desktopIn, [0, 1], [0.9, 1]) * desktopScale}`,
              translate: `0px ${desktopTranslateY}px`,
            }}
          >
            <BrowserFrame src="screens/desktop-json.png" width={900} />
          </div>

          {/* Mobile foreground phone frame */}
          <div
            style={{
              position: "relative",
              zIndex: 2,
              marginTop: 180,
              opacity: phoneIn,
              scale: `${interpolate(phoneIn, [0, 1], [0.86, 1])}`,
              translate: `0px ${interpolate(phoneIn, [0, 1], [120, 0])}px`,
            }}
          >
            <PhoneFrame src={mobileSrc} width={400} />
          </div>
        </div>
      </AbsoluteFill>
    </AbsoluteFill>
  );
};
