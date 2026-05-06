import type { ForgeConfig } from '@electron-forge/shared-types';
import { MakerSquirrel } from '@electron-forge/maker-squirrel';
import { MakerDMG } from '@electron-forge/maker-dmg';
import { MakerDeb } from '@electron-forge/maker-deb';
import { VitePlugin } from '@electron-forge/plugin-vite';

const config: ForgeConfig = {
  packagerConfig: {
    name: 'WordSeeker',
    executableName: 'wordseeker',
    icon: './resources/icon',
    appBundleId: 'com.wordseeker.app',
  },
  makers: [
    new MakerSquirrel({ name: 'wordseeker' }),
    new MakerDMG({ name: 'wordseeker' }),
    new MakerDeb({ name: 'wordseeker' }),
  ],
  plugins: [
    new VitePlugin({
      build: [
        { entry: 'electron/main.ts', config: 'vite.main.config.ts' },
        { entry: 'electron/preload.ts', config: 'vite.preload.config.ts' },
      ],
      renderer: [
        { name: 'main_window', config: 'vite.renderer.config.ts' },
        { name: 'subtitle_window', config: 'vite.renderer.config.ts' },
      ],
    }),
  ],
};

export default config;
