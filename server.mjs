/**
 * Local proxy server for NVIDIA API requests.
 * Solves CORS issues by forwarding browser requests to integrate.api.nvidia.com.
 * 
 * Run: node server.mjs
 */
import express from 'express';
import cors from 'cors';
import { readFileSync } from 'fs';
import { resolve } from 'path';

// Load env vars from .env.local
const envPath = resolve('.env.local');
let NVIDIA_API_KEY = '';
let NVIDIA_BASE_URL = 'https://integrate.api.nvidia.com/v1';

try {
  const envContent = readFileSync(envPath, 'utf-8');
  for (const line of envContent.split('\n')) {
    const [key, ...valueParts] = line.split('=');
    const value = valueParts.join('=').trim();
    if (key?.trim() === 'VITE_NVIDIA_API_KEY') NVIDIA_API_KEY = value;
    if (key?.trim() === 'VITE_NVIDIA_BASE_URL') NVIDIA_BASE_URL = value;
  }
} catch {
  console.error('Could not read .env.local — make sure it exists with your NVIDIA API key.');
  process.exit(1);
}

if (!NVIDIA_API_KEY) {
  console.error('VITE_NVIDIA_API_KEY not found in .env.local');
  process.exit(1);
}

const app = express();
app.use(cors());
app.use(express.json({ limit: '50mb' }));

app.post('/api/nvidia/chat', async (req, res) => {
  console.log(`[${new Date().toISOString()}] Incoming request — model: ${req.body?.model}`);
  try {
    const response = await fetch(`${NVIDIA_BASE_URL}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${NVIDIA_API_KEY}`,
      },
      body: JSON.stringify(req.body),
    });

    const data = await response.text();
    console.log(`[${new Date().toISOString()}] NVIDIA responded: ${response.status}`);
    console.log(`[${new Date().toISOString()}] Full response body:`, data);

    if (!response.ok) {
      return res.status(response.status).send(data);
    }

    res.setHeader('Content-Type', 'application/json');
    res.send(data);
  } catch (err) {
    console.error('Proxy error:', err.message);
    res.status(500).json({ error: err.message });
  }
});

const PORT = 3001;
app.listen(PORT, () => {
  console.log(`✓ NVIDIA proxy server running at http://localhost:${PORT}`);
  console.log(`  API Key: ${NVIDIA_API_KEY.slice(0, 10)}...${NVIDIA_API_KEY.slice(-4)}`);
  console.log(`  Base URL: ${NVIDIA_BASE_URL}`);
});
