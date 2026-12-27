import Link from 'next/link';
import { ArrowLeft, ArrowUpRight, Compass, Flag, Sprout } from 'lucide-react';
import { Landscape } from '@/app/welcome/Landscape';
import styles from '@/app/welcome/welcome.module.css';

export const metadata = {
  title: 'Field Guide · Entebbe Botanical Gardens 3D',
  description: 'A short illustrated walk from Heritage Lawn to the shore of Lake Victoria in Uganda.',
};

const plates = [
  [
    'lawn',
    'Main Gate & Heritage Lawn',
    'Beyond the main gate, a broad fig casts a pool of shade across the grass. Look up from the path and trace the branches to the edge of the crown.',
  ],
  [
    'forest',
    'Tropical rainforest trails',
    'The path narrows under the canopy. A flash of white between the leaves could be the long tail of a black-and-white colobus.',
  ],
  [
    'shore',
    'Lake Victoria shore',
    'At the water’s edge, papyrus stems sway above the shallows. Watch for a pied kingfisher hovering over the lake before it dives.',
  ],
] as const;

export default function GuidePage() {
  return (
    <div className="ebg-scroll-page">
      <main className={styles.guide} aria-label="Illustrated garden guide">
        <header>
          <div className={styles.bar}>
            <Link href="/">
              <ArrowLeft size={18} aria-hidden="true" /> Main Menu
            </Link>
            <span>
              <Sprout size={20} aria-hidden="true" /> Field guide
            </span>
            <Link href="/story">
              Play Story <ArrowUpRight size={18} aria-hidden="true" />
            </Link>
          </div>
        </header>
        <div className={styles.wrap}>
          <div className={styles.title}>
            <p>Entebbe · Uganda</p>
            <h1>
              <em>Explore</em> Entebbe Botanical Gardens
            </h1>
            <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', marginTop: '14px' }}>
              <Link className={styles.tour} href="/explore">
                <Compass size={18} aria-hidden="true" />
                Explore in 3D
                <ArrowUpRight size={15} aria-hidden="true" />
              </Link>
              <Link className={styles.tour} href="/rally">
                <Flag size={18} aria-hidden="true" />
                Red Earth Rally
                <ArrowUpRight size={15} aria-hidden="true" />
              </Link>
            </div>
          </div>
          {plates.map(([plate, title, copy], i) => (
            <section key={plate}>
              <div className={styles.art}>
                <Landscape plate={plate} />
              </div>
              <div className={styles.note}>
                <p>Plate 0{i + 1}</p>
                <h2>{title}</h2>
                <div>{copy}</div>
                {plate === 'forest' && (
                  <Link className={styles.tour} href="/story">
                    Play The White Flash <ArrowUpRight size={16} aria-hidden="true" />
                  </Link>
                )}
              </div>
            </section>
          ))}
        </div>
      </main>
    </div>
  );
}
