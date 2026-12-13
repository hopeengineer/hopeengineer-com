'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { hopeScene } from '@/lib/hope-scene';

const PURPOSE_POST = '/blog/life-purpose-home-for-1000-homeless-children-by-2030';

// The story the thousand lights tell. Every line comes from the purpose post and the About page.
const CHAPTERS = [
  {
    place: 'East London',
    title: '£0.40 and a',
    lit: 'park bench.',
    body: 'I landed in the UK with £3,000. Three months in, a week before a £7,000 tuition deadline, my family cut me off. I lost my funding and my roof.',
    value: '£0.40',
    label: 'to my name',
  },
  {
    place: 'The people who stayed',
    title: 'Family is who',
    lit: 'answers the phone.',
    body: "My wife's parents met me at my worst and kept setting a place at the table. They became the parents I never had, because they chose to.",
    value: '2',
    label: 'parents who chose me',
  },
  {
    place: 'August 2023',
    title: 'A reason bigger',
    lit: 'than the pain.',
    body: 'Eleven years in UK tech, four of them at Amazon. From the outside it worked. Inside, I was escaping. So I walked away, came home to Sri Lanka and found a mission.',
    value: '1,000+',
    label: 'days sober',
  },
  {
    place: 'By 2030',
    title: 'A home for',
    lit: '1,000 children.',
    body: 'Not a donation. A roof, school, food and an adult who shows up, until they stand on their own. Every light on this page is one of them.',
    value: null,
    label: 'children to give a home by 2030',
  },
];

const clamp = (v: number) => Math.min(1, Math.max(0, v));

