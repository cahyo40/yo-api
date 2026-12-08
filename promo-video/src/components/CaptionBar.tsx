import React from "react";
import { interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import { COLORS, FONTS } from "../theme";

export type CaptionCue = {
  readonly startFrame: number;
  readonly endFrame: number;
  readonly text: string;
  readonly highlight?: string;
};

type Props = {
  readonly cues: readonly CaptionCue[];
};

export const CaptionBar: React.FC<Props> = ({ cues }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const active = cues.find((c) => frame >= c.startFrame && frame <= c.endFrame);
  if (!active) return null;

  const localFrame = frame - active.startFrame;
  const pop = spring({
    frame: localFrame,
    fps,
    config: { damping: 18, stiffness: 220, mass: 0.8 },
  });

  const opacity = interpolate(
    frame,
    [active.startFrame, active.startFrame + 5, active.endFrame - 4, active.endFrame],
    [0, 1, 1, 0],
    { extrapolateLeft: "clamp", extrapolateRight: "clamp" }
  );

  const highlight = active.highlight;
  const parts =
    highlight && active.text.includes(highlight)
      ? active.text.split(highlight)
      : null;

  return (
    <div
      style={{
        position: "absolute",
        left: 72,
        right: 72,
        bottom: 136,
        display: "flex",
        justifyContent: "center",
        pointerEvents: "none",
        opacity,
        scale: `${interpolate(pop, [0, 1], [0.92, 1])}`,
        translate: `0px ${interpolate(pop, [0, 1], [14, 0])}px`,
      }}
    >
      <div
        style={{
          backgroundColor: "rgba(18, 20, 26, 0.94)",
          border: `1.5px solid ${COLORS.border}`,
          borderRadius: 14,
          padding: "18px 28px",
          boxShadow: "0 20px 48px rgba(0, 0, 0, 0.65)",
          textAlign: "center",
          maxWidth: 920,
        }}
      >
        <span
          style={{
            fontFamily: FONTS.sans,
            fontSize: 34,
            fontWeight: 700,
            lineHeight: 1.32,
            letterSpacing: "-0.02em",
            color: COLORS.fg,
          }}
        >
          {parts ? (
            <>
              {parts[0]}
              <span style={{ color: COLORS.accent }}>{highlight}</span>
              {parts.slice(1).join(highlight)}
            </>
          ) : (
            active.text
          )}
        </span>
      </div>
    </div>
  );
};
