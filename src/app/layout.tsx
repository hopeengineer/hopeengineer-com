import type { Metadata } from 'next';
import { Inter_Tight, Instrument_Serif, JetBrains_Mono } from 'next/font/google';
import './globals.css';
import { cn } from '@/lib/utils';
import Header from '@/components/layout/header';
import Footer from '@/components/layout/footer';
import { Toaster } from '@/components/ui/toaster';
import { SupabaseProvider } from '@/components/supabase-provider';
import SmoothScrollProvider from '@/components/smooth-scroll-provider';
import Experience from '@/components/3d/Experience';
import { SOCIAL_LINKS } from '@/lib/data';

// The same type family as Sharpy: Inter Tight for everything you read, Instrument Serif italic for the one lit
// phrase in a headline, JetBrains Mono for the small instrument labels and readouts.
const interTight = Inter_Tight({
  subsets: ['latin'],
  variable: '--font-sans',
});

const instrumentSerif = Instrument_Serif({
  subsets: ['latin'],
  weight: '400',
  style: 'italic',
  variable: '--font-serif',
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ['latin'],
  variable: '--font-mono',
});

const SITE_DESCRIPTION =
  'Exploring the intersection of technology, personal growth, and artificial intelligence. Builder of Threadify and Sharpy.';

export const metadata: Metadata = {
  metadataBase: new URL('https://hopeengineer.com'),
  title: {
    default: 'HopeEngineer Hub | Engineer Your Hope',
    template: '%s | HopeEngineer',
  },
  description: SITE_DESCRIPTION,
  alternates: {
    canonical: '/',
  },
  openGraph: {
    title: 'HopeEngineer Hub | Engineer Your Hope',
    description: SITE_DESCRIPTION,
    url: 'https://hopeengineer.com',
    siteName: 'HopeEngineer',
    locale: 'en_US',
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'HopeEngineer Hub | Engineer Your Hope',
    description: SITE_DESCRIPTION,
  },
  icons: {
    icon: '/images/profile-circle.png',
  },
};

// Who this site is about, tied to every profile and to the two products, so search engines and AI answers
// treat hopeengineer, Sharpy and Threadify as one known person and their work. sharpy.live says the same from its side.
const personLd = {
  '@context': 'https://schema.org',
  '@type': 'Person',
  '@id': 'https://hopeengineer.com/#person',
  name: 'hopeengineer',
  url: 'https://hopeengineer.com',
  image: 'https://hopeengineer.com/images/profile-circle.png',
  jobTitle: 'Founder of Sharpy and Threadify',
  description: SITE_DESCRIPTION,
  sameAs: SOCIAL_LINKS.map((s) => s.href.replace(/\/subscribe$/, '')),
  worksFor: [
    { '@type': 'Organization', '@id': 'https://sharpy.live/#org', name: 'Sharpy', url: 'https://sharpy.live/' },
    { '@type': 'Organization', name: 'Threadify', url: 'https://www.threadify.app' },
  ],
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={`dark ${interTight.variable} ${instrumentSerif.variable} ${jetbrainsMono.variable}`} suppressHydrationWarning>
      <body
        className={cn("font-body antialiased", "min-h-screen bg-transparent text-foreground font-sans")}
        suppressHydrationWarning
      >
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(personLd) }} />
        <SupabaseProvider>
          <SmoothScrollProvider>
            <Experience />
            <div className="relative z-10 flex min-h-screen flex-col">
              <Header />
              <main className="flex-1">{children}</main>
              <Footer />
            </div>
            <Toaster />
            {/* Film grain over everything, very faint */}
            <div className="grain" aria-hidden="true" />
          </SmoothScrollProvider>
        </SupabaseProvider>
      </body>
    </html>
  );
}
