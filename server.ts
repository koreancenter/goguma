import express from "express";
import path from "path";
import fs from "fs";
import dns from "dns/promises";
import net from "net";
import { createServer as createViteServer } from "vite";
import { GoogleGenAI } from "@google/genai";
import cors from "cors";

async function startServer() {
  const app = express();
  const PORT = 3000;

  // Controlled CORS: permit same-origin, local preview, and trusted domains only
  app.use(cors({
    origin: (origin, callback) => {
      if (!origin) return callback(null, true);
      try {
        const url = new URL(origin);
        const host = url.hostname.toLowerCase();
        if (
          host === 'localhost' ||
          host === '127.0.0.1' ||
          host.endsWith('.run.app') ||
          host.endsWith('.goguma.app') ||
          host.endsWith('.indonesiacenter.net')
        ) {
          return callback(null, true);
        }
      } catch {}
      return callback(null, false);
    },
    credentials: true,
  }));
  app.use(express.json({ limit: '10mb' }));

  // Helper to create Gemini client (BYOK supported)
  const getGeminiClient = (customApiKey?: string) => {
    const key = customApiKey?.trim() || process.env.DEV_GEMINI_API_KEY || process.env.GEMINI_API_KEY || "";
    if (!key) return null;
    return new GoogleGenAI({ 
      apiKey: key,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        }
      }
    });
  };

  // Rate limiter to protect against automated quota exhaustion & DoS (45 requests / min per IP)
  const ipRateBuckets = new Map<string, { count: number; resetAt: number }>();
  const RATE_WINDOW_MS = 60 * 1000;
  const MAX_REQ_PER_WINDOW = 45;

  const aiRateLimiter = (req: express.Request, res: express.Response, next: express.NextFunction) => {
    const ip = req.ip || req.socket.remoteAddress || '127.0.0.1';
    const now = Date.now();
    const bucket = ipRateBuckets.get(ip);

    if (!bucket || now > bucket.resetAt) {
      ipRateBuckets.set(ip, { count: 1, resetAt: now + RATE_WINDOW_MS });
      return next();
    }

    if (bucket.count >= MAX_REQ_PER_WINDOW) {
      return res.status(429).json({
        error: "요청 한도 초과: 단시간 내 너무 많은 AI 요청이 발생했습니다. 1분 후 다시 시도해 주세요.",
        retryAfterMs: bucket.resetAt - now
      });
    }

    bucket.count += 1;
    next();
  };

  // API Route for Gemini (supports BYOK apiKey)
  app.post("/api/gemini", aiRateLimiter, async (req, res) => {
    try {
      const { model, contents, config, apiKey } = req.body;
      const ai = getGeminiClient(apiKey);
      
      if (!ai) {
        return res.status(400).json({ 
          error: "No Gemini API key provided. Please configure your personal Gemini API key in AI Settings (BYOK) or set GEMINI_API_KEY on the server." 
        });
      }

      const resolvedModel = !model || model === 'gemini-3.8-flash' ? 'gemini-4-hydrogen' : model;
      const response = await ai.models.generateContent({
        model: resolvedModel,
        contents,
        config
      });
      
      res.json({
        text: response.text,
        groundingMetadata: response.candidates?.[0]?.groundingMetadata || null,
        urlContextMetadata: (response.candidates?.[0] as any)?.urlContextMetadata || null,
      });
    } catch (error: any) {
      console.error("Gemini API Error:", error);
      
      let statusCode = 500;
      if (typeof error.status === 'number' && error.status >= 100 && error.status < 600) {
        statusCode = error.status;
      } else if (typeof error.code === 'number' && error.code >= 100 && error.code < 600) {
        statusCode = error.code;
      } else if (error.status === 'UNAVAILABLE' || error.message?.includes('503') || error.message?.includes('UNAVAILABLE')) {
        statusCode = 503;
      } else if (error.status === 'RESOURCE_EXHAUSTED' || error.message?.includes('429')) {
        statusCode = 429;
      } else if (error.status === 'INVALID_ARGUMENT' || error.message?.includes('400')) {
        statusCode = 400;
      }

      res.status(statusCode).json({ 
        error: error.message || "Internal Server Error",
        details: error.details
      });
    }
  });

  // Streaming SSE Route for Gemini with Thinking & Live token emission (supports BYOK apiKey)
  app.post("/api/gemini/stream", aiRateLimiter, async (req, res) => {
    try {
      const { model, contents, config, apiKey } = req.body;
      const ai = getGeminiClient(apiKey);

      if (!ai) {
        return res.status(400).json({ 
          error: "No Gemini API key provided. Please configure your personal Gemini API key in AI Settings (BYOK) or set GEMINI_API_KEY on the server." 
        });
      }

      res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
      res.setHeader('Cache-Control', 'no-cache, no-transform');
      res.setHeader('Connection', 'keep-alive');

      const resolvedModel = !model || model === 'gemini-3.8-flash' ? 'gemini-4-hydrogen' : model;
      const streamResponse = await ai.models.generateContentStream({
        model: resolvedModel,
        contents,
        config
      });

      for await (const chunk of streamResponse) {
        const text = chunk.text || "";
        if (text) {
          res.write(`data: ${JSON.stringify({ text })}\n\n`);
        }
      }

      res.write(`data: [DONE]\n\n`);
      res.end();
    } catch (error: any) {
      console.error("Gemini Streaming API Error:", error);
      if (!res.headersSent) {
        res.status(500).json({ error: error.message || "Internal Streaming Error" });
      } else {
        res.write(`data: ${JSON.stringify({ error: error.message || "Stream interrupted" })}\n\n`);
        res.end();
      }
    }
  });

  // Helper to validate loopback / local AI endpoints with blocked port protection (Article 2 of 07_SECURITY.md)
  const BLOCKED_INTERNAL_PORTS = new Set([
    20, 21, 22, 23, 25, 53, 80, 443, 110, 143, 389, 445, 636, 1433, 1521, 2049, 3306, 5432, 6379, 8080, 9200, 11211, 27017, 28017
  ]);

  const isAllowedLoopbackEndpoint = (urlStr: string): boolean => {
    try {
      const parsed = new URL(urlStr);
      const host = parsed.hostname.toLowerCase();
      const isLoopback = (
        host === 'localhost' ||
        host === '127.0.0.1' ||
        host === '::1' ||
        host.endsWith('.localhost')
      );
      if (!isLoopback) return false;

      const port = parsed.port ? parseInt(parsed.port, 10) : (parsed.protocol === 'https:' ? 443 : 80);
      if (isNaN(port) || port < 1 || port > 65535) return false;
      if (BLOCKED_INTERNAL_PORTS.has(port)) return false;

      return true;
    } catch {
      return false;
    }
  };

  // Ollama Models Tag Check
  app.get("/api/ollama/tags", async (req, res) => {
    try {
      const endpoint = ((req.query.endpoint as string) || "http://localhost:11434").replace(/\/$/, "");
      
      // Strict loopback check to prevent SSRF
      if (!isAllowedLoopbackEndpoint(endpoint)) {
        return res.status(400).json({ 
          error: "Security violation: Only local loopback endpoints (localhost, 127.0.0.1) are permitted for Ollama." 
        });
      }

      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 6000);

      const resp = await fetch(`${endpoint}/api/tags`, {
        signal: controller.signal
      });
      clearTimeout(timeout);

      if (!resp.ok) {
        return res.status(resp.status).json({ error: `Ollama returned HTTP ${resp.status}` });
      }

      const data = await resp.json();
      res.json(data);
    } catch (err: any) {
      res.status(502).json({
        error: `Cannot reach Ollama at ${req.query.endpoint || 'http://localhost:11434'}. Please verify that Ollama is running ('ollama serve') and accessible.`
      });
    }
  });

  // Ollama Chat/Generate Proxy
  app.post("/api/ollama/chat", aiRateLimiter, async (req, res) => {
    try {
      const { endpoint = "http://localhost:11434", model = "llama3.2", messages, stream = false, format } = req.body;
      const cleanEndpoint = endpoint.replace(/\/$/, "");

      // Strict loopback check to prevent SSRF
      if (!isAllowedLoopbackEndpoint(cleanEndpoint)) {
        return res.status(400).json({ 
          error: "Security violation: Only local loopback endpoints (localhost, 127.0.0.1) are permitted for Ollama." 
        });
      }

      const targetUrl = `${cleanEndpoint}/api/chat`;

      if (stream) {
        res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
        res.setHeader('Cache-Control', 'no-cache, no-transform');
        res.setHeader('Connection', 'keep-alive');

        const ollamaResp = await fetch(targetUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ model, messages, stream: true, format })
        });

        if (!ollamaResp.ok || !ollamaResp.body) {
          throw new Error(`Ollama returned status ${ollamaResp.status}`);
        }

        const reader = (ollamaResp.body as any).getReader();
        const decoder = new TextDecoder('utf-8');
        let buffer = '';

        while (true) {
          const { value, done } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const lines = buffer.split('\n');
          buffer = lines.pop() || '';

          for (const line of lines) {
            const trimmed = line.trim();
            if (!trimmed) continue;
            try {
              const parsed = JSON.parse(trimmed);
              const text = parsed.message?.content || parsed.response || "";
              if (text) {
                res.write(`data: ${JSON.stringify({ text })}\n\n`);
              }
            } catch {
              // ignore parse errors on incomplete chunks
            }
          }
        }
        res.write(`data: [DONE]\n\n`);
        res.end();
      } else {
        const ollamaResp = await fetch(targetUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ model, messages, stream: false, format })
        });

        if (!ollamaResp.ok) {
          const errText = await ollamaResp.text();
          return res.status(ollamaResp.status).json({ error: `Ollama error: ${errText}` });
        }

        const data: any = await ollamaResp.json();
        const text = data.message?.content || data.response || "";
        res.json({ text });
      }
    } catch (err: any) {
      console.error("Ollama proxy error:", err);
      if (!res.headersSent) {
        res.status(502).json({ error: err.message || "Failed to communicate with Ollama" });
      } else {
        res.write(`data: ${JSON.stringify({ error: err.message })}\n\n`);
        res.end();
      }
    }
  });

  // SSRF-safe public URL metadata & readable snippet extractor for Benchmark analysis
  const isPrivateOrRestrictedIp = (ipRaw: string): boolean => {
    const ip = ipRaw.replace(/^\[|\]$/g, '').toLowerCase();
    if (ip.startsWith('::ffff:')) {
      return isPrivateOrRestrictedIp(ip.slice(7));
    }
    const ipVer = net.isIP(ip);
    if (ipVer === 4) {
      const parts = ip.split('.').map(Number);
      if (parts.length !== 4 || parts.some((n) => Number.isNaN(n) || n < 0 || n > 255)) return true;
      const [a, b] = parts;
      if (a === 0 || a === 10 || a === 127) return true;
      if (a === 169 && b === 254) return true; // AWS/GCP link-local metadata
      if (a === 172 && b >= 16 && b <= 31) return true;
      if (a === 192 && b === 168) return true;
      if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT
      if (a >= 224) return true; // Multicast / reserved
      return false;
    }
    if (ipVer === 6) {
      if (ip === '::' || ip === '::1') return true;
      if (ip.startsWith('fc') || ip.startsWith('fd')) return true; // ULA fc00::/7
      if (ip.startsWith('fe8') || ip.startsWith('fe9') || ip.startsWith('fea') || ip.startsWith('feb')) return true; // Link-local fe80::/10
      if (ip.startsWith('ff')) return true; // Multicast
      return false;
    }
    return true;
  };

  const validatePublicBenchmarkUrl = async (rawUrl: string): Promise<URL> => {
    let parsed: URL;
    try {
      parsed = new URL(rawUrl.trim());
    } catch {
      throw new Error('유효한 URL 형식이 아닙니다. (예: https://example.com)');
    }
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      throw new Error('http:// 또는 https:// 주소만 분석할 수 있습니다.');
    }
    if (parsed.username || parsed.password) {
      throw new Error('인증 정보가 포함된 URL은 허용되지 않습니다.');
    }
    const hostname = parsed.hostname.toLowerCase().replace(/\.+$/, '');
    if (
      !hostname ||
      hostname === 'localhost' ||
      hostname.endsWith('.localhost') ||
      hostname.endsWith('.local') ||
      hostname.endsWith('.internal')
    ) {
      throw new Error('내부 또는 로컬 네트워크 주소는 조회할 수 없습니다.');
    }
    if (net.isIP(hostname)) {
      if (isPrivateOrRestrictedIp(hostname)) {
        throw new Error('사설 IP 또는 메타데이터 주소는 조회할 수 없습니다.');
      }
      return parsed;
    }
    const resolved = await dns.lookup(hostname, { all: true });
    if (!resolved || resolved.length === 0) {
      throw new Error('도메인 주소를 확인할 수 없습니다.');
    }
    for (const record of resolved) {
      if (isPrivateOrRestrictedIp(record.address)) {
        throw new Error('내부 네트워크로 연결되는 도메인은 조회할 수 없습니다.');
      }
    }
    return parsed;
  };

  const decodeBasicEntities = (str: string): string =>
    str
      .replace(/&nbsp;/gi, ' ')
      .replace(/&amp;/gi, '&')
      .replace(/&lt;/gi, '<')
      .replace(/&gt;/gi, '>')
      .replace(/&quot;/gi, '"')
      .replace(/&#39;|&#039;/gi, "'");

  app.post("/api/benchmark/inspect", aiRateLimiter, async (req, res) => {
    try {
      const { url } = req.body || {};
      if (typeof url !== 'string' || !url.trim() || url.length > 2048) {
        return res.status(400).json({ error: '분석할 사이트 URL을 정확히 입력해 주세요.' });
      }

      let currentUrl = await validatePublicBenchmarkUrl(url);
      let finalResp: globalThis.Response | null = null;
      const MAX_REDIRECTS = 3;

      for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 8000);
        try {
          const resp = await fetch(currentUrl.toString(), {
            method: 'GET',
            redirect: 'manual',
            signal: controller.signal,
            headers: {
              'User-Agent': 'Mozilla/5.0 (compatible; GogumaSpecResearch/1.0)',
              Accept: 'text/html,application/xhtml+xml,text/plain;q=0.9,*/*;q=0.5',
            },
          });

          if (resp.status >= 300 && resp.status < 400) {
            const loc = resp.headers.get('location');
            if (!loc || hop === MAX_REDIRECTS) {
              throw new Error('리다이렉트 한도를 초과했거나 이동 경로가 올바르지 않습니다.');
            }
            const nextTarget = new URL(loc, currentUrl);
            currentUrl = await validatePublicBenchmarkUrl(nextTarget.toString());
            continue;
          }

          finalResp = resp;
          break;
        } finally {
          clearTimeout(timeout);
        }
      }

      if (!finalResp || !finalResp.ok) {
        return res.status(502).json({
          error: `대상 사이트 응답 오류 (HTTP ${finalResp?.status || 'Unknown'}). 일부 사이트는 자동 접근을 차단할 수 있으므로 AI 검색 분석으로 대체할 수 있습니다.`,
        });
      }

      const contentType = (finalResp.headers.get('content-type') || '').toLowerCase();
      if (!contentType.includes('text/') && !contentType.includes('application/xhtml') && !contentType.includes('application/json')) {
        return res.status(400).json({ error: 'HTML 또는 텍스트 기반 웹페이지 URL만 분석할 수 있습니다.' });
      }

      const MAX_BYTES = 512 * 1024;
      let html = '';
      if (finalResp.body) {
        const reader = finalResp.body.getReader();
        const decoder = new TextDecoder('utf-8');
        let received = 0;
        while (true) {
          const { value, done } = await reader.read();
          if (done) break;
          if (value) {
            received += value.byteLength;
            html += decoder.decode(value, { stream: true });
            if (received >= MAX_BYTES) {
              await reader.cancel().catch(() => {});
              break;
            }
          }
        }
      } else {
        html = (await finalResp.text()).slice(0, MAX_BYTES);
      }

      const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
      const ogTitleMatch = html.match(/<meta[^>]+(?:property|name)=["']og:title["'][^>]+content=["']([^"']+)["']/i)
        || html.match(/<meta[^>]+content=["']([^"']+)["'][^>]+(?:property|name)=["']og:title["']/i);
      const metaDescMatch = html.match(/<meta[^>]+name=["']description["'][^>]+content=["']([^"']+)["']/i)
        || html.match(/<meta[^>]+content=["']([^"']+)["'][^>]+name=["']description["']/i)
        || html.match(/<meta[^>]+property=["']og:description["'][^>]+content=["']([^"']+)["']/i);

      const headings = Array.from(html.matchAll(/<h[1-3][^>]*>([\s\S]*?)<\/h[1-3]>/gi))
        .map((m) => decodeBasicEntities(m[1].replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim())
        .filter((h) => h.length >= 2 && h.length <= 140)
        .slice(0, 15);

      const strippedBody = decodeBasicEntities(
        html
          .replace(/<script[\s\S]*?<\/script>/gi, ' ')
          .replace(/<style[\s\S]*?<\/style>/gi, ' ')
          .replace(/<noscript[\s\S]*?<\/noscript>/gi, ' ')
          .replace(/<svg[\s\S]*?<\/svg>/gi, ' ')
          .replace(/<[^>]+>/g, ' ')
      )
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, 4000);

      res.json({
        url: currentUrl.toString(),
        title: decodeBasicEntities((ogTitleMatch?.[1] || titleMatch?.[1] || currentUrl.hostname).trim()),
        description: decodeBasicEntities((metaDescMatch?.[1] || '').trim()),
        headings: Array.from(new Set(headings)),
        textSnippet: strippedBody,
        fetchedAt: new Date().toISOString(),
      });
    } catch (err: any) {
      res.status(400).json({ error: err?.message || '사이트 정보를 가져오지 못했습니다.' });
    }
  });

  // Health check
  app.get("/api/health", (req, res) => {
    res.json({ status: "ok" });
  });

  // Explicit SEO endpoints (ensures crawlers never receive SPA HTML fallback)
  app.get("/robots.txt", (req, res) => {
    res.type("text/plain; charset=utf-8").send(`User-agent: *
Allow: /
Disallow: /api/

Sitemap: https://goguma.app/sitemap.xml
`);
  });

  app.get("/sitemap.xml", (req, res) => {
    const publicSitemap = path.join(process.cwd(), 'public', 'sitemap.xml');
    const distSitemap = path.join(process.cwd(), 'dist', 'sitemap.xml');
    res.type("application/xml; charset=utf-8");
    if (fs.existsSync(publicSitemap)) {
      res.sendFile(publicSitemap);
    } else if (fs.existsSync(distSitemap)) {
      res.sendFile(distSitemap);
    } else {
      res.status(404).send("Not Found");
    }
  });

  // Vite middleware for development vs static files in production
  const isDev = process.env.NODE_ENV !== "production" && (typeof __filename !== "undefined" ? !__filename.endsWith('.cjs') : true);
  if (isDev) {
    let viteInstance: Awaited<ReturnType<typeof createViteServer>> | null = null;
    const vitePromise = createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    })
      .then((vite) => {
        viteInstance = vite;
        return vite;
      })
      .catch((err) => {
        console.error('[Dev Server] Failed to initialize Vite middleware:', err);
        throw err;
      });

    app.use(async (req, res, next) => {
      try {
        const vite = viteInstance || (await vitePromise);
        vite.middlewares(req, res, next);
      } catch (err) {
        next(err);
      }
    });
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  const server = app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });

  process.on('uncaughtException', (err) => {
    console.error('[Dev Server] Uncaught exception:', err);
  });

  process.on('unhandledRejection', (reason) => {
    console.error('[Dev Server] Unhandled rejection:', reason);
  });

  const gracefulShutdown = () => {
    console.log('[Dev Server] Shutting down gracefully...');
    server.close(() => {
      process.exit(0);
    });
  };

  process.on('SIGTERM', gracefulShutdown);
  process.on('SIGINT', gracefulShutdown);
}

startServer().catch((err) => {
  console.error('[Dev Server] Startup failure:', err);
  process.exit(1);
});
