import React from "react";
import { Composition } from "remotion";
import defaults from "./defaults.json";
import { ReelComp, type ReelProps } from "./Reel";
import { FPS, H, W, buildTimeline } from "./timing";

// One composition. reel.mjs passes { reel, brand } as input props; duration follows the script.
export const Root: React.FC = () => (
  <Composition
    id="Reel"
    component={ReelComp}
    fps={FPS}
    width={W}
    height={H}
    durationInFrames={buildTimeline((defaults as unknown as ReelProps).reel).end}
    defaultProps={defaults as unknown as ReelProps}
    calculateMetadata={({ props }) => ({ durationInFrames: buildTimeline(props.reel).end })}
  />
);
