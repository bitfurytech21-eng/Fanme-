import React from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { PublicShell } from '@/components/public-shell';
import cinemaImg from '@/src/assets/images/portrait_example_cinema_1796502608710.jpg';
import architectImg from '@/src/assets/images/portrait_example_architect_1796502609703.jpg';
import presenterImg from '@/src/assets/images/portrait_example_presenter_1796502609425.jpg';
import stylizedImg from '@/src/assets/images/portrait_example_stylized_1796502609981.jpg';

const SHOWCASE = [
  {
    title: 'Cinema Keylight Portrait',
    specs: 'Reference 768x1024 · Output 512x512 · 30 FPS · Motion Scale 1.0',
    notes: 'Ideal for dramatic rim lighting and subtle eye gaze tracking.',
    img: cinemaImg,
  },
  {
    title: 'Studio Interview Subject',
    specs: 'Reference 768x1024 · Output 512x512 · 24 FPS · Motion Scale 0.9',
    notes: 'Maintains facial hair texture and crisp jaw articulation across speech.',
    img: architectImg,
  },
  {
    title: 'Broadcast Presenter',
    specs: 'Reference 768x1024 · Output 512x512 · 30 FPS · Live Stream',
    notes: 'Balanced frontal framing recommended for webcam-driven sessions.',
    img: presenterImg,
  },
  {
    title: 'Classical Oil Painting',
    specs: 'Reference 768x1024 · Output 512x512 · 24 FPS · Motion Scale 0.8',
    notes: 'Demonstrates cross-domain animation on non-photographic brush textures.',
    img: stylizedImg,
  },
];

export default function ExamplesPage() {
  return (
    <PublicShell>
      <section className="max-w-7xl mx-auto px-6 py-16 space-y-12">
        <div className="max-w-2xl space-y-3">
          <p className="text-xs font-medium text-indigo-400">Reference Benchmarks</p>
          <h1 className="font-display text-4xl font-semibold text-white">
            Animation Reference Examples
          </h1>
          <p className="text-base text-zinc-400 leading-relaxed">
            Recommended portrait framing, lighting, and parameter profiles for PersonaLive reference fusion.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
          {SHOWCASE.map((item) => (
            <div
              key={item.title}
              className="rounded-xl border border-white/10 bg-[#11131C] overflow-hidden grid grid-cols-1 sm:grid-cols-5"
            >
              <div className="relative sm:col-span-2 aspect-[3/4] sm:aspect-auto min-h-[260px] bg-zinc-900">
                <Image
                  src={item.img}
                  alt={item.title}
                  fill
                  referrerPolicy="no-referrer"
                  className="object-cover"
                />
              </div>
              <div className="sm:col-span-3 p-6 flex flex-col justify-between space-y-4">
                <div className="space-y-2">
                  <h2 className="font-display text-xl font-semibold text-white">{item.title}</h2>
                  <p className="text-xs font-mono text-cyan-400">{item.specs}</p>
                  <p className="text-sm text-zinc-400 leading-relaxed pt-2">{item.notes}</p>
                </div>
                <Link
                  href="/dashboard/studio"
                  className="inline-flex items-center justify-center px-4 py-2 text-xs font-medium bg-indigo-600 hover:bg-indigo-500 text-white rounded-lg w-fit"
                >
                  Animate Your Portrait
                </Link>
              </div>
            </div>
          ))}
        </div>
      </section>
    </PublicShell>
  );
}