// The home page's story. The section is tall; its inner screen stays pinned while you scroll through four chapters,
// and the background's thousand lights become each chapter's picture. Leaving the section returns them to the field.
export function MissionChapters() {
  const sectionRef = useRef<HTMLElement>(null);
  const indexRef = useRef<HTMLSpanElement>(null);
  const counterRef = useRef<HTMLSpanElement>(null);
  const fillRefs = useRef<(HTMLSpanElement | null)[]>([]);
  const [active, setActive] = useState(0);

  // Tabbing to the last chapter's links scrolls the story to that chapter, so the focused link is on screen
  const showLastChapter = () => {
    const el = sectionRef.current;
    if (!el) return;
    const top = el.getBoundingClientRect().top + window.scrollY;
    window.scrollTo({ top: top + (el.offsetHeight - window.innerHeight) * 0.95 });
  };

  useEffect(() => {
    let raf = 0;
    let lastChapter = -1;
    let lastCount = -1;
    const tick = () => {
      raf = requestAnimationFrame(tick);
      const el = sectionRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const vh = window.innerHeight;
      const run = Math.max(1, rect.height - vh);

      let p: number;
      let state: number;
      let chapter: number;
      if (rect.top > 0) {
        // Coming into view: the field gives way to the first picture
        p = 0;
        state = clamp(1 - rect.top / vh);
        chapter = 0;
      } else if (-rect.top < run) {
        // Pinned: four equal stretches, one per chapter. Scrolling only chooses the chapter; its copy and its picture
        // arrive together the moment it starts, and the picture draws itself on its own clock while you read.
        p = -rect.top / run;
        chapter = Math.min(3, Math.floor(p * 4));
        state = chapter + 1;
      } else {
        // Leaving: the home dissolves back into the field
        p = 1;
        state = 4 + clamp((vh - rect.bottom) / vh);
        chapter = 3;
      }
      hopeScene.target = state;

      if (chapter !== lastChapter) {
        lastChapter = chapter;
        setActive(chapter);
        if (indexRef.current) indexRef.current.textContent = `0${chapter + 1} / 04`;
      }
      // Counts the lights as they come on in the house
      const count = Math.round(1000 * hopeScene.lit);
      if (count !== lastCount && counterRef.current) {
        lastCount = count;
        counterRef.current.textContent = count.toLocaleString('en-US');
      }
      fillRefs.current.forEach((f, k) => {
        if (f) f.style.transform = `scaleX(${clamp(p * 4 - k)})`;
      });
    };
    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      hopeScene.target = 0;
    };
  }, []);

  return (
    <section id="mission" ref={sectionRef} aria-labelledby="mission-heading" className="relative h-[520vh]">
      <div className="sticky top-0 h-[100svh] overflow-hidden">
        {/* Keeps the copy readable over the lights: from the left on wide screens, from the bottom on phones */}
        <div
          className="pointer-events-none absolute inset-0 bg-[linear-gradient(0deg,hsl(var(--background))_0%,hsl(var(--background)/0.86)_42%,transparent_68%)] wide:bg-[linear-gradient(90deg,hsl(var(--background)/0.9)_0%,hsl(var(--background)/0.6)_34%,transparent_60%)]"
          aria-hidden="true"
        />

        <div className="container relative h-full px-4 md:px-6">
          <div className="absolute inset-x-4 top-24 flex items-center justify-between font-code text-[11px] uppercase tracking-[0.16em] text-white/55 md:inset-x-6">
            <h2 id="mission-heading" className="flex items-center gap-2">
              <span className="h-1.5 w-1.5 rounded-full bg-primary shadow-[0_0_10px_hsl(var(--primary))]" aria-hidden="true" />
              The mission
            </h2>
            <span ref={indexRef} className="tabular-nums" aria-hidden="true">
              01 / 04
            </span>
          </div>

          <div className="absolute inset-x-4 bottom-16 grid md:inset-x-6 wide:bottom-auto wide:right-auto wide:top-1/2 wide:w-[min(34rem,44vw)] wide:-translate-y-1/2">
            {CHAPTERS.map((c, i) => {
              const on = active === i;
              return (
                <article
                  key={c.place}
                  className={`[grid-area:1/1] transition-[opacity,transform,filter] duration-[900ms] ease-[cubic-bezier(.16,1,.3,1)] motion-reduce:transition-none ${
                    on ? 'translate-y-0 opacity-100 blur-0' : 'pointer-events-none translate-y-6 opacity-0 blur-[6px]'
                  }`}
                >
                  <p className="font-code text-[11px] uppercase tracking-[0.16em] text-primary">{c.place}</p>
                  <h3 className="mt-5 text-balance font-headline text-[2.6rem] font-semibold leading-[0.98] tracking-[-0.03em] text-foreground sm:text-5xl wide:text-[4.1rem]">
                    {c.title} <span className="lit">{c.lit}</span>
                  </h3>
                  <p className="mt-5 max-w-[31rem] text-pretty text-[15px] leading-relaxed text-white/75 md:text-lg">{c.body}</p>

                  <div className="mt-7 flex items-end gap-4 border-t border-white/10 pt-5">
                    <span className="font-headline text-4xl font-semibold leading-none tracking-[-0.03em] text-foreground tabular-nums md:text-5xl">
                      {c.value ?? (
                        <span ref={counterRef} aria-hidden="true">
                          0
                        </span>
                      )}
                      {c.value === null && <span className="sr-only">1,000</span>}
                    </span>
                    <span className="pb-1 font-code text-[11px] uppercase tracking-[0.16em] text-white/60">{c.label}</span>
                  </div>

                  {i === 3 && (
                    <div className="mt-6 flex flex-wrap gap-x-6 gap-y-2">
                      <Link
                        href={PURPOSE_POST}
                        onFocus={showLastChapter}
                        className="group inline-flex min-h-[44px] items-center gap-2 rounded-sm text-[15px] font-medium text-primary hover:text-primary/80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
                      >
                        Why this is my purpose
                        <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" aria-hidden="true" />
                      </Link>
                      <Link
                        href="/about"
                        onFocus={showLastChapter}
                        className="group inline-flex min-h-[44px] items-center gap-2 rounded-sm text-[15px] font-medium text-white/75 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
                      >
                        The full story
                        <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" aria-hidden="true" />
                      </Link>
                    </div>
                  )}
                </article>
              );
            })}
          </div>

          {/* One hairline per chapter, filling as you scroll through it */}
          <div className="absolute inset-x-4 bottom-6 flex gap-2 md:inset-x-6" aria-hidden="true">
            {CHAPTERS.map((c, i) => (
              <span key={c.place} className="relative h-px flex-1 overflow-hidden bg-white/15">
                <span
                  ref={(n) => {
                    fillRefs.current[i] = n;
                  }}
                  className="absolute inset-0 origin-left scale-x-0 bg-primary"
                />
              </span>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
