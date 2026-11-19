const fs = require('node:fs');
const path = require('node:path');

// 32x32 RGBA glowing orb PNG
function generateOrbPng() {
  const width = 64;
  const height = 64;
  
  // Minimal valid PNG generator without native dependencies
  // We can write a simple SVG icon as well
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64" viewBox="0 0 64 64">
  <defs>
    <radialGradient id="grad" cx="50%" cy="50%" r="50%" fx="35%" fy="35%">
      <stop offset="0%" stop-color="#38bdf8" stop-opacity="1" />
      <stop offset="40%" stop-color="#06b6d4" stop-opacity="0.9" />
      <stop offset="75%" stop-color="#6366f1" stop-opacity="0.8" />
      <stop offset="100%" stop-color="#090b10" stop-opacity="0" />
    </radialGradient>
    <filter id="glow" x="-20%" y="-20%" width="140%" height="140%">
      <feGaussianBlur stdDeviation="3" result="blur" />
      <feComposite in="SourceGraphic" in2="blur" operator="over" />
    </filter>
  </defs>
  <rect width="64" height="64" rx="16" fill="#090b10" />
  <circle cx="32" cy="32" r="24" fill="url(#grad)" filter="url(#glow)" />
  <circle cx="32" cy="32" r="12" fill="#e0f2fe" opacity="0.8" />
  <circle cx="28" cy="28" r="4" fill="#ffffff" opacity="0.9" />
</svg>`;

  fs.writeFileSync(path.join(__dirname, 'icon.svg'), svg);
  console.log('[Icon] Created icon.svg');
}

generateOrbPng();
