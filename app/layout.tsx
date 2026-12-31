import type { Metadata, Viewport } from 'next';
import { Ibarra_Real_Nova, Ysabeau_Office } from 'next/font/google';
import 'leaflet/dist/leaflet.css';
import './globals.css';

const serif = Ibarra_Real_Nova({ subsets: ['latin', 'latin-ext'], style: ['normal', 'italic'], variable: '--font-serif', display: 'swap' });
const sans = Ysabeau_Office({ subsets: ['latin', 'latin-ext'], variable: '--font-sans', display: 'swap' });

export const metadata: Metadata = {
  title: 'Group trip planner',
  description: 'Plan a group trip to Cebu and Bohol together: the days, the map, the money and where to sleep.',
};
export const viewport: Viewport = { width: 'device-width', initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  // The stylesheet reads data-mode and data-tab from the body; components/Planner.tsx keeps them up to date.
  return <html lang="en" className={`${serif.variable} ${sans.variable}`}><body data-mode="loading">{children}</body></html>;
}
