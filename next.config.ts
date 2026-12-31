import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  poweredByHeader: false,
  // Keep `next dev` from writing an AGENTS.md into the project.
  agentRules: false,
  experimental: { agentUpgrade: false },
  // The badge covers a tab on phones or wide screens, whichever corner it is in. Errors still show without it.
  devIndicators: false,
};

export default nextConfig;
