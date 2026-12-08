import React from "react";
import { AbsoluteFill, Easing, interpolate, useCurrentFrame } from "remotion";
import { loadFont as loadRajdhani } from "@remotion/google-fonts/Rajdhani";

const rajdhani = loadRajdhani("normal", {
  weights: ["700"],
  subsets: ["latin"],
});

export const YodevEndCredit: React.FC = () => {
  const frame = useCurrentFrame();

  const snapEasing = Easing.bezier(0.16, 1, 0.3, 1);

  // 0.0s - 0.35s (0 - 11 frames): 4 chamfered HUD corners snap inward
  const cornerProgress = interpolate(frame, [0, 11], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
    easing: snapEasing,
  });
  const cornerOffset = interpolate(cornerProgress, [0, 1], [28, 0]);
  const cornerOpacity = interpolate(frame, [0, 4], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  // 0.15s - 0.65s (5 - 20 frames): 03e angular monogram draws in via strokeDashoffset
  const drawProgress = interpolate(frame, [5, 20], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
    easing: Easing.out(Easing.cubic),
  });
  const PATH_LEN = 320;
  const dashOffset = interpolate(drawProgress, [0, 1], [PATH_LEN, 0]);
  const monoOpacity = interpolate(frame, [5, 7], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  // 0.45s - 0.80s (14 - 24 frames): yodev wordmark fades & slides up cleanly
  const wordOpacity = interpolate(frame, [14, 24], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
    easing: snapEasing,
  });
  const wordTranslateY = interpolate(frame, [14, 24], [8, 0], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
    easing: snapEasing,
  });

  return (
    <AbsoluteFill
      style={{
        backgroundColor: "#09090B",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        color: "#FFFFFF",
      }}
    >
      <svg
        width={340}
        height={340}
        viewBox="0 0 200 200"
        fill="none"
        aria-label="yodev logo"
      >
        {/* 4 Chamfered HUD Corners */}
        <g
          stroke="#FFFFFF"
          strokeWidth={7}
          strokeLinecap="square"
          opacity={cornerOpacity}
        >
          <path
            d="M20 52 L20 34 L34 20 L52 20"
            transform={`translate(${-cornerOffset} ${-cornerOffset})`}
          />
          <path
            d="M148 20 L166 20 L180 34 L180 52"
            transform={`translate(${cornerOffset} ${-cornerOffset})`}
          />
          <path
            d="M180 148 L180 166 L166 180 L148 180"
            transform={`translate(${cornerOffset} ${cornerOffset})`}
          />
          <path
            d="M52 180 L34 180 L20 166 L20 148"
            transform={`translate(${-cornerOffset} ${cornerOffset})`}
          />
        </g>

        {/* 03e Angular Monogram 90 deg */}
        <g
          transform="translate(100 78) rotate(90) scale(0.68) translate(-98 -96)"
          stroke="#FFFFFF"
          strokeWidth={13}
          strokeLinecap="round"
          strokeLinejoin="round"
          fill="none"
          opacity={monoOpacity}
        >
          <path
            d="M36 52 L66 98 L96 52"
            strokeDasharray={PATH_LEN}
            strokeDashoffset={dashOffset}
          />
          <path
            d="M66 98 L66 138 L92 152"
            strokeDasharray={PATH_LEN}
            strokeDashoffset={dashOffset}
          />
          <path
            d="M160 40 L160 140 L122 140 L102 120 L102 96 L122 76 L160 76"
            strokeDasharray={PATH_LEN}
            strokeDashoffset={dashOffset}
          />
        </g>

        {/* Rajdhani wordmark */}
        <text
          x="100"
          y="159"
          textAnchor="middle"
          fontFamily={`${rajdhani.fontFamily}, system-ui, sans-serif`}
          fontSize="33"
          fontWeight="700"
          letterSpacing="2.2"
          fill="#FFFFFF"
          opacity={wordOpacity}
          transform={`translate(0 ${wordTranslateY})`}
        >
          yodev
        </text>
      </svg>
    </AbsoluteFill>
  );
};
