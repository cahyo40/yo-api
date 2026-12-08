import { Composition } from "remotion";
import { YoapiPromo } from "./YoapiPromo";
import { TOTAL_DURATION_FRAMES, VIDEO_FPS } from "./theme";

export const RemotionRoot: React.FC = () => {
  return (
    <Composition
      id="YoapiTikTok"
      component={YoapiPromo}
      durationInFrames={TOTAL_DURATION_FRAMES}
      fps={VIDEO_FPS}
      width={1080}
      height={1920}
    />
  );
};
