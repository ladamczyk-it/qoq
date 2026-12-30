import { createConfig } from '@internal/docusaurus-theme/config';

import packageJson from '../package.json' with { type: 'json' };

import type { ThemeConfig } from '@docusaurus/preset-classic';

const config = createConfig({
  tool: 'qoq',
  title: 'QoQ',
  tagline: packageJson.description,
  version: packageJson.version,
  logo: 'img/qoq.svg',
  // The cards live under img/og/, so the Theme's img/og.png default never finds one.
  image: 'img/og/home.png',
});

const themeConfig = config.themeConfig as ThemeConfig;
const [docsItem, ...themeNavbarItems] = themeConfig.navbar?.items ?? [];

// The one override qoq's site has and its siblings don't: custom navbar links.
export default {
  ...config,
  themeConfig: {
    ...themeConfig,
    navbar: {
      ...themeConfig.navbar,
      items: [
        docsItem,
        { to: '/why', label: 'Why qoq', position: 'left' },
        {
          type: 'dropdown',
          label: 'How it works',
          position: 'left',
          items: [
            { to: '/delivery', label: 'Delivery' },
            { to: '/fullstack', label: 'Fullstack' },
          ],
        },
        ...themeNavbarItems,
      ],
    },
  },
};
