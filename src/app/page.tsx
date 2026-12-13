'use client';

import { useEffect } from 'react';
import { HeroSection } from '@/components/sections/HeroSection';
import { MissionChapters } from '@/components/sections/MissionChapters';
import { ProjectSection } from '@/components/sections/ProjectSection';
import { ServicesSection } from '@/components/sections/ServicesSection';
import { BlogPreviewSection } from '@/components/sections/BlogPreviewSection';
import { TestimonialsSection } from '@/components/sections/TestimonialsSection';
import { ContactCTASection } from '@/components/sections/ContactCTASection';
import { projects } from '@/lib/projects';

export default function Home() {
  // Arriving from another page at /#services or /#contact (nav link, or the old /work-with-me address): the browser's
  // own jump happens before the sections and blog posts finish laying out, so scroll there once they have
  useEffect(() => {
    const id = window.location.hash.slice(1);
    if (id !== 'services' && id !== 'contact') return;
    const go = () => document.getElementById(id)?.scrollIntoView({ block: 'start' });
    const timers = [setTimeout(go, 500), setTimeout(go, 1600)];
    return () => timers.forEach(clearTimeout);
  }, []);

  // Scrolling is the visitor's own: no snapping between sections, so the mission's chapters can be read at any pace
  return (
    <div className="relative w-full">
      <div className="relative z-10 flex w-full flex-col">
        <HeroSection />
        <MissionChapters />
        <section aria-labelledby="products-heading">
          <h2 id="products-heading" className="sr-only">What I&apos;m building</h2>
          {projects.map((project) => (
            <div key={project.id} className="w-full">
              <ProjectSection project={project} />
            </div>
          ))}
        </section>
        <div id="services" className="w-full scroll-mt-20"><ServicesSection /></div>
        <BlogPreviewSection />
        <TestimonialsSection />
        <div id="contact" className="w-full scroll-mt-20"><ContactCTASection /></div>
      </div>
    </div>
  );
}
