import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// GitHub Pages(project site)에서는 base가 /<repo>/ 여야 한다.
// 배포 시 BASE=/gym-roadmap/ 환경변수로 넘기면 됨. 로컬 dev는 '/'.
const base = process.env.BASE ?? '/';

export default defineConfig({
  base,
  plugins: [react()],
});
