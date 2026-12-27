import Link from 'next/link';
import { ArrowUpRight, Compass, Sprout } from 'lucide-react';
import { Landscape } from './Landscape';
import styles from './welcome.module.css';

export const metadata = {
  title: 'Explore Entebbe Botanical Gardens · A field guide',
  description: 'A short illustrated walk from Heritage Lawn to the shore of Lake Victoria in Uganda.',
};

const plates = [
  ['lawn','Main Gate & Heritage Lawn','Beyond the main gate, a broad fig casts a pool of shade across the grass. Look up from the path and trace the branches to the edge of the crown.'],
  ['forest','Tropical rainforest trails','The path narrows under the canopy. A flash of white between the leaves could be the long tail of a black-and-white colobus.'],
  ['shore','Lake Victoria shore','At the water’s edge, papyrus stems sway above the shallows. Watch for a pied kingfisher hovering over the lake before it dives.'],
] as const;

export default function Welcome() {
  return <main className={styles.guide} aria-label="Illustrated garden guide">
    <header>
      <div className={styles.bar}>
        <span><Sprout size={24} aria-hidden="true"/> Field guide</span>
        <a href="/expedition/3d">Open the game <ArrowUpRight size={18} aria-hidden="true"/></a>
      </div>
    </header>
    <div className={styles.wrap}>
      <div className={styles.title}>
        <p>Entebbe · Uganda</p>
        <h1><em>Explore</em> Entebbe Botanical Gardens</h1>
        <Link className={styles.tour} href="/">
          <Compass size={19} aria-hidden="true"/>
          Explore the 3D Tour &amp; Runner
          <ArrowUpRight size={16} aria-hidden="true"/>
        </Link>
      </div>
      {plates.map(([plate,title,copy],i)=><section key={plate}>
        <div className={styles.art}><Landscape plate={plate}/></div>
        <div className={styles.note}>
          <p>Plate 0{i+1}</p>
          <h2>{title}</h2>
          <div>{copy}</div>
          {plate === 'forest' && (
            <a className={styles.tour} href="/expedition/3d">
              Play The White Flash <ArrowUpRight size={16} aria-hidden="true"/>
            </a>
          )}
        </div>
      </section>)}
    </div>
  </main>;
}
