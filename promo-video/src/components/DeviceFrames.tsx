import React from "react";
import { Img, staticFile } from "remotion";
import { COLORS, FONTS } from "../theme";

type BrowserFrameProps = {
  readonly src: string;
  readonly urlLabel?: string;
  readonly width?: number;
  readonly zoom?: number;
  readonly panX?: number;
  readonly panY?: number;
  readonly style?: React.CSSProperties;
};

export const BrowserFrame: React.FC<BrowserFrameProps> = ({
  src,
  urlLabel = "yo-api.vercel.app",
  width = 940,
  zoom = 1,
  panX = 0,
  panY = 0,
  style,
}) => {
  const height = Math.round(width * (900 / 1440));

  return (
    <div
      style={{
        width,
        borderRadius: 16,
        overflow: "hidden",
        border: `1.5px solid ${COLORS.border}`,
        backgroundColor: COLORS.surface,
        boxShadow: "0 36px 90px rgba(0, 0, 0, 0.72), 0 0 0 1px rgba(255,255,255,0.03)",
        ...style,
      }}
    >
      {/* Window chrome */}
      <div
        style={{
          height: 38,
          backgroundColor: COLORS.surface2,
          borderBottom: `1px solid ${COLORS.border}`,
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          padding: "0 14px",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 7 }}>
          <span style={{ width: 10, height: 10, borderRadius: "50%", backgroundColor: "#FF5F56" }} />
          <span style={{ width: 10, height: 10, borderRadius: "50%", backgroundColor: "#FFBD2E" }} />
          <span style={{ width: 10, height: 10, borderRadius: "50%", backgroundColor: "#27C93F" }} />
        </div>
        <div
          style={{
            backgroundColor: COLORS.bg,
            border: `1px solid ${COLORS.border}`,
            borderRadius: 6,
            padding: "3px 14px",
            fontFamily: FONTS.mono,
            fontSize: 13,
            color: COLORS.muted,
          }}
        >
          {urlLabel}
        </div>
        <div style={{ width: 42 }} />
      </div>

      {/* Viewport */}
      <div
        style={{
          width,
          height,
          overflow: "hidden",
          position: "relative",
          backgroundColor: COLORS.bg,
        }}
      >
        <Img
          src={staticFile(src)}
          style={{
            width: "100%",
            height: "100%",
            objectFit: "cover",
            transformOrigin: "center center",
            scale: `${zoom}`,
            translate: `${panX}px ${panY}px`,
          }}
        />
      </div>
    </div>
  );
};

type PhoneFrameProps = {
  readonly src: string;
  readonly width?: number;
  readonly style?: React.CSSProperties;
};

export const PhoneFrame: React.FC<PhoneFrameProps> = ({
  src,
  width = 390,
  style,
}) => {
  const innerWidth = width - 20;
  const innerHeight = Math.round(innerWidth * (844 / 390));

  return (
    <div
      style={{
        width,
        padding: 10,
        borderRadius: 42,
        backgroundColor: "#14171F",
        border: `2px solid #2C3140`,
        boxShadow: "0 40px 100px rgba(0, 0, 0, 0.8), 0 0 0 1px rgba(201, 246, 90, 0.14)",
        ...style,
      }}
    >
      <div
        style={{
          width: innerWidth,
          height: innerHeight,
          borderRadius: 32,
          overflow: "hidden",
          position: "relative",
          backgroundColor: COLORS.bg,
          border: `1px solid ${COLORS.border}`,
        }}
      >
        <Img
          src={staticFile(src)}
          style={{
            width: "100%",
            height: "100%",
            objectFit: "cover",
            objectPosition: "top center",
          }}
        />
      </div>
    </div>
  );
};
