'use client';

import { Canvas } from '@react-three/fiber';
import { HopeField } from './HopeField';

// The site's one living visual: a thousand lights, one for each child the mission is for.
// It sits behind every page; the home page's mission section moves it through the story.
export default function Experience() {
  return (
    <div className="pointer-events-none fixed inset-0 z-0 bg-background" aria-hidden="true">
      <Canvas
        camera={{ position: [0, 0, 12], fov: 50, near: 0.1, far: 120 }}
        dpr={[1, 1.5]}
        gl={{ antialias: true, alpha: true, powerPreference: 'high-performance' }}
      >
        <HopeField />
      </Canvas>
      {/* The edges fall away into the page colour, so copy reads over the lights anywhere */}
      <div className="absolute inset-0 bg-[radial-gradient(125%_95%_at_50%_45%,transparent_50%,hsl(var(--background))_100%)]" />
    </div>
  );
}
