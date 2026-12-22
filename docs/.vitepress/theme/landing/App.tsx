import { useCallback, useState } from 'react';
import Agents from './components/Agents';
import Features from './components/Features';
import Footer from './components/Footer';
import Nav from './components/Nav';
import Quickstart from './components/Quickstart';
import TunnelHero from './components/TunnelHero';
import VideoLightbox from './components/VideoLightbox';
import Warning from './components/Warning';
import type { Game } from './games';

export default function App() {
  const [open, setOpen] = useState<Game | null>(null);
  const close = useCallback(() => setOpen(null), []);
  return (
    <div className="k-landing">
      <Nav />
      <main>
        <TunnelHero onOpen={setOpen} />
        <Warning />
        <Features />
        <Quickstart />
        <Agents />
      </main>
      <Footer />
      <VideoLightbox game={open} onClose={close} />
    </div>
  );
}
