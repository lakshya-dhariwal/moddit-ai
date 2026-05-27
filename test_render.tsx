import React from 'react';
import { renderToString } from 'react-dom/server';
import StudioApp from './src/client/StudioApp';

try {
  const html = renderToString(<StudioApp />);
  console.log("Render successful!");
} catch (e) {
  console.error("Render failed:", e);
}
