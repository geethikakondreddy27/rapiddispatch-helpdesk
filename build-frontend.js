require('dotenv').config({ quiet: true });

const fs = require('fs');
const path = require('path');

const backendUrl = process.env.BACKEND_URL;

if (!backendUrl) {
  throw new Error('BACKEND_URL environment variable is required.');
}

const config = `window.APP_CONFIG = ${JSON.stringify({
  backendUrl: backendUrl.replace(/\/$/, '')
})};
`;

const outputPath = path.join(__dirname, 'public', 'config.js');

fs.writeFileSync(outputPath, config);

console.log('Frontend configuration generated successfully.');