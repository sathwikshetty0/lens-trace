/**
 * NVIDIA Vision API OCR for number plate reading.
 * Uses nvidia/nemotron-3-nano-omni-30b-a3b-reasoning via NVIDIA's OpenAI-compatible API.
 *
 * Phi-4 Multimodal is designed for image understanding and OCR tasks.
 * It outputs content directly (no reasoning mode).
 * Requests go through a local proxy (server.mjs) to avoid CORS issues.
 */

const NVIDIA_PROXY_URL = 'http://localhost:3001/api/nvidia/chat';

// In-memory flag — key is handled server-side via proxy
let storedApiKey: string | null = import.meta.env.VITE_NVIDIA_API_KEY || 'proxy';

export function setNvidiaApiKey(key: string): void {
  storedApiKey = key;
}

export function getNvidiaApiKey(): string | null {
  return storedApiKey;
}

export function hasNvidiaApiKey(): boolean {
  return storedApiKey !== null && storedApiKey.length > 0;
}

export interface NvidiaOCRResult {
  text: string;
  confidence: number;
  raw: string;
}

export interface MultiVehiclePlateResult {
  vehicleIndex: number;
  vehicleType: string;
  plateText: string;
  confidence: number;
}

/**
 * Sends a single vehicle crop to Phi-4 Multimodal and extracts the plate number.
 */
export async function readPlateWithNvidia(canvas: HTMLCanvasElement): Promise<NvidiaOCRResult> {
  const dataUrl = canvas.toDataURL('image/jpeg', 0.85);
  const base64Image = dataUrl.split(',')[1];

  const response = await fetch(NVIDIA_PROXY_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      model: 'nvidia/nemotron-3-nano-omni-30b-a3b-reasoning',
      messages: [
        {
          role: 'user',
          content: [
            {
              type: 'image_url',
              image_url: {
                url: `data:image/jpeg;base64,${base64Image}`,
              },
            },
            {
              type: 'text',
              text: 'Read the vehicle registration number plate visible in this image. Return ONLY the plate number (letters and digits, no spaces). If no plate is visible, reply with "NONE". Do not explain anything.',
            },
          ],
        },
      ],
      temperature: 0.1,
      top_p: 0.7,
      max_tokens: 1024,
      reasoning_budget: 512,
      stream: false,
    }),
  });

  if (!response.ok) {
    const errorText = await response.text().catch(() => 'Unknown error');

    if (response.status === 401 || response.status === 403) {
      throw new Error('Invalid NVIDIA API key. Please check your key in .env.local.');
    }
    if (response.status === 429) {
      throw new Error('Rate limit exceeded. Please wait and try again.');
    }
    throw new Error(`NVIDIA API error (${response.status}): ${errorText}`);
  }

  const data = await response.json();
  console.log('[LensTrace] NVIDIA response:', JSON.stringify(data, null, 2));

  const message = data.choices?.[0]?.message;
  const content = (message?.content ?? '').trim();
  const reasoning = (message?.reasoning_content ?? message?.reasoning ?? '').trim();

  // Try content first (the actual answer), then extract from reasoning
  let plateText = content;

  if (!plateText || plateText.toUpperCase() === 'NONE') {
    // Extract plate-like patterns from reasoning text
    if (reasoning) {
      // Look for Indian plate patterns in the reasoning
      const patterns = [
        /\b([A-Z]{2}\s?\d{2}\s?[A-Z]{1,2}\s?\d{4})\b/gi,
        /\b(\d{2}\s?BH\s?\d{4}\s?[A-Z]{2})\b/gi,
        /\b([A-Z]{2}\d{2}[A-Z]{1,2}\d{4})\b/gi,
        /\b([A-Z]{2}\s?\d{2}\s?[A-Z]{1,3}\s?\d{1,4})\b/gi,
      ];

      for (const pattern of patterns) {
        const match = reasoning.match(pattern);
        if (match && match[0]) {
          plateText = match[0];
          break;
        }
      }
    }
  }

  if (!plateText || plateText.toUpperCase() === 'NONE') {
    return { text: '', confidence: 0, raw: reasoning || content };
  }

  // Clean — only alphanumeric, uppercase
  const cleaned = plateText.replace(/[^A-Za-z0-9]/g, '').toUpperCase();

  // Confidence: plate-like length = high
  const confidence = cleaned.length >= 6 && cleaned.length <= 12 ? 88 : 45;

  return {
    text: cleaned,
    confidence,
    raw: plateText,
  };
}

/**
 * Reads ALL plates from a full image with multiple vehicles.
 * Sends the entire image and asks the model to list all visible plates.
 */
export async function readAllPlatesFromImage(canvas: HTMLCanvasElement): Promise<string[]> {
  const dataUrl = canvas.toDataURL('image/jpeg', 0.85);
  const base64Image = dataUrl.split(',')[1];

  const response = await fetch(NVIDIA_PROXY_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      model: 'nvidia/nemotron-3-nano-omni-30b-a3b-reasoning',
      messages: [
        {
          role: 'user',
          content: [
            {
              type: 'image_url',
              image_url: {
                url: `data:image/jpeg;base64,${base64Image}`,
              },
            },
            {
              type: 'text',
              text: 'List ALL vehicle registration number plates visible in this image. Return each plate on a new line, only the alphanumeric characters. If no plates visible, reply "NONE". No explanations.',
            },
          ],
        },
      ],
      temperature: 0.1,
      top_p: 0.7,
      max_tokens: 1024,
      reasoning_budget: 512,
      stream: false,
    }),
  });

  if (!response.ok) {
    return [];
  }

  const data = await response.json();
  const message = data.choices?.[0]?.message;
  const content = (message?.content ?? '').trim();
  const reasoning = (message?.reasoning_content ?? message?.reasoning ?? '').trim();
  const textToSearch = content || reasoning;

  if (!textToSearch || textToSearch.toUpperCase() === 'NONE') {
    return [];
  }

  // Extract all plate-like patterns from the response
  const platePatterns = [
    /\b[A-Z]{2}\s?\d{2}\s?[A-Z]{1,2}\s?\d{4}\b/gi,
    /\b\d{2}\s?BH\s?\d{4}\s?[A-Z]{2}\b/gi,
  ];

  const plates: string[] = [];
  for (const pattern of platePatterns) {
    const matches = textToSearch.matchAll(pattern);
    for (const match of matches) {
      const cleaned = match[0].replace(/[^A-Za-z0-9]/g, '').toUpperCase();
      if (cleaned.length >= 6 && !plates.includes(cleaned)) {
        plates.push(cleaned);
      }
    }
  }

  return plates;
}
