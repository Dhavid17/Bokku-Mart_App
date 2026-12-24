import { ScrollViewStyleReset, useServerDocumentContext } from 'expo-router/html';
import type { ReactNode } from 'react';

const title = 'Bokku Mart app concept';
const text = 'Know what is about to finish at home, scan as you shop, and walk out with a pass.';

export default function Html({ children }: { children: ReactNode }) {
  const { bodyAttributes, bodyNodes, htmlAttributes, headNodes } = useServerDocumentContext();
  return (
    <html lang="en-NG" {...htmlAttributes}>
      <head>
        <meta charSet="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
        <title>{title}</title>
        <meta name="description" content={text} />
        <meta name="theme-color" content="#F4F6FB" />
        <meta property="og:title" content={title} />
        <meta property="og:description" content={text} />
        <meta property="og:image" content="/preview.png" />
        <meta name="twitter:card" content="summary_large_image" />
        <ScrollViewStyleReset />
        <style dangerouslySetInnerHTML={{ __html: css }} />
        {headNodes}
      </head>
      <body {...bodyAttributes}>
        {children}
        {bodyNodes}
      </body>
    </html>
  );
}

// svh keeps the tab bar above a phone browser's own toolbar.
const css = `
html, body, #root { height: 100svh; overflow-x: hidden; }
body { background: #F4F6FB; }
:focus { outline: none; }
:focus-visible { outline: 3px solid #2D47E6 !important; outline-offset: 2px; box-shadow: 0 0 0 2px #FFFFFF; }
`;
