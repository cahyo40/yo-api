import React from "react";
import { AbsoluteFill, interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import { COLORS, FONTS } from "../theme";
import { GridBackdrop } from "../components/GridBackdrop";

export const SceneOutro: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const logoIn = spring({
    frame,
    fps,
    config: { damping: 15, stiffness: 170 },
  });

  const ctaIn = spring({
    frame: Math.max(0, frame - 14),
    fps,
    config: { damping: 14, stiffness: 190 },
  });

  const pulse = interpolate(Math.sin(frame * 0.12), [-1, 1], [0.98, 1.03]);

  return (
    <AbsoluteFill>
      <GridBackdrop accentShift={300} />

      <AbsoluteFill
        style={{
          padding: "160px 80px 320px",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          textAlign: "center",
          gap: 38,
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 22,
            opacity: logoIn,
            scale: `${interpolate(logoIn, [0, 1], [0.88, 1])}`,
          }}
        >
          <div
            style={{
              width: 104,
              height: 104,
              borderRadius: 22,
              backgroundColor: COLORS.surface,
              border: `2px solid ${COLORS.accent}`,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              fontFamily: FONTS.mono,
              fontSize: 48,
              fontWeight: 700,
              color: COLORS.accent,
            }}
          >
            &lt;&gt;
          </div>
          <div
            style={{
              fontFamily: FONTS.sans,
              fontSize: 104,
              fontWeight: 800,
              letterSpacing: "-0.04em",
              color: COLORS.fg,
            }}
          >
            yo<span style={{ color: COLORS.accent }}>api</span>
            <span
              style={{
                display: "inline-block",
                width: 16,
                height: 16,
                borderRadius: "50%",
                backgroundColor: COLORS.accent,
                marginLeft: 8,
              }}
            />
          </div>
        </div>

        <h2
          style={{
            margin: 0,
            fontFamily: FONTS.sans,
            fontSize: 68,
            fontWeight: 800,
            lineHeight: 1.12,
            letterSpacing: "-0.03em",
            color: COLORS.fg,
            opacity: logoIn,
          }}
        >
          Cobain Sekarang,
          <br />
          <span style={{ color: COLORS.accent }}>Gratis Tanpa Akun</span>
        </h2>

        <div
          style={{
            backgroundColor: COLORS.accent,
            borderRadius: 16,
            padding: "24px 44px",
            boxShadow: "0 24px 64px rgba(201, 246, 90, 0.28)",
            opacity: ctaIn,
            scale: `${interpolate(ctaIn, [0, 1], [0.9, 1]) * pulse}`,
          }}
        >
          <span
            style={{
              fontFamily: FONTS.mono,
              fontSize: 40,
              fontWeight: 700,
              color: COLORS.bg,
              letterSpacing: "-0.02em",
            }}
          >
            yo-api.vercel.app
          </span>
        </div>

        <p
          style={{
            margin: 0,
            fontFamily: FONTS.mono,
            fontSize: 26,
            color: COLORS.muted,
            opacity: ctaIn,
          }}
        >
          REST Client · cURL · 27 Languages · CSV &amp; Diff
        </p>
      </AbsoluteFill>
    </AbsoluteFill>
  );
};
