import React from "react";
import { AbsoluteFill, interpolate, useCurrentFrame } from "remotion";
import { COLORS } from "../theme";

type Props = {
  readonly accentShift?: number;
};

export const GridBackdrop: React.FC<Props> = ({ accentShift = 0 }) => {
  const frame = useCurrentFrame();
  const pulse = interpolate(Math.sin((frame + accentShift) * 0.04), [-1, 1], [0.08, 0.16]);
  const driftY = interpolate(frame, [0, 300], [0, -32], {
    extrapolateRight: "extend",
  });

  return (
    <AbsoluteFill style={{ backgroundColor: COLORS.bg, overflow: "hidden" }}>
      {/* Subtle architectural dot grid */}
      <div
        style={{
          position: "absolute",
          inset: "-64px",
          backgroundImage: `radial-gradient(${COLORS.border} 1.4px, transparent 1.4px)`,
          backgroundSize: "36px 36px",
          translate: `0px ${driftY % 36}px`,
          opacity: 0.75,
        }}
      />

      {/* Top ambient lime glow */}
      <div
        style={{
          position: "absolute",
          top: -260,
          left: "50%",
          width: 920,
          height: 620,
          marginLeft: -460,
          borderRadius: "50%",
          background: `radial-gradient(circle, rgba(201, 246, 90, ${pulse}) 0%, rgba(201, 246, 90, 0) 68%)`,
        }}
      />

      {/* Bottom subtle slate glow */}
      <div
        style={{
          position: "absolute",
          bottom: -240,
          left: "50%",
          width: 960,
          height: 540,
          marginLeft: -480,
          borderRadius: "50%",
          background:
            "radial-gradient(circle, rgba(125, 211, 252, 0.08) 0%, rgba(10, 11, 13, 0) 70%)",
        }}
      />
    </AbsoluteFill>
  );
};
