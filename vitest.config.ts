import { defineConfig } from 'vitest/config';

// tests/만 돈다. 메인 체크아웃 안의 .claude/worktrees 복사본까지 같이 돌지 않게 범위를 좁힌다.
export default defineConfig({
  test: { include: ['tests/**/*.test.ts'] },
});
