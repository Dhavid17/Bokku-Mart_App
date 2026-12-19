import { router, type Href } from 'expo-router';

const tabs = new Set(['/', '/refill', '/scan', '/basket']);

/** Opens a page. The four tabs already exist under everything, so go back to them instead of stacking a second copy. */
export function go(path: string): void {
  if (tabs.has(path)) router.dismissTo(path as Href);
  else router.push(path as Href);
}
