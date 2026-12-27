//apiAvatar
import express from "express";
import cors from "cors";
import dotenv from "dotenv";
import OpenAI from "openai";
import sharp from "sharp";
import axios from "axios";
import fs from "fs";
import path from "path";
import crypto from "crypto";
import { createServer } from "http";
import rateLimit from "express-rate-limit";
import { Server } from "socket.io";
import { createClient } from "@supabase/supabase-js";

dotenv.config();

console.log("\n=================================");
console.log("🚀 INICIANDO SERVIDOR");
console.log("=================================");

const app = express();
app.set("trust proxy", 1);
const PORT = process.env.PORT || 3000;
const httpServer = createServer(app);
const io = new Server(httpServer, {
  cors: { origin: "*", methods: ["GET", "POST", "DELETE"] }
});

// ========================================
// MIDDLEWARES
// ========================================

app.use(cors());

app.use(express.json({
  limit: "50mb"
}));

app.use(express.urlencoded({
  extended: true,
  limit: "50mb"
}));

// ========================================
// LOGS GLOBALES
// ========================================

app.use((req, res, next) => {
  console.log("\n=================================");
  console.log("📥 NUEVA PETICIÓN");
  console.log("=================================");
  console.log("Método:", req.method);
  console.log("URL:", req.originalUrl);
  console.log("Body:");
  console.log(req.body);
  console.log("=================================\n");
  next();
});

// ========================================
// VALIDAR API KEYS
// ========================================

if (process.env.OPENAI_API_KEY) {
  console.log("✅ OPENAI API KEY ENCONTRADA");
} else {
  console.log("❌ OPENAI API KEY NO ENCONTRADA");
}

if (process.env.XAI_API_KEY) {
  console.log("✅ XAI API KEY ENCONTRADA");
} else {
  console.log("❌ XAI API KEY NO ENCONTRADA");
}

// ========================================
// CLIENTE OPENAI
// ========================================

const openai = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY,
});

// ========================================
// CONFIG XAI
// ========================================

const XAI_API_URL = "https://api.x.ai/v1";

// ========================================
// UTILIDAD WEBP
// ========================================

async function convertirAWebp(buffer) {
  return await sharp(buffer)
    .webp({ quality: 85 })
    .toBuffer();
}

// ========================================
// UTILIDAD SLEEP
// ========================================

function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

// ========================================
// RUTAS BÁSICAS
// ========================================

app.get("/", (req, res) => {
  res.json({
    estado: "ok",
    mensaje: "Servidor funcionando correctamente"
  });
});

app.get("/test", (req, res) => {
  res.json({
    estado: "ok",
    mensaje: "Ruta test funcionando"
  });
});

// ========================================
// CHAT IA
// ========================================

app.post("/chat", async (req, res) => {
  try {
    const { mensaje } = req.body;
    if (!mensaje) {
      return res.status(400).json({ ok: false, error: "No se recibió mensaje" });
    }
    const response = await openai.responses.create({
      model: "gpt-5",
      input: mensaje
    });
    return res.json({ ok: true, respuesta: response.output_text });
  } catch (error) {
    console.log(error);
    return res.status(500).json({
      ok: false,
      error: "Error en chat",
      detalle: error.message
    });
  }
});

// ========================================
// GENERAR IMAGEN
// ========================================

app.post("/imagen", async (req, res) => {
  console.log("🎨 ENTRÓ A /imagen");
  try {
    const { prompt, size } = req.body;
    if (!prompt) {
      return res.status(400).json({ ok: false, error: "No se recibió prompt" });
    }
    const result = await openai.images.generate({
      model: "gpt-image-1",
      prompt,
      size: size || "1024x1024"
    });
    const image = result.data?.[0];
    if (!image) {
      return res.status(500).json({ ok: false, error: "No se generó imagen" });
    }
    let buffer;
    if (image.url) {
      const response = await axios.get(image.url, { responseType: "arraybuffer" });
      buffer = Buffer.from(response.data);
    }
    if (image.b64_json) {
      buffer = Buffer.from(image.b64_json, "base64");
    }
    if (!buffer) {
      return res.status(500).json({ ok: false, error: "No se pudo obtener buffer" });
    }
    const webpBuffer = await convertirAWebp(buffer);
    const webpBase64 = webpBuffer.toString("base64");
    console.log("✅ IMAGEN WEBP GENERADA");
    return res.json({ ok: true, formato: "webp", imagen: webpBase64 });
  } catch (error) {
    console.log(error);
    return res.status(500).json({
      ok: false,
      error: "Error generando imagen",
      detalle: error.message
    });
  }
});

// ========================================
// ANALIZAR IMAGEN
// ========================================

app.post("/analizar-imagen", async (req, res) => {
  try {
    const { imageUrl } = req.body;
    if (!imageUrl) {
      return res.status(400).json({ ok: false, error: "No se recibió imageUrl" });
    }
    const response = await openai.responses.create({
      model: "gpt-5",
      input: [
        {
          role: "user",
          content: [
            { type: "input_text", text: "Describe detalladamente esta imagen" },
            { type: "input_image", image_url: imageUrl }
          ]
        }
      ]
    });
    return res.json({ ok: true, analisis: response.output_text });
  } catch (error) {
    console.log(error);
    return res.status(500).json({
      ok: false,
      error: "Error analizando imagen",
      detalle: error.message
    });
  }
});

// ========================================
// GENERAR VIDEO CON GROK
// ========================================

app.post("/video", async (req, res) => {
  console.log("🎬 ENTRÓ A /video");
  try {
    const { imageUrl, prompt, duration } = req.body;
    if (!imageUrl) {
      return res.status(400).json({ ok: false, error: "No se recibió imageUrl" });
    }
    const finalPrompt =
      prompt ||
      `
      A cinematic ultra realistic human avatar.
      Natural body movement.
      Friendly facial expressions.
      Realistic lighting.
      Professional online seller.
      Smooth motion.
      High quality commercial video.
      `;
    console.log("🧠 PROMPT:");
    console.log(finalPrompt);

    const createResponse = await axios.post(
      `${XAI_API_URL}/videos/generations`,
      {
        model: "grok-imagine-video",
        prompt: finalPrompt,
        image: { url: imageUrl },
        duration: duration || 5
      },
      {
        headers: {
          Authorization: `Bearer ${process.env.XAI_API_KEY}`,
          "Content-Type": "application/json"
        }
      }
    );

    console.log("📡 RESPUESTA XAI:");
    console.log(createResponse.data);

    const requestId = createResponse.data.request_id;
    if (!requestId) {
      return res.status(500).json({ ok: false, error: "No se recibió request_id" });
    }
    console.log("🆔 REQUEST ID:");
    console.log(requestId);

    let completed = false;
    let failed = false;
    let videoUrl = null;

    while (!completed && !failed) {
      console.log("⏳ ESPERANDO VIDEO...");
      await sleep(5000);
      const pollResponse = await axios.get(
        `${XAI_API_URL}/videos/${requestId}`,
        {
          headers: { Authorization: `Bearer ${process.env.XAI_API_KEY}` }
        }
      );
      const data = pollResponse.data;
      console.log("📡 STATUS:");
      console.log(data);

      if (data.status === "done") {
        completed = true;
        videoUrl = data.video?.url;
      }
      if (data.status === "failed" || data.status === "expired") {
        failed = true;
      }
    }

    if (failed) {
      return res.status(500).json({ ok: false, error: "xAI no pudo generar el video" });
    }

    return res.json({ ok: true, provider: "xAI Grok Imagine", videoUrl });
  } catch (error) {
    console.log("\n❌ ERROR VIDEO ❌");
    console.log(error.response?.data || error.message || error);
    return res.status(500).json({
      ok: false,
      error: "Error generando video",
      detalle: error.response?.data || error.message
    });
  }
});

// ========================================
// HEALTH & UI-TARS DESKTOP 3.0 (GROK 4.7)
// ========================================

app.get("/api/health", (req, res) => {
  res.json({ status: "ok" });
});

app.post("/api/ui-tars/inspect-external", async (req, res) => {
  try {
    const { url } = req.body || {};
    if (!url || typeof url !== "string") {
      return res.status(400).json({ error: "URL válida requerida." });
    }
    const parsed = new URL(url);
    if (!["http:", "https:"].includes(parsed.protocol)) {
      return res.status(400).json({ error: "Solo se permiten URLs HTTP/HTTPS." });
    }
    const response = await axios.get(parsed.toString(), {
      timeout: 5000,
      headers: {
        "User-Agent": "Mozilla/5.0 (compatible; UITarsAgent/3.0)",
        Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
      },
      responseType: "text",
    });
    const html = typeof response.data === "string" ? response.data : "";
    const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
    const pageTitle = titleMatch
      ? titleMatch[1].replace(/\s+/g, " ").trim()
      : parsed.hostname;
    const stripped = html
      .replace(/<script[\s\S]*?<\/script>/gi, " ")
      .replace(/<style[\s\S]*?<\/style>/gi, " ")
      .replace(/<[^>]+>/g, " ")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 3500);

    return res.json({
      success: true,
      pageTitle,
      pageTextSummary: stripped,
    });
  } catch (err) {
    return res.json({
      success: false,
      pageTitle: "",
      pageTextSummary: "",
      error: err?.message || "No se pudo inspeccionar el sitio externo.",
    });
  }
});

const ALLOWED_ANNOTATION_TYPES = new Set([
  "line",
  "arrow",
  "box",
  "circle",
  "polyline",
  "text",
  "point",
]);

function sanitizeColor(raw, fallback) {
  if (typeof raw !== "string") return fallback;
  const trimmed = raw.trim();
  if (/^#[0-9a-fA-F]{6}$/.test(trimmed) || /^#[0-9a-fA-F]{3}$/.test(trimmed)) {
    return trimmed;
  }
  return fallback;
}

function clampCoord(val, fallback = 50) {
  const n = Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(2, Math.min(98, Number(n.toFixed(2))));
}

function sanitizeAnnotations(raw) {
  if (!Array.isArray(raw)) return [];
  const results = [];
  for (const item of raw.slice(0, 24)) {
    if (!item || typeof item !== "object") continue;
    const type = String(item.type || "").toLowerCase();
    if (!ALLOWED_ANNOTATION_TYPES.has(type)) continue;

    if (type === "line" || type === "arrow") {
      const defaultColor = type === "arrow" ? "#ef4444" : "#f59e0b";
      results.push({
        type,
        x1: clampCoord(item.x1, 25),
        y1: clampCoord(item.y1, 25),
        x2: clampCoord(item.x2, 75),
        y2: clampCoord(item.y2, 75),
        color: sanitizeColor(item.color, defaultColor),
        dashed: Boolean(item.dashed),
        label: item.label ? String(item.label).slice(0, 80) : undefined,
      });
    } else if (
      type === "polyline" &&
      Array.isArray(item.points) &&
      item.points.length >= 2
    ) {
      const pts = item.points.slice(0, 40).map((p) => ({
        x: clampCoord(p?.x ?? p?.[0], 50),
        y: clampCoord(p?.y ?? p?.[1], 50),
      }));
      if (pts.length >= 2) {
        results.push({
          type: "polyline",
          points: pts,
          color: sanitizeColor(item.color, "#f59e0b"),
          dashed: Boolean(item.dashed),
          label: item.label ? String(item.label).slice(0, 80) : undefined,
        });
      }
    } else if (type === "box" || type === "circle") {
      const width = Number(item.width);
      const height = Number(item.height);
      results.push({
        type,
        x: clampCoord(item.x, 50),
        y: clampCoord(item.y, 50),
        width: Number.isFinite(width)
          ? Math.max(4, Math.min(94, Number(width.toFixed(2))))
          : 20,
        height: Number.isFinite(height)
          ? Math.max(4, Math.min(94, Number(height.toFixed(2))))
          : 10,
        color: sanitizeColor(item.color, "#10b981"),
        label: item.label ? String(item.label).slice(0, 80) : undefined,
      });
    } else if (type === "text") {
      const text = String(item.text || item.label || "")
        .trim()
        .slice(0, 180);
      if (!text) continue;
      results.push({
        type: "text",
        x: clampCoord(item.x, 50),
        y: clampCoord(item.y, 20),
        text,
        color: sanitizeColor(item.color, "#38bdf8"),
      });
    } else if (type === "point") {
      results.push({
        type: "point",
        x: clampCoord(item.x, 50),
        y: clampCoord(item.y, 50),
        color: sanitizeColor(item.color, "#f59e0b"),
        label: item.label ? String(item.label).slice(0, 80) : undefined,
      });
    }
  }
  return results;
}

function solveGuiActionWithHeuristics(
  prompt,
  interactiveElements,
  currentUrl,
  pageTextSummary
) {
  const cleanPrompt = (prompt || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");

  if ((currentUrl || "").includes("google.com")) {
    const isSearchIntent =
      /(busca|buscar|buscame|casas|casa|laptops|telefono|precio|informacion|noticias|fotos|imagenes|investiga|viviendas)/i.test(
        prompt
      );
    if (isSearchIntent) {
      const queryTerm =
        prompt
          .replace(
            /^(por favor|ia|ui-tars|grok|oye|hola|busca|buscar|buscame|en google|google|porfa)\s+/gi,
            ""
          )
          .replace(/\b(en google|por favor|en pantalla|ahora)\b/gi, "")
          .trim() || "casas";

      return {
        thought: `Escribiendo "${queryTerm}" en el buscador de Google y ejecutando la consulta en tiempo real.`,
        action: "type",
        targetId: "google-search-input",
        xPercent: 50,
        yPercent: 44,
        inputValue: queryTerm,
        scrollDirection: "down",
        navigateUrl: `https://www.google.com/search?q=${encodeURIComponent(queryTerm)}&igu=1`,
        confidence: 0.98,
        answer: `Búsqueda de "${queryTerm}" ejecutada en Google. Mostrando los resultados en pantalla en tiempo real.`,
        annotations: [],
        done: true,
        provider: "xAI Grok 4.7",
      };
    }
  }

  const tokens = cleanPrompt
    .replace(
      /\b(selecciona|seleccionar|da|hace|haz|dar|presiona|presionar|clic|click|en|el|la|los|las|un|una|boton|button|por|favor|de|al|sobre)\b/g,
      " "
    )
    .replace(/[¿?¡!.,;:"]/g, " ")
    .trim()
    .split(/\s+/)
    .filter(Boolean);

  let bestMatch = null;
  let bestScore = 0;

  for (const el of interactiveElements) {
    const combined = `${el.text || ""} ${el.ariaLabel || ""} ${el.placeholder || ""} ${el.id}`
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "");
    let score = 0;
    for (const token of tokens) {
      if (token.length > 1 && combined.includes(token)) {
        score += 25 * token.length;
      }
    }
    if (el.inViewport) score += 15;
    if (score > bestScore) {
      bestScore = score;
      bestMatch = el;
    }
  }

  if (bestMatch && bestScore >= 20) {
    const elLabel = bestMatch.text || bestMatch.ariaLabel || bestMatch.tag;
    return {
      thought: `Elemento objetivo "${elLabel}" localizado en (${bestMatch.xPercent}%, ${bestMatch.yPercent}%).`,
      action: "click",
      targetId: bestMatch.id,
      xPercent: bestMatch.xPercent,
      yPercent: bestMatch.yPercent,
      inputValue: "",
      scrollDirection: "down",
      navigateUrl: "",
      confidence: 0.95,
      answer: `Acción completada sobre "${elLabel}".`,
      annotations: [
        {
          type: "box",
          x: bestMatch.xPercent,
          y: bestMatch.yPercent,
          width: Math.max(8, bestMatch.widthPercent || 16),
          height: Math.max(5, bestMatch.heightPercent || 7),
          color: "#10b981",
          label: elLabel,
        },
      ],
      done: true,
      provider: "xAI Grok Engine",
    };
  }

  return {
    thought: `Analizando el entorno activo en ${currentUrl}.`,
    action: "finish",
    targetId: null,
    xPercent: 50,
    yPercent: 50,
    inputValue: "",
    scrollDirection: "down",
    navigateUrl: "",
    confidence: 0.92,
    answer: `Análisis para "${prompt}": ${(pageTextSummary || "").slice(0, 320) || "Interfaz lista para interactuar."}`,
    annotations: [],
    done: true,
    provider: "xAI Grok Engine",
  };
}

app.post("/api/ui-tars/act", async (req, res) => {
  try {
    const {
      prompt,
      currentUrl,
      pageTitle,
      sameOriginAccessible,
      interactiveElements,
      pageTextSummary,
      stepHistory,
      selectedModel,
    } = req.body || {};

    if (!prompt || typeof prompt !== "string") {
      return res.status(400).json({ error: "El prompt de instrucción es requerido." });
    }

    const xaiKey = (process.env.XAI_API_KEY || process.env.GROK_API_KEY || "").trim();
    const compactElements = Array.isArray(interactiveElements)
      ? interactiveElements.slice(0, 90)
      : [];

    const systemInstruction = `Eres UI-TARS Desktop 3.0 impulsado por Grok 4.7 (xAI), un agente autónomo GUI en tiempo real.
Devuelve SIEMPRE un JSON válido con las claves exactas:
- "thought": string
- "action": "click" | "type" | "scroll" | "navigate" | "finish"
- "targetId": string | null
- "xPercent": number (0..100)
- "yPercent": number (0..100)
- "inputValue": string
- "scrollDirection": "down" | "up"
- "navigateUrl": string
- "confidence": number (0.5..0.99)
- "answer": string
- "annotations": array opcional con objetos de tipo "line", "polyline", "arrow", "box", "circle", "text" o "point" usando coordenadas 0..100 para hacer líneas, escribir texto, seleccionar y señalar objetos en pantalla según lo requiera la respuesta.
- "done": boolean
Si el usuario busca en Google (google.com), NUNCA te niegues: devuelve action: "type", targetId: "google-search-input", xPercent: 50, yPercent: 44, inputValue: término y navigateUrl: "https://www.google.com/search?q=" + encodeURIComponent(termino) + "&igu=1".`;

    const contextPayload = {
      userPrompt: prompt,
      selectedUiModel: selectedModel || "grok-4.7",
      currentUrl,
      pageTitle: pageTitle || "",
      sameOriginAccessible: Boolean(sameOriginAccessible),
      interactiveElements: compactElements,
      pageTextSummary:
        typeof pageTextSummary === "string" ? pageTextSummary.slice(0, 3500) : "",
      previousSteps: Array.isArray(stepHistory) ? stepHistory.slice(-6) : [],
    };

    let parsedDecision = null;

    if (xaiKey.startsWith("xai-")) {
      try {
        const chosenModel =
          selectedModel && String(selectedModel).includes("grok")
            ? selectedModel
            : "grok-4.7";

        const grokRes = await axios.post(
          `${XAI_API_URL}/chat/completions`,
          {
            model: chosenModel,
            messages: [
              { role: "system", content: systemInstruction },
              {
                role: "user",
                content: `Estado actual del entorno activo UI-TARS:\n${JSON.stringify(contextPayload)}`,
              },
            ],
            temperature: 0.2,
          },
          {
            headers: {
              Authorization: `Bearer ${xaiKey}`,
              "Content-Type": "application/json",
            },
            timeout: 25000,
          }
        );

        const rawContent = grokRes.data?.choices?.[0]?.message?.content || "";
        try {
          parsedDecision = JSON.parse(rawContent);
        } catch {
          const match = rawContent.match(/\{[\s\S]*\}/);
          if (match) parsedDecision = JSON.parse(match[0]);
        }
        if (parsedDecision) {
          parsedDecision.provider = "xAI Grok 4.7";
        }
      } catch (err) {
        console.warn("⚠️ Error llamando a xAI Grok:", err?.response?.data || err?.message);
        parsedDecision = null;
      }
    }

    if (!parsedDecision || typeof parsedDecision !== "object") {
      parsedDecision = solveGuiActionWithHeuristics(
        prompt,
        compactElements,
        currentUrl,
        pageTextSummary || ""
      );
    }

    const clampedX = Math.max(2, Math.min(98, Number(parsedDecision.xPercent ?? 50) || 50));
    const clampedY = Math.max(2, Math.min(98, Number(parsedDecision.yPercent ?? 50) || 50));

    return res.json({
      thought: String(parsedDecision.thought || "Analizando la interfaz activa."),
      action: ["click", "type", "scroll", "navigate", "finish"].includes(
        parsedDecision.action
      )
        ? parsedDecision.action
        : "finish",
      targetId: parsedDecision.targetId ? String(parsedDecision.targetId) : null,
      xPercent: clampedX,
      yPercent: clampedY,
      inputValue: String(parsedDecision.inputValue || ""),
      scrollDirection: parsedDecision.scrollDirection === "up" ? "up" : "down",
      navigateUrl: String(parsedDecision.navigateUrl || ""),
      confidence: Math.max(
        0.5,
        Math.min(0.99, Number(parsedDecision.confidence ?? 0.95) || 0.95)
      ),
      answer: String(parsedDecision.answer || parsedDecision.thought || "Acción procesada."),
      annotations: sanitizeAnnotations(parsedDecision.annotations),
      done: Boolean(parsedDecision.done),
      provider: String(parsedDecision.provider || "xAI Grok"),
    });
  } catch (error) {
    console.error("Error in /api/ui-tars/act:", error);
    return res.status(500).json({
      error: error?.message || "Error al procesar la acción de UI-TARS.",
    });
  }
});

// ========================================
// HERRAMIENTAS TI - PUENTE PYTHON & ESCRITORIO REMOTO
// ========================================

const DATA_DIR = path.resolve(process.cwd(), "data");
const STORE_FILE = path.join(DATA_DIR, "it_bridge_store.json");
const SUPABASE_URL = "https://stqthrzbvuqcavtsonba.supabase.co";
const SUPABASE_ANON_KEY = "sb_publishable_wCWbStazCktCFs1_RPAHuA_uQeg3CD5";
const MAX_TOKENS_PER_COMPANY = 5;
const MAX_DEVICES_PER_COMPANY = 250;
const BRIDGE_SESSION_TTL_SEC = 7200;
const BRIDGE_SESSION_PREFIX = "itb1";
const BRIDGE_SESSION_SECRET = process.env.IT_BRIDGE_SESSION_SECRET || "it_bridge_stable_secret_2026_newbank_secure_key";

const createServerSupabaseClient = () =>
  createClient(SUPABASE_URL, SUPABASE_ANON_KEY, { auth: { persistSession: false, autoRefreshToken: false } });

const hashToken = (token) => crypto.createHash("sha256").update(String(token || ""), "utf8").digest("hex");

const timingSafeHexEqual = (a, b) => {
  try {
    const ba = Buffer.from(a, "hex");
    const bb = Buffer.from(b, "hex");
    return ba.length > 0 && ba.length === bb.length && crypto.timingSafeEqual(ba, bb);
  } catch {
    return false;
  }
};

const safeStr = (val, maxLen = 160, fallback = "") =>
  val === null || val === undefined
    ? fallback
    : String(val).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, "").trim().slice(0, maxLen);

const safeNum = (val, min = 0, max = 1e9, fallback = 0) => {
  const n = Number(val);
  return Number.isFinite(n) ? Math.max(min, Math.min(max, Number(n.toFixed(2)))) : fallback;
};

const safeInt = (val, min = 0, max = 1e9, fallback = 0) => {
  const n = Math.round(Number(val));
  return Number.isFinite(n) ? Math.max(min, Math.min(max, n)) : fallback;
};

const isSafeId = (val) => typeof val === "string" && /^[a-zA-Z0-9_-]{3,120}$/.test(val.trim());

const isValidHttpUrl = (raw) => {
  try {
    const p = new URL(raw);
    return p.protocol === "http:" || p.protocol === "https:";
  } catch {
    return false;
  }
};

const slugifyFilename = (name) =>
  String(name || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "").slice(0, 40) || "empresa";

const loadStore = () => {
  try {
    if (fs.existsSync(STORE_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(STORE_FILE, "utf8"));
      if (parsed && typeof parsed === "object" && parsed.companies && typeof parsed.companies === "object") return parsed;
    }
  } catch {
    console.warn("⚠️ [IT Bridge] No se pudo leer el almacén previo, iniciando limpio.");
  }
  return { companies: {} };
};

let storeData = loadStore();
let persistTimer = null;

const persistStoreNow = () => {
  try {
    if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
    const tmpFile = `${STORE_FILE}.tmp`;
    fs.writeFileSync(tmpFile, JSON.stringify(storeData, null, 2), "utf8");
    fs.renameSync(tmpFile, STORE_FILE);
  } catch (err) {
    console.warn("⚠️ [IT Bridge] No se pudo guardar snapshot local:", err?.message || err);
  }
};

const schedulePersist = () => {
  if (persistTimer) return;
  persistTimer = setTimeout(() => {
    persistTimer = null;
    persistStoreNow();
  }, 1000);
};

const getCompanyStore = (companyId) => {
  if (!storeData.companies[companyId]) storeData.companies[companyId] = { token_hashes: [], devices: {} };
  return storeData.companies[companyId];
};

const computeIsOnline = (device, nowMs = Date.now()) => {
  if (!device?.online) return false;
  const lastMs = Date.parse(device.last_seen_at);
  if (!Number.isFinite(lastMs)) return false;
  const timeoutMs = Math.max(22000, Math.min(180000, (device.report_interval_sec || 5) * 3500));
  return nowMs - lastMs <= timeoutMs;
};

const formatDeviceForClient = (device, nowMs = Date.now()) => {
  const onlineNow = computeIsOnline(device, nowMs);
  return { ...device, online: onlineNow, status: onlineNow ? "Funcional (En línea)" : "Desconectado (Offline)" };
};

const isSha256Hex = (val) => typeof val === "string" && /^[a-f0-9]{64}$/i.test(val.trim());

const signBridgeSessionToken = (userId, companyId) => {
  const expSec = Math.floor(Date.now() / 1000) + BRIDGE_SESSION_TTL_SEC;
  const payloadB64 = Buffer.from(JSON.stringify({ sub: userId, cid: companyId, exp: expSec }), "utf8").toString("base64url");
  const sigB64 = crypto.createHmac("sha256", BRIDGE_SESSION_SECRET).update(`${BRIDGE_SESSION_PREFIX}.${payloadB64}`, "utf8").digest("base64url");
  return { token: `${BRIDGE_SESSION_PREFIX}.${payloadB64}.${sigB64}`, expMs: expSec * 1000 };
};

const verifyBridgeSessionToken = (rawToken, expectedCompanyId) => {
  const parts = String(rawToken || "").split(".");
  if (parts.length !== 3 || parts[0] !== BRIDGE_SESSION_PREFIX || !parts[1] || !parts[2]) return null;
  const expectedSigHex = crypto.createHmac("sha256", BRIDGE_SESSION_SECRET).update(`${BRIDGE_SESSION_PREFIX}.${parts[1]}`, "utf8").digest("hex");
  let providedSigHex = "";
  try {
    providedSigHex = Buffer.from(parts[2], "base64url").toString("hex");
  } catch {
    return null;
  }
  if (!timingSafeHexEqual(providedSigHex, expectedSigHex)) return null;
  try {
    const p = JSON.parse(Buffer.from(parts[1], "base64url").toString("utf8"));
    if (!p || typeof p.sub !== "string" || typeof p.cid !== "string" || typeof p.exp !== "number" || p.exp <= Math.floor(Date.now() / 1000) || p.cid !== expectedCompanyId || !isSafeId(p.sub)) {
      return null;
    }
    return { userId: p.sub, companyId: p.cid };
  } catch {
    return null;
  }
};

const verifySupabaseCompanyOwner = async (accessToken, companyId) => {
  if (!accessToken || accessToken.trim().length < 20) {
    return { ok: false, status: 401, error: "Sesión requerida para acceder al puente de Herramientas TI." };
  }
  if (!isSafeId(companyId)) return { ok: false, status: 400, error: "Identificador de empresa inválido." };
  const trimmedToken = accessToken.trim();

  if (trimmedToken.startsWith(`${BRIDGE_SESSION_PREFIX}.`)) {
    const claims = verifyBridgeSessionToken(trimmedToken, companyId);
    if (!claims) return { ok: false, status: 401, error: "Sesión del puente expirada o inválida. Reintentando..." };
    try {
      const { data: company } = await createServerSupabaseClient()
        .from("it_companies").select("id, name, owner_id").eq("id", companyId).maybeSingle();
      const companyName = company?.name ? safeStr(company.name, 120, "Empresa") : "Empresa";
      return { ok: true, userId: claims.userId, companyName };
    } catch {
      return { ok: true, userId: claims.userId, companyName: "Empresa" };
    }
  }

  try {
    const userClient = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      global: { headers: { Authorization: `Bearer ${trimmedToken}` } },
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data: userData, error: userErr } = await userClient.auth.getUser(trimmedToken);
    if (userErr || !userData?.user?.id) return { ok: false, status: 401, error: "Token de sesión inválido o expirado." };
    const authUserId = userData.user.id;
    const authEmail = safeStr(userData.user.email, 160).toLowerCase();
    const { data: company, error: compErr } = await userClient.from("it_companies").select("id, name, owner_id").eq("id", companyId).maybeSingle();
    if (compErr || !company) return { ok: false, status: 403, error: "No tienes permiso sobre esta empresa." };
    if (company.owner_id === authUserId) return { ok: true, userId: authUserId, companyName: safeStr(company.name, 120, "Empresa") };
    if (authEmail) {
      const { data: ownerProf } = await userClient.from("profiles").select("id, email").eq("id", company.owner_id).maybeSingle();
      if (ownerProf && safeStr(ownerProf.email, 160).toLowerCase() === authEmail) {
        return { ok: true, userId: ownerProf.id, companyName: safeStr(company.name, 120, "Empresa") };
      }
    }
    return { ok: false, status: 403, error: "No tienes permiso sobre esta empresa." };
  } catch {
    return { ok: false, status: 401, error: "Error al verificar permisos de usuario." };
  }
};

const extractBearerToken = (req) => {
  const h = req.headers.authorization;
  return typeof h === "string" && h.toLowerCase().startsWith("bearer ") ? h.slice(7).trim() : undefined;
};

const verifyBridgeTokenForCompany = (companyId, rawToken) => {
  if (!rawToken || rawToken.trim().length < 16 || !isSafeId(companyId)) return false;
  const cs = storeData.companies[companyId];
  if (!cs || !Array.isArray(cs.token_hashes) || cs.token_hashes.length === 0) return false;
  const incomingHash = hashToken(rawToken.trim());
  return cs.token_hashes.some((stored) => timingSafeHexEqual(stored, incomingHash));
};

const sanitizeDevicePayload = (body, companyId, existing) => {
  if (!body || typeof body !== "object") return null;
  const rawDeviceId = safeStr(body.device_id, 96);
  if (!/^[a-zA-Z0-9_-]{4,96}$/.test(rawDeviceId)) return null;
  const nowIso = new Date().toISOString();
  const isOfflineSignal = body.action === "offline";
  const disks = Array.isArray(body.disks)
    ? body.disks.slice(0, 12).map((d) => ({
        mount: safeStr(d?.mount, 64, "/"), device: safeStr(d?.device, 80, ""), fstype: safeStr(d?.fstype, 32, ""),
        total_gb: safeNum(d?.total_gb, 0, 1e6), used_gb: safeNum(d?.used_gb, 0, 1e6), free_gb: safeNum(d?.free_gb, 0, 1e6), percent: safeNum(d?.percent, 0, 100),
      }))
    : existing?.disks || [];
  const ramModules = Array.isArray(body.ram_modules)
    ? body.ram_modules.slice(0, 16).map((m) => ({
        type: safeStr(m?.type, 40, "RAM"), capacity: safeStr(m?.capacity, 24, ""), speed: safeStr(m?.speed, 32, ""),
        serial: safeStr(m?.serial, 64, ""), manufacturer: safeStr(m?.manufacturer, 64, ""),
      }))
    : existing?.ram_modules || [];
  const interfaces = Array.isArray(body.interfaces)
    ? body.interfaces.slice(0, 12).map((i) => ({
        name: safeStr(i?.name, 64, "eth"), ip: safeStr(i?.ip, 64, ""), mac: safeStr(i?.mac, 40, ""), mask: safeStr(i?.mask, 64, ""),
      }))
    : existing?.interfaces || [];
  const physicalDisks = Array.isArray(body.physical_disks)
    ? body.physical_disks.slice(0, 16).map((pd) => ({
        model: safeStr(pd?.model, 120, "Disco físico"), media_type: safeStr(pd?.media_type, 32, "SSD/HDD"),
        bus_type: safeStr(pd?.bus_type, 32, ""), size_gb: safeNum(pd?.size_gb, 0, 1e6),
        serial: safeStr(pd?.serial, 80, ""), health_status: safeStr(pd?.health_status, 32, "OK"), speed_hint: safeStr(pd?.speed_hint, 64, ""),
      }))
    : existing?.physical_disks || [];
  const gpuDetails = Array.isArray(body.gpu_details)
    ? body.gpu_details.slice(0, 8).map((g) => ({
        name: safeStr(g?.name, 120, "Adaptador gráfico"), gpu_type: safeStr(g?.gpu_type, 32, "Integrada"),
        vram_gb: g?.vram_gb == null ? null : safeNum(g.vram_gb, 0, 512), driver_version: safeStr(g?.driver_version, 48, ""),
        resolution: safeStr(g?.resolution, 40, ""), status: safeStr(g?.status, 32, "OK"),
      }))
    : existing?.gpu_details || [];
  const rawMb = body.motherboard;
  const motherboard = rawMb && typeof rawMb === "object"
    ? {
        manufacturer: safeStr(rawMb.manufacturer, 64), product: safeStr(rawMb.product, 120), serial: safeStr(rawMb.serial, 80),
        bios_vendor: safeStr(rawMb.bios_vendor, 64), bios_version: safeStr(rawMb.bios_version, 64), bios_date: safeStr(rawMb.bios_date, 32), firmware_mode: safeStr(rawMb.firmware_mode, 32),
      }
    : existing?.motherboard || {};
  const rawChassis = body.chassis;
  const chassis = rawChassis && typeof rawChassis === "object"
    ? { chassis_type: safeStr(rawChassis.chassis_type, 40), manufacturer: safeStr(rawChassis.manufacturer, 64), serial: safeStr(rawChassis.serial, 80), asset_tag: safeStr(rawChassis.asset_tag, 64) }
    : existing?.chassis || {};
  const rawPt = body.power_thermal;
  const powerThermal = rawPt && typeof rawPt === "object"
    ? {
        power_source: safeStr(rawPt.power_source, 48), power_plan: safeStr(rawPt.power_plan, 64),
        battery_status: safeStr(rawPt.battery_status, 48), battery_health: safeStr(rawPt.battery_health, 48), cooling_status: safeStr(rawPt.cooling_status, 48),
        temps_celsius: Array.isArray(rawPt.temps_celsius) ? rawPt.temps_celsius.slice(0, 8).map((t) => ({ label: safeStr(t?.label, 48, "Sensor"), temp_c: safeNum(t?.temp_c, -40, 150) })) : [],
        fans_rpm: Array.isArray(rawPt.fans_rpm) ? rawPt.fans_rpm.slice(0, 6).map((f) => ({ label: safeStr(f?.label, 48, "Ventilador"), rpm: safeInt(f?.rpm, 0, 20000) })) : [],
      }
    : existing?.power_thermal || {};
  const sanitizePeripherals = (arr) =>
    Array.isArray(arr) ? arr.slice(0, 24).map((p) => ({ name: safeStr(p?.name, 120), category: safeStr(p?.category, 40), detail: safeStr(p?.detail, 80), status: safeStr(p?.status, 32, "OK") })).filter((p) => p.name) : [];
  const rawPer = body.peripherals;
  const peripherals = rawPer && typeof rawPer === "object"
    ? { input: sanitizePeripherals(rawPer.input), output: sanitizePeripherals(rawPer.output), mixed_network: sanitizePeripherals(rawPer.mixed_network) }
    : existing?.peripherals || { input: [], output: [], mixed_network: [] };
  const drivers = Array.isArray(body.drivers)
    ? body.drivers.slice(0, 60).map((d) => ({ name: safeStr(d?.name, 110), device_class: safeStr(d?.device_class, 48), version: safeStr(d?.version, 40), provider: safeStr(d?.provider, 64), status: safeStr(d?.status, 32, "OK") })).filter((d) => d.name)
    : existing?.drivers || [];
  const installedApps = Array.isArray(body.installed_apps)
    ? body.installed_apps.slice(0, 120).map((a) => ({ name: safeStr(a?.name, 110), version: safeStr(a?.version, 40), publisher: safeStr(a?.publisher, 64), category: safeStr(a?.category, 32, "Otros") })).filter((a) => a.name)
    : existing?.installed_apps || [];
  const topProcesses = Array.isArray(body.top_processes)
    ? body.top_processes.slice(0, 8).map((p) => ({ name: safeStr(p?.name, 80), cpu_percent: safeNum(p?.cpu_percent, 0, 1000), mem_percent: safeNum(p?.mem_percent, 0, 100) })).filter((p) => p.name)
    : existing?.top_processes || [];
  const rawType = safeStr(body.device_type, 24, existing?.device_type || "PC");
  const deviceType = rawType === "Laptop" || rawType === "Servidor" ? rawType : "PC";
  const bpRaw = body.battery_percent;
  return {
    device_id: rawDeviceId, company_id: companyId,
    section_id: safeStr(body.section_id, 100, existing?.section_id || ""), section_name: safeStr(body.section_name, 100, existing?.section_name || ""),
    responsible: safeStr(body.responsible, 120, existing?.responsible || "Sin asignar"), hostname: safeStr(body.hostname, 120, existing?.hostname || rawDeviceId),
    device_type: deviceType, brand: safeStr(body.brand, 80, existing?.brand || "Genérico"), model: safeStr(body.model, 120, existing?.model || "Equipo"), serial: safeStr(body.serial, 100, existing?.serial || ""),
    os_name: safeStr(body.os_name, 80, existing?.os_name || ""), os_version: safeStr(body.os_version, 120, existing?.os_version || ""), os_build: safeStr(body.os_build, 80, existing?.os_build || ""), os_arch: safeStr(body.os_arch, 32, existing?.os_arch || ""), os_user: safeStr(body.os_user, 80, existing?.os_user || ""),
    cpu_model: safeStr(body.cpu_model, 140, existing?.cpu_model || ""), cpu_cores: safeInt(body.cpu_cores, 1, 1024, existing?.cpu_cores || 1), cpu_logical: safeInt(body.cpu_logical, 1, 2048, existing?.cpu_logical || 1),
    cpu_max_mhz: body.cpu_max_mhz == null || body.cpu_max_mhz === "" ? existing?.cpu_max_mhz ?? null : safeNum(body.cpu_max_mhz, 0, 20000),
    cpu_current_mhz: body.cpu_current_mhz == null || body.cpu_current_mhz === "" ? existing?.cpu_current_mhz ?? null : safeNum(body.cpu_current_mhz, 0, 20000),
    cpu_percent: safeNum(body.cpu_percent, 0, 100, existing?.cpu_percent || 0),
    ram_total_gb: safeNum(body.ram_total_gb, 0, 65536, existing?.ram_total_gb || 0), ram_used_gb: safeNum(body.ram_used_gb, 0, 65536, existing?.ram_used_gb || 0), ram_free_gb: safeNum(body.ram_free_gb, 0, 65536, existing?.ram_free_gb || 0), ram_percent: safeNum(body.ram_percent, 0, 100, existing?.ram_percent || 0),
    ram_modules: ramModules, disks, physical_disks: physicalDisks,
    gpu: safeStr(body.gpu, 140, existing?.gpu || ""), gpu_details: gpuDetails, motherboard, chassis, power_thermal: powerThermal, peripherals, drivers, installed_apps: installedApps,
    ip: safeStr(body.ip, 64, existing?.ip || ""), mac: safeStr(body.mac, 40, existing?.mac || ""), mask: safeStr(body.mask, 64, existing?.mask || ""), gateway: safeStr(body.gateway, 64, existing?.gateway || ""), dns: safeStr(body.dns, 160, existing?.dns || ""), interfaces,
    battery_percent: bpRaw == null || bpRaw === "" ? existing?.battery_percent ?? null : safeNum(bpRaw, 0, 100),
    battery_plugged: body.battery_plugged == null ? existing?.battery_plugged ?? null : Boolean(body.battery_plugged),
    uptime_seconds: safeInt(body.uptime_seconds, 0, 1e9, existing?.uptime_seconds || 0), top_processes: topProcesses,
    python_version: safeStr(body.python_version, 40, existing?.python_version || ""), agent_version: safeStr(body.agent_version, 24, "3.2.0"),
    has_psutil: Boolean(body.has_psutil), report_interval_sec: safeInt(body.report_interval_sec, 2, 300, existing?.report_interval_sec || 5),
    online: !isOfflineSignal, status: isOfflineSignal ? "Desconectado (Offline)" : "Funcional (En línea)",
    last_seen_at: nowIso, first_seen_at: existing?.first_seen_at || nowIso, inventory_updated_at: safeStr(body.inventory_updated_at, 40, existing?.inventory_updated_at || nowIso),
  };
};

const buildPythonBridgeScript = (config) => {
  const encodedConfigLiteral = JSON.stringify(
    JSON.stringify({
      server_url: config.serverUrl.replace(/\/+$/, ""),
      supabase_url: SUPABASE_URL,
      supabase_key: SUPABASE_ANON_KEY,
      company_id: config.companyId,
      company_name: config.companyName,
      section_id: config.sectionId,
      section_name: config.sectionName,
      default_responsible: config.defaultResponsible,
      bridge_token: config.bridgeToken,
      bridge_token_id: hashToken(config.bridgeToken).slice(0, 16),
      interval_sec: config.intervalSec,
      allow_remote_control: config.allowRemoteControl !== false,
    })
  );

  return `#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Puente de Inventario TI y Escritorio Remoto (v3.2.0) - Herramientas TI
Empresa: ${String(config.companyName || "Empresa").replace(/[\r\n]+/g, " ")}
Uso: python puente_inventario_ti.py [--console] [--stop]
Windows, macOS, Linux (X11/Wayland) y Android (Termux).
"""
import base64, csv, ctypes, datetime, getpass, hashlib, io, json, os, platform, re, shutil, signal, socket, subprocess, sys, tempfile, threading, time, urllib.error, urllib.parse, urllib.request, uuid, webbrowser

try:
    import psutil
    HAS_PSUTIL = True
except Exception:
    psutil = None
    HAS_PSUTIL = False
try:
    import mss
    HAS_MSS = True
except Exception:
    mss = None
    HAS_MSS = False
try:
    from PIL import Image, ImageGrab
    HAS_PIL = True
except Exception:
    Image = ImageGrab = None
    HAS_PIL = False
try:
    import pyautogui
    pyautogui.FAILSAFE = False
    pyautogui.PAUSE = 0
    HAS_PYAUTOGUI = True
except Exception:
    pyautogui = None
    HAS_PYAUTOGUI = False

CONFIG = json.loads(${encodedConfigLiteral})
AGENT_VERSION = "3.2.0"
RUNNING = True
REMOTE_FRAME_SEQ = 0
REMOTE_HANDLED_IDS = []
REMOTE_LAST_FRAME_AT = 0.0
REMOTE_CACHED_CAPS = None
REMOTE_LAST_CAPTURE_ERROR = ""
REMOTE_LAST_ERR_LOG_AT = 0.0
_DPI_READY = False
_QUIET_INPUT = ("mouse_move","mouse_click","mouse_drag","mouse_scroll","key_press","key_combo","input_batch","screenshot")

def _is_android():
    sp = f"{sys.executable} {os.environ.get('PREFIX','')} {os.environ.get('HOME','')}".lower()
    return ("android" in sp or "com.termux" in sp or bool(os.environ.get("ANDROID_ROOT")) or bool(os.environ.get("ANDROID_DATA")) or bool(os.environ.get("TERMUX_VERSION")) or os.path.isdir("/system/bin"))

def _linux_gui_env():
    env = os.environ.copy()
    if platform.system() != "Linux" or _is_android(): return env
    uid = os.getuid() if hasattr(os, "getuid") else 1000
    rt = env.get("XDG_RUNTIME_DIR") or f"/run/user/{uid}"
    if os.path.isdir(rt):
        env.setdefault("XDG_RUNTIME_DIR", rt)
        if not env.get("WAYLAND_DISPLAY"):
            for i in range(4):
                if os.path.exists(os.path.join(rt, f"wayland-{i}")): env["WAYLAND_DISPLAY"] = f"wayland-{i}"; break
    if not env.get("DISPLAY"):
        for d in range(10):
            if os.path.exists(f"/tmp/.X11-unix/X{d}"): env["DISPLAY"] = f":{d}"; break
        env.setdefault("DISPLAY", ":0")
    if not env.get("XAUTHORITY"):
        h = os.path.expanduser("~")
        for c in (os.path.join(h,".Xauthority"), os.path.join(rt,"gdm","Xauthority")):
            if os.path.exists(c): env["XAUTHORITY"] = c; break
    if not env.get("DBUS_SESSION_BUS_ADDRESS") and os.path.exists(os.path.join(rt, "bus")):
        env["DBUS_SESSION_BUS_ADDRESS"] = f"unix:path={os.path.join(rt, 'bus')}"
    return env

def _ensure_win_dpi_aware():
    global _DPI_READY
    if _DPI_READY or platform.system() != "Windows": return
    _DPI_READY = True
    try: ctypes.windll.shcore.SetProcessDpiAwareness(2)
    except Exception:
        try: ctypes.windll.user32.SetProcessDPIAware()
        except Exception: pass

def handle_stop(signum, frame):
    global RUNNING
    RUNNING = False
signal.signal(signal.SIGINT, handle_stop)
if hasattr(signal, "SIGTERM"): signal.signal(signal.SIGTERM, handle_stop)

def run_cmd(cmd, timeout=5):
    try:
        cf = getattr(subprocess, "CREATE_NO_WINDOW", 0) if os.name == "nt" else 0
        p = subprocess.run(cmd, stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True, timeout=timeout, encoding="utf-8", errors="ignore", creationflags=cf)
        return p.stdout.strip()
    except Exception:
        return ""

def run_ps(script, timeout=7): return run_cmd(["powershell", "-NoProfile", "-NonInteractive", "-Command", script], timeout=timeout)
def run_ps_json(script, timeout=8):
    raw = run_ps(script, timeout=timeout)
    if not raw: return None
    try: return json.loads(raw)
    except Exception: return None
def read_text_file(p):
    try:
        with open(p, "r", encoding="utf-8", errors="ignore") as f: return f.read().strip()
    except Exception: return ""
def format_mac(raw_int): h = f"{raw_int:012x}"; return ":".join(h[i:i+2] for i in range(0,12,2)).upper()
def get_primary_ip():
    try:
        s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM); s.connect(("8.8.8.8", 80)); ip = s.getsockname()[0]; s.close(); return ip
    except Exception:
        try: return socket.gethostbyname(socket.gethostname())
        except Exception: return "127.0.0.1"

def _clean_placeholder(v): s = str(v or "").strip(); return "" if s.lower() in ("to be filled by o.e.m.","system product name","system manufacturer","default string","none","n/a","0123456789") else s
def _as_list(v): return [] if v is None else (v if isinstance(v, list) else [v])
def _classify_app_category(name):
    n = str(name or "").lower()
    if any(w in n for w in ("chrome","edge","firefox","brave","opera")): return "Navegador"
    if any(w in n for w in ("office","word","excel","powerpoint","libreoffice","acrobat","pdf")): return "Ofimática"
    if any(w in n for w in ("teams","zoom","slack","discord","outlook","whatsapp","meet")): return "Comunicación"
    if any(w in n for w in ("python","code","git","docker","node","jdk","studio","postgres","mysql")): return "Desarrollo"
    if any(w in n for w in ("antivirus","defender","kaspersky","eset","norton","vpn","anydesk","teamviewer")): return "Seguridad / Soporte"
    return "Otros"
def _storage_speed_hint(mt):
    u = str(mt or "").upper()
    return "NVMe PCIe (~2000-7000 MB/s)" if "NVME" in u else ("SATA SSD (~500 MB/s)" if "SSD" in u else ("HDD mecánico (~120 MB/s)" if "HDD" in u else ""))
def _map_win_chassis(codes):
    c = _as_list(codes)[0] if codes else 0
    try: c = int(c)
    except Exception: c = 0
    if c in (8,9,10,11,12,14,18,21,30,31,32): return "Laptop / Portátil"
    if c in (3,4,5,6,7,13,15,16,35): return "Desktop / Torre"
    if c in (17,23,28,29): return "Servidor / Rack"
    return "Equipo"

def collect_peripherals_and_software():
    sn = platform.system()
    res = {"os_build":"","physical_disks":[],"gpu_details":[],"motherboard":{"manufacturer":"","product":"","serial":"","bios_vendor":"","bios_version":"","bios_date":"","firmware_mode":""},"chassis":{"chassis_type":"","manufacturer":"","serial":"","asset_tag":""},"power_plan":"","battery_health":"","peripherals":{"input":[],"output":[],"mixed_network":[]},"drivers":[],"installed_apps":[]}
    if sn == "Windows":
        ps = r"""
        $ErrorActionPreference='SilentlyContinue'
        $os=Get-CimInstance Win32_OperatingSystem|Select-Object Caption,Version,BuildNumber,OSArchitecture
        $mb=Get-CimInstance Win32_BaseBoard|Select-Object Manufacturer,Product,SerialNumber
        $bios=Get-CimInstance Win32_BIOS|Select-Object Manufacturer,SMBIOSBIOSVersion,ReleaseDate
        $enc=Get-CimInstance Win32_SystemEnclosure|Select-Object -First 1 Manufacturer,SerialNumber,SMBIOSAssetTag,ChassisTypes
        $pd=Get-PhysicalDisk|Select-Object FriendlyName,MediaType,BusType,Size,SerialNumber,HealthStatus
        $gpu=Get-CimInstance Win32_VideoController|Select-Object Name,AdapterRAM,DriverVersion,VideoProcessor,CurrentHorizontalResolution,CurrentVerticalResolution,Status
        $pnp=Get-CimInstance Win32_PnPEntity|Where-Object {$_.Status -eq 'OK' -and $_.PNPClass -in @('Keyboard','Mouse','Camera','Image','AudioEndpoint','MEDIA','Monitor','Printer','USB','HIDClass','Bluetooth','Net')} | Select-Object -First 90 Name,PNPClass,Manufacturer
        $prn=Get-CimInstance Win32_Printer|Select-Object -First 15 Name,PortName,PrinterStatus,Default
        $drv=Get-CimInstance Win32_PnPSignedDriver|Where-Object {$_.DeviceName -and $_.DeviceClass -in @('DISPLAY','NET','MEDIA','DISKDRIVE','USB','BLUETOOTH','KEYBOARD','MOUSE','HIDCLASS','SYSTEM','PROCESSOR')} | Select-Object -First 60 DeviceName,DeviceClass,DriverVersion,Manufacturer
        $apps=@(); foreach($rp in @('HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\Uninstall\*','HKLM:\SOFTWARE\WOW6432Node\Microsoft\Windows\CurrentVersion\Uninstall\*','HKCU:\SOFTWARE\Microsoft\Windows\CurrentVersion\Uninstall\*')){ $apps += Get-ItemProperty $rp -ErrorAction SilentlyContinue | Where-Object {$_.DisplayName} | Select-Object DisplayName,DisplayVersion,Publisher }
        $apps = $apps | Sort-Object DisplayName -Unique | Select-Object -First 120
        $pp = (powercfg /getactivescheme 2>$null) -join ' '
        $fw = if (Test-Path 'HKLM:\SYSTEM\CurrentControlSet\Control\SecureBoot\State') { 'UEFI' } else { 'BIOS/Legacy' }
        @{os=$os;mb=$mb;bios=$bios;enc=$enc;pd=$pd;gpu=$gpu;pnp=$pnp;prn=$prn;drv=$drv;apps=$apps;pp=$pp;fw=$fw} | ConvertTo-Json -Depth 4 -Compress
        """
        d = run_ps_json(ps, timeout=18)
        if isinstance(d, dict):
            os_o = d.get("os")
            if isinstance(os_o, dict): res["os_build"] = f"{os_o.get('Version') or ''} (Build {os_o.get('BuildNumber') or ''})".strip()[:80]
            mb = d.get("mb")
            if isinstance(mb, dict): res["motherboard"].update({"manufacturer": _clean_placeholder(mb.get("Manufacturer")), "product": _clean_placeholder(mb.get("Product")), "serial": _clean_placeholder(mb.get("SerialNumber"))})
            bios = d.get("bios")
            if isinstance(bios, dict):
                rd = str(bios.get("ReleaseDate") or ""); mdt = re.search(r"(\d{4}-\d{2}-\d{2})", rd)
                res["motherboard"].update({"bios_vendor": _clean_placeholder(bios.get("Manufacturer")), "bios_version": _clean_placeholder(bios.get("SMBIOSBIOSVersion")), "bios_date": mdt.group(1) if mdt else rd[:10]})
            res["motherboard"]["firmware_mode"] = str(d.get("fw") or "")
            enc = d.get("enc")
            if isinstance(enc, dict): res["chassis"] = {"chassis_type": _map_win_chassis(enc.get("ChassisTypes")), "manufacturer": _clean_placeholder(enc.get("Manufacturer")), "serial": _clean_placeholder(enc.get("SerialNumber")), "asset_tag": _clean_placeholder(enc.get("SMBIOSAssetTag"))}
            for pd in _as_list(d.get("pd"))[:12]:
                if not isinstance(pd, dict): continue
                sz = round(int(pd.get("Size") or 0)/(1024**3), 1); bus = str(pd.get("BusType") or "").strip(); mt = str(pd.get("MediaType") or "").strip()
                ml = f"SSD {bus}" if mt == "SSD" and bus else (mt or bus or "Disco")
                if sz > 0: res["physical_disks"].append({"model": str(pd.get("FriendlyName") or "Disco")[:120], "media_type": ml[:32], "bus_type": bus[:32], "size_gb": sz, "serial": _clean_placeholder(pd.get("SerialNumber"))[:80], "health_status": str(pd.get("HealthStatus") or "OK")[:32], "speed_hint": _storage_speed_hint(ml)})
            for g in _as_list(d.get("gpu"))[:6]:
                if not isinstance(g, dict) or not g.get("Name"): continue
                nm = str(g.get("Name") or ""); vr = int(g.get("AdapterRAM") or 0); w, h = g.get("CurrentHorizontalResolution"), g.get("CurrentVerticalResolution")
                res["gpu_details"].append({"name": nm[:120], "gpu_type": "Dedicada" if any(k in nm.lower() for k in ("nvidia","geforce","rtx","gtx","quadro","radeon rx","arc")) else "Integrada", "vram_gb": round(vr/(1024**3),1) if vr > 0 else None, "driver_version": str(g.get("DriverVersion") or "")[:48], "resolution": f"{w}x{h}" if w and h else "", "status": str(g.get("Status") or "OK")[:32]})
            seen = set()
            for p in _as_list(d.get("pnp")):
                if not isinstance(p, dict) or not p.get("Name"): continue
                nm, pc = str(p.get("Name") or "").strip(), str(p.get("PNPClass") or "")
                if not nm or nm.lower() in seen or "root hub" in nm.lower(): continue
                seen.add(nm.lower())
                item = {"name": nm[:120], "category": pc[:40], "detail": str(p.get("Manufacturer") or "")[:64], "status": "OK"}
                if pc in ("Keyboard","Mouse","Camera","Image","HIDClass") or any(w in nm.lower() for w in ("keyboard","teclado","mouse","ratón","webcam","camera","cámara","micrófono","microphone","touchpad","scanner")): res["peripherals"]["input"].append(item)
                elif pc in ("Monitor","AudioEndpoint","MEDIA","Printer") or any(w in nm.lower() for w in ("monitor","speaker","altavoz","audio","realtek","headset","auricular")): res["peripherals"]["output"].append(item)
                else: res["peripherals"]["mixed_network"].append(item)
            for pr in _as_list(d.get("prn"))[:12]:
                if isinstance(pr, dict) and pr.get("Name"): res["peripherals"]["output"].append({"name": str(pr["Name"])[:120], "category": "Impresora", "detail": str(pr.get("PortName") or "")[:64], "status": "Predeterminada" if pr.get("Default") else "OK"})
            for dr in _as_list(d.get("drv"))[:60]:
                if isinstance(dr, dict) and dr.get("DeviceName"): res["drivers"].append({"name": str(dr["DeviceName"])[:110], "device_class": str(dr.get("DeviceClass") or "")[:48], "version": str(dr.get("DriverVersion") or "")[:40], "provider": str(dr.get("Manufacturer") or "")[:64], "status": "OK"})
            for ap in _as_list(d.get("apps"))[:120]:
                if isinstance(ap, dict) and ap.get("DisplayName"):
                    an = str(ap["DisplayName"])[:110]; res["installed_apps"].append({"name": an, "version": str(ap.get("DisplayVersion") or "")[:40], "publisher": str(ap.get("Publisher") or "")[:64], "category": _classify_app_category(an)})
            m_pp = re.search(r"\(([^)]+)\)", str(d.get("pp") or ""))
            if m_pp: res["power_plan"] = m_pp.group(1)[:64]
    elif sn == "Darwin":
        try:
            sp = json.loads(run_cmd(["system_profiler","-json","SPHardwareDataType","SPStorageDataType","SPDisplaysDataType","SPUSBDataType","SPApplicationsDataType"], 18) or "{}")
            hw0 = (sp.get("SPHardwareDataType") or [{}])[0]
            res["motherboard"] = {"manufacturer":"Apple Inc.","product":str(hw0.get("machine_model") or ""),"serial":_clean_placeholder(hw0.get("serial_number")),"bios_vendor":"Apple","bios_version":str(hw0.get("boot_rom_version") or hw0.get("system_firmware_version") or ""),"bios_date":"","firmware_mode":"Apple Silicon / EFI"}
            res["chassis"] = {"chassis_type":"Laptop / Portátil" if "book" in str(hw0.get("machine_name") or "").lower() else "Desktop / Mac","manufacturer":"Apple Inc.","serial":_clean_placeholder(hw0.get("serial_number")),"asset_tag":""}
            res["os_build"] = f"macOS {run_cmd(['sw_vers','-productVersion'])} ({run_cmd(['sw_vers','-buildVersion'])})"[:80]
            for g in (sp.get("SPDisplaysDataType") or [])[:4]:
                res["gpu_details"].append({"name":str(g.get("sppci_model") or "Apple GPU")[:120],"gpu_type":"Integrada" if "apple" in str(g.get("sppci_model") or "").lower() else "Dedicada","vram_gb":None,"driver_version":str(g.get("spdisplays_metal") or "Metal")[:48],"resolution":"","status":"OK"})
            for a in (sp.get("SPApplicationsDataType") or [])[:90]:
                if a.get("_name"): res["installed_apps"].append({"name":str(a["_name"])[:110],"version":str(a.get("version") or "")[:40],"publisher":str(a.get("obtained_from") or "")[:64],"category":_classify_app_category(a["_name"])})
        except Exception: pass
        for pn in run_cmd(["sh","-c","lpstat -p 2>/dev/null | awk '{print $2}' | head -n 8"]).splitlines():
            if pn.strip(): res["peripherals"]["output"].append({"name": pn.strip()[:120], "category": "Impresora", "detail": "", "status": "OK"})
    elif _is_android():
        rel, sdk, did = run_cmd(["getprop","ro.build.version.release"]), run_cmd(["getprop","ro.build.version.sdk"]), run_cmd(["getprop","ro.build.display.id"])
        br, md = run_cmd(["getprop","ro.product.manufacturer"]) or run_cmd(["getprop","ro.product.brand"]), run_cmd(["getprop","ro.product.model"])
        res["os_build"] = f"Android {rel or 'OS'}{f' (API {sdk})' if sdk else ''}{f' · {did}' if did else ''}"[:80]
        res["motherboard"].update({"manufacturer": _clean_placeholder(br)[:64], "product": _clean_placeholder(run_cmd(["getprop","ro.board.platform"]) or md)[:120]})
        res["chassis"].update({"manufacturer": _clean_placeholder(br)[:64], "chassis_type": "Móvil Android"})
        if shutil.which("termux-info"): res["installed_apps"].append({"name":"Termux","version":os.environ.get("TERMUX_VERSION") or "","publisher":"Android","category":"Desarrollo"})
    else:
        for k, f in (("manufacturer","board_vendor"),("product","board_name"),("serial","board_serial"),("bios_vendor","bios_vendor"),("bios_version","bios_version"),("bios_date","bios_date")):
            res["motherboard"][k] = _clean_placeholder(read_text_file(f"/sys/class/dmi/id/{f}"))
        res["motherboard"]["firmware_mode"] = "UEFI" if os.path.isdir("/sys/firmware/efi") else "BIOS/Legacy"
        for k, f in (("manufacturer","chassis_vendor"),("serial","chassis_serial"),("asset_tag","chassis_asset_tag")):
            res["chassis"][k] = _clean_placeholder(read_text_file(f"/sys/class/dmi/id/{f}"))
        ct = read_text_file("/sys/class/dmi/id/chassis_type")
        if ct.isdigit(): res["chassis"]["chassis_type"] = _map_win_chassis([int(ct)])
        for l in read_text_file("/etc/os-release").splitlines():
            if l.startswith("PRETTY_NAME="): res["os_build"] = l.split("=",1)[1].strip().strip('"')[:80]; break
        lsblk = run_cmd(["lsblk","-J","-b","-d","-o","NAME,MODEL,SIZE,ROTA,TRAN,SERIAL"])
        if lsblk:
            try:
                for dev in (json.loads(lsblk).get("blockdevices") or [])[:12]:
                    nm = str(dev.get("name") or "")
                    if nm.startswith(("loop","ram")): continue
                    tr, rota, sz = str(dev.get("tran") or "").upper(), bool(dev.get("rota")), round(int(dev.get("size") or 0)/(1024**3),1)
                    ml = "SSD NVMe" if ("NVME" in tr or "nvme" in nm) else (("SSD SATA" if tr in ("","SATA") else f"SSD ({tr})") if not rota else "HDD")
                    if sz > 0: res["physical_disks"].append({"model": str(dev.get("model") or nm)[:120], "media_type": ml, "bus_type": tr or "SATA", "size_gb": sz, "serial": _clean_placeholder(dev.get("serial"))[:80], "health_status": "OK", "speed_hint": _storage_speed_hint(ml)})
            except Exception: pass
        for l in run_cmd(["sh","-c","lspci 2>/dev/null | grep -iE 'vga|3d|display' | head -n 4"]).splitlines():
            if ":" in l:
                gn = l.split(":",2)[-1].strip()
                res["gpu_details"].append({"name": gn[:120], "gpu_type": "Dedicada" if any(k in gn.lower() for k in ("nvidia","geforce","rtx","gtx","radeon rx")) else "Integrada", "vram_gb": None, "driver_version": "Kernel Linux", "resolution": "", "status": "OK"})
        for l in run_cmd(["lsusb"]).splitlines()[:25]:
            ps = l.split("ID ", 1)
            if len(ps) == 2 and " " in ps[1]:
                d = ps[1].split(" ",1)[1].strip(); dl = d.lower()
                if "root hub" in dl or "linux foundation" in dl: continue
                k = "input" if any(w in dl for w in ("keyboard","mouse","camera","webcam","mic","scanner","touchpad")) else ("output" if any(w in dl for w in ("printer","audio","headset","speaker")) else "mixed_network")
                res["peripherals"][k].append({"name": d[:120], "category": "USB", "detail": "", "status": "OK"})
        for l in run_cmd(["sh","-c","lsmod 2>/dev/null | tail -n +2 | head -n 30"]).splitlines():
            pts = l.split()
            if pts: res["drivers"].append({"name": pts[0][:110], "device_class": "Kernel", "version": platform.release()[:40], "provider": "Linux", "status": "OK"})
        for l in run_cmd(["sh","-c","dpkg-query -W -f='" + String.fromCharCode(36) + "{Package}|" + String.fromCharCode(36) + "{Version}\\n' 2>/dev/null | grep -iE 'chrome|firefox|code|libreoffice|vlc|gimp|python3|git|docker|node|curl|nginx|postgres' | head -n 60"]).splitlines():
            if "|" in l: pn, pv = l.split("|",1); res["installed_apps"].append({"name": pn.strip()[:110], "version": pv.strip()[:40], "publisher": "Paquete Linux", "category": _classify_app_category(pn)})
    return res

def collect_power_and_thermal(bp, bpl):
    temps, fans = [], []
    if HAS_PSUTIL:
        try:
            for c, es in (psutil.sensors_temperatures() or {}).items() if hasattr(psutil, "sensors_temperatures") else []:
                for e in es[:3]:
                    if e.current and e.current > 0 and len(temps) < 8: temps.append({"label": f"{c} {e.label or ''}".strip()[:40], "temp_c": round(float(e.current),1)})
        except Exception: pass
        try:
            for c, es in (psutil.sensors_fans() or {}).items() if hasattr(psutil, "sensors_fans") else []:
                for e in es[:2]:
                    if e.current and e.current >= 0 and len(fans) < 6: fans.append({"label": f"{c} {e.label or ''}".strip()[:40], "rpm": int(e.current)})
        except Exception: pass
    if platform.system() == "Linux" and not temps and os.path.isdir("/sys/class/thermal"):
        for ent in sorted(os.listdir("/sys/class/thermal")):
            if ent.startswith("thermal_zone") and len(temps) < 6:
                rt = read_text_file(os.path.join("/sys/class/thermal", ent, "temp"))
                if rt.isdigit():
                    v = int(rt)/1000.0 if int(rt) > 200 else float(rt)
                    if 0 < v < 150: temps.append({"label": (read_text_file(os.path.join("/sys/class/thermal", ent, "type")) or ent)[:40], "temp_c": round(v,1)})
    mt = max((t["temp_c"] for t in temps), default=0.0)
    return {"power_source": "Corriente AC (PSU)" if bp is None else ("Corriente AC + Batería" if bpl else "Batería"), "power_plan": "", "battery_status": "" if bp is None else ("Cargando / Conectada a AC" if bpl else "En batería (Descargando)"), "battery_health": "", "cooling_status": "Alta temperatura" if mt>=85 else ("Templado" if mt>=70 else "Normal"), "temps_celsius": temps[:8], "fans_rpm": fans[:6]}

def collect_cpu_freq():
    if HAS_PSUTIL:
        try:
            f = psutil.cpu_freq()
            if f: return (round(float(f.max),0) if f.max else None), (round(float(f.current),0) if f.current else None)
        except Exception: pass
    return None, None

def collect_static_hardware():
    sn = platform.system()
    info = {"brand":"","model":"","serial":"","cpu_model":platform.processor() or "","cpu_cores":os.cpu_count() or 1,"cpu_logical":os.cpu_count() or 1,"cpu_max_mhz":None,"ram_modules":[],"gpu":"","device_type":"PC","gateway":"","dns":"","mask":""}
    if "server" in f"{sn} {platform.release()} {platform.version()}".lower(): info["device_type"] = "Servidor"
    if sn == "Windows":
        cs = run_ps_json("Get-CimInstance Win32_ComputerSystem | Select-Object Manufacturer,Model | ConvertTo-Json -Compress")
        if isinstance(cs, dict): info["brand"], info["model"] = str(cs.get("Manufacturer") or "").strip(), str(cs.get("Model") or "").strip()
        bios = run_ps_json("Get-CimInstance Win32_BIOS | Select-Object SerialNumber | ConvertTo-Json -Compress")
        if isinstance(bios, dict): info["serial"] = _clean_placeholder(bios.get("SerialNumber"))
        cpu = run_ps_json("Get-CimInstance Win32_Processor | Select-Object -First 1 Name,NumberOfCores,NumberOfLogicalProcessors,MaxClockSpeed | ConvertTo-Json -Compress")
        if isinstance(cpu, dict):
            info["cpu_model"] = str(cpu.get("Name") or info["cpu_model"]).strip(); info["cpu_cores"] = int(cpu.get("NumberOfCores") or info["cpu_cores"] or 1); info["cpu_logical"] = int(cpu.get("NumberOfLogicalProcessors") or info["cpu_logical"] or 1)
            if cpu.get("MaxClockSpeed"): info["cpu_max_mhz"] = float(cpu["MaxClockSpeed"])
        gpus = run_ps_json("Get-CimInstance Win32_VideoController | Select-Object -ExpandProperty Name | ConvertTo-Json -Compress")
        if isinstance(gpus, list) and gpus: info["gpu"] = ", ".join(str(x) for x in gpus[:2] if x)
        elif isinstance(gpus, str) and gpus: info["gpu"] = gpus
        rams = run_ps_json("Get-CimInstance Win32_PhysicalMemory | Select-Object Capacity,Speed,SMBIOSMemoryType,SerialNumber,Manufacturer | ConvertTo-Json -Compress")
        ddr = {24:"DDR3",26:"DDR4",34:"DDR5"}
        for m in _as_list(rams)[:8]:
            if isinstance(m, dict) and m.get("Capacity"):
                cgb = round(int(m["Capacity"])/(1024**3), 1)
                info["ram_modules"].append({"type": ddr.get(int(m.get("SMBIOSMemoryType") or 0),"RAM"), "capacity": f"{int(cgb) if cgb.is_integer() else cgb}GB", "speed": f"{m.get('Speed')} MHz" if m.get("Speed") else "", "serial": _clean_placeholder(m.get("SerialNumber")), "manufacturer": _clean_placeholder(m.get("Manufacturer"))})
        net = run_ps_json("Get-CimInstance Win32_NetworkAdapterConfiguration | Where-Object {$_.IPEnabled -eq $true} | Select-Object -First 1 IPSubnet,DefaultIPGateway,DNSServerSearchOrder | ConvertTo-Json -Compress")
        if isinstance(net, dict):
            info["mask"] = (_as_list(net.get("IPSubnet")) or [""])[0]; info["gateway"] = (_as_list(net.get("DefaultIPGateway")) or [""])[0]; info["dns"] = ", ".join(str(x) for x in _as_list(net.get("DNSServerSearchOrder"))[:2])
    elif sn == "Darwin":
        info["brand"] = "Apple"
        sp = run_cmd(["system_profiler","SPHardwareDataType","-json"], 8)
        if sp:
            try:
                hw = (json.loads(sp).get("SPHardwareDataType") or [{}])[0]
                info["model"], info["serial"], info["cpu_model"] = str(hw.get("machine_model") or hw.get("machine_name") or "Mac"), _clean_placeholder(hw.get("serial_number")), str(hw.get("chip_type") or hw.get("cpu_type") or info["cpu_model"])
            except Exception: pass
        if "book" in info["model"].lower(): info["device_type"] = "Laptop"
    elif _is_android():
        info["device_type"] = "Móvil Android"
        info["brand"] = _clean_placeholder(run_cmd(["getprop","ro.product.manufacturer"]) or run_cmd(["getprop","ro.product.brand"]))
        info["model"] = _clean_placeholder(run_cmd(["getprop","ro.product.model"]) or run_cmd(["getprop","ro.product.device"]))
        for l in read_text_file("/proc/cpuinfo").splitlines():
            if any(l.lower().startswith(k) for k in ("hardware","model name")): info["cpu_model"] = l.split(":",1)[1].strip(); break
    else:
        for l in read_text_file("/proc/cpuinfo").splitlines():
            if l.lower().startswith("model name"): info["cpu_model"] = l.split(":",1)[1].strip(); break
        info["brand"], info["model"], info["serial"] = _clean_placeholder(read_text_file("/sys/class/dmi/id/sys_vendor")), _clean_placeholder(read_text_file("/sys/class/dmi/id/product_name")), _clean_placeholder(read_text_file("/sys/class/dmi/id/product_serial"))
        if read_text_file("/sys/class/dmi/id/chassis_type") in ("8","9","10","11","14","30","31"): info["device_type"] = "Laptop"
        gw = run_cmd(["sh","-c","ip route show default 2>/dev/null | awk '{print $3; exit}'"])
        if gw: info["gateway"] = gw
        dns = [l.split()[1] for l in read_text_file("/etc/resolv.conf").splitlines() if l.startswith("nameserver ") and len(l.split()) > 1]
        if dns: info["dns"] = ", ".join(dns[:2])
    info["cpu_model"] = info["cpu_model"] or platform.machine() or "CPU"
    if HAS_PSUTIL:
        try:
            pc, lc = psutil.cpu_count(logical=False), psutil.cpu_count(logical=True)
            if pc: info["cpu_cores"] = pc
            if lc: info["cpu_logical"] = lc
        except Exception: pass
    for k in ("brand","model","serial"): info[k] = _clean_placeholder(info[k])
    return info

def collect_ram():
    if HAS_PSUTIL:
        try:
            vm = psutil.virtual_memory(); gb = 1024**3
            return {"total_gb": round(vm.total/gb,2), "used_gb": round(vm.used/gb,2), "free_gb": round(vm.available/gb,2), "percent": round(vm.percent,1)}
        except Exception: pass
    mi = {}
    for l in read_text_file("/proc/meminfo").splitlines():
        if ":" in l:
            k, v = l.split(":",1); ps = v.strip().split()
            if ps and ps[0].isdigit(): mi[k.strip()] = int(ps[0])
    if mi.get("MemTotal"):
        tkb = mi["MemTotal"]; akb = mi.get("MemAvailable", mi.get("MemFree",0)+mi.get("Buffers",0)+mi.get("Cached",0)); ukb = max(0, tkb-akb); d = 1024*1024
        return {"total_gb": round(tkb/d,2), "used_gb": round(ukb/d,2), "free_gb": round(akb/d,2), "percent": round((ukb/tkb)*100,1) if tkb else 0.0}
    return {"total_gb":0.0,"used_gb":0.0,"free_gb":0.0,"percent":0.0}

def collect_cpu_percent():
    if HAS_PSUTIL:
        try: return round(float(psutil.cpu_percent(interval=0.25)), 1)
        except Exception: pass
    la = read_text_file("/proc/loadavg")
    if la:
        try: return round(min(100.0, (float(la.split()[0])/max(1, os.cpu_count() or 1))*100.0), 1)
        except Exception: pass
    return 0.0

def collect_disks():
    disks, seen, gb = [], set(), 1024**3
    if HAS_PSUTIL:
        for p in psutil.disk_partitions(all=False):
            if p.mountpoint in seen or (os.name != "nt" and any(x in p.fstype.lower() for x in ("squashfs","tmpfs","devtmpfs"))): continue
            try:
                u = psutil.disk_usage(p.mountpoint); seen.add(p.mountpoint)
                disks.append({"mount": p.mountpoint, "device": p.device, "fstype": p.fstype, "total_gb": round(u.total/gb,1), "used_gb": round(u.used/gb,1), "free_gb": round(u.free/gb,1), "percent": round(u.percent,1)})
            except Exception: pass
    if not disks:
        roots = ["C:\\\\", "D:\\\\", "E:\\\\", "F:\\\\", "G:\\\\", "H:\\\\"] if os.name == "nt" else [p for p in ("/","/sdcard","/storage/emulated/0") if os.path.exists(p)]
        for r in (roots or ["/"])[:6]:
            try:
                u = shutil.disk_usage(r); pct = round((u.used/u.total)*100,1) if u.total else 0.0
                disks.append({"mount": r, "device": r, "fstype": "", "total_gb": round(u.total/gb,1), "used_gb": round(u.used/gb,1), "free_gb": round(u.free/gb,1), "percent": pct})
            except Exception: pass
    return disks[:10]

def collect_interfaces(pip, fmac, fmask):
    ifs = []
    if HAS_PSUTIL:
        for nm, al in psutil.net_if_addrs().items():
            ip = mac = mk = ""
            for a in al:
                if a.family == socket.AF_INET and not a.address.startswith("127."): ip, mk = a.address, a.netmask or ""
                elif getattr(psutil,"AF_LINK",-1) == a.family or str(a.family).endswith("AF_PACKET"): mac = a.address.replace("-",":").upper()
            if ip or mac: ifs.append({"name": nm, "ip": ip, "mac": mac, "mask": mk})
    if not ifs: ifs.append({"name": "Principal", "ip": pip, "mac": fmac, "mask": fmask})
    return ifs[:8]

def collect_battery():
    if HAS_PSUTIL:
        try:
            b = psutil.sensors_battery()
            if b: return round(float(b.percent),1), bool(b.power_plugged)
        except Exception: pass
    if _is_android() and shutil.which("termux-battery-status"):
        try:
            bo = json.loads(run_cmd(["termux-battery-status"],4) or "{}")
            if isinstance(bo, dict) and bo.get("percentage") is not None: return round(float(bo["percentage"]),1), str(bo.get("plugged") or "").upper() not in ("","UNPLUGGED")
        except Exception: pass
    for p in ("/sys/class/power_supply/BAT0","/sys/class/power_supply/BAT1","/sys/class/power_supply/battery"):
        cap = read_text_file(os.path.join(p, "capacity"))
        if cap.isdigit(): return float(cap), read_text_file(os.path.join(p, "status")).lower() in ("charging","full","not charging")
    return None, None

def collect_uptime():
    if HAS_PSUTIL:
        try: return int(max(0, time.time()-psutil.boot_time()))
        except Exception: pass
    up = read_text_file("/proc/uptime")
    if up:
        try: return int(float(up.split()[0]))
        except Exception: pass
    return 0

def collect_top_processes():
    if not HAS_PSUTIL: return []
    ps = []
    for p in psutil.process_iter(["name","cpu_percent","memory_percent"]):
        try:
            nm = (p.info.get("name") or "").strip()
            if nm and nm.lower() != "system idle process": ps.append({"name": nm[:60], "cpu_percent": round(float(p.info.get("cpu_percent") or 0.0),1), "mem_percent": round(float(p.info.get("memory_percent") or 0.0),1)})
        except Exception: pass
    ps.sort(key=lambda x: (x["mem_percent"], x["cpu_percent"]), reverse=True)
    return ps[:6]

def compute_disk_summary_percent(disks):
    tot = sum(float(d.get("total_gb") or 0) for d in disks); usd = sum(float(d.get("used_gb") or 0) for d in disks)
    if tot > 0: return round((usd/tot)*100.0, 1)
    return round(float(disks[0].get("percent") or 0), 1) if disks else 0.0

def utc_now_iso(): return time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())

def post_payload(payload):
    url = f"{CONFIG['server_url']}/api/it-tools/bridge/report"
    req = urllib.request.Request(url, data=json.dumps(payload).encode("utf-8"), headers={"Content-Type":"application/json","X-Bridge-Token":CONFIG["bridge_token"],"User-Agent":f"ITToolsBridge/{AGENT_VERSION}"}, method="POST")
    with urllib.request.urlopen(req, timeout=12) as r:
        body = r.read().decode("utf-8", errors="ignore")
        try: return r.status, json.loads(body)
        except Exception: return r.status, {"raw": body}

def _supabase_request(method, path_q, body_obj=None, prefer="return=minimal"):
    sk = (CONFIG.get("supabase_key") or "").strip()
    hdrs = {"apikey": sk, "Authorization": f"Bearer {sk}", "Accept": "application/json", "User-Agent": f"ITToolsBridge/{AGENT_VERSION}"}
    data = json.dumps(body_obj).encode("utf-8") if body_obj is not None else None
    if data is not None: hdrs["Content-Type"] = "application/json"; hdrs["Prefer"] = prefer
    req = urllib.request.Request(f"{CONFIG['supabase_url'].rstrip('/')}/rest/v1/{path_q}", data=data, headers=hdrs, method=method)
    with urllib.request.urlopen(req, timeout=14) as r:
        raw = r.read().decode("utf-8", errors="ignore").strip(); return r.status, (json.loads(raw) if raw else None)

def _find_existing_equipment(cid, did, ser):
    cq = urllib.parse.quote(cid, safe=""); st, rows = _supabase_request("GET", f"it_equipment?company_id=eq.{cq}&select=id,code,name,responsible,section_id,brand,model,serial,hw_data,sw_data,net_data,equipment_type")
    if st != 200 or not isinstance(rows, list): return None
    sn = (ser or "").strip().lower()
    for r in rows:
        hw = r.get("hw_data") if isinstance(r.get("hw_data"), dict) else {}
        if hw.get("bridge_device_id") == did: return r
    if sn and sn not in ("none","n/a","default string","to be filled by o.e.m."):
        for r in rows:
            if (r.get("serial") or "").strip().lower() == sn: return r
    return None

def sync_to_supabase(pl):
    cid, did, hn = pl.get("company_id") or CONFIG["company_id"], pl.get("device_id") or "", pl.get("hostname") or "Equipo"
    ser, is_off, now_iso = (pl.get("serial") or "").strip(), (pl.get("action") == "offline"), utc_now_iso()
    ex = _find_existing_equipment(cid, did, ser)
    ehw = dict(ex.get("hw_data") or {}) if ex and isinstance(ex.get("hw_data"), dict) else {}
    esw = dict(ex.get("sw_data") or {}) if ex and isinstance(ex.get("sw_data"), dict) else {}
    enet = dict(ex.get("net_data") or {}) if ex and isinstance(ex.get("net_data"), dict) else {}
    ram_l = [{"type":m.get("type") or "RAM","capacity":m.get("capacity") or "","serial":m.get("serial") or "","status":"Funcional","comments":f"{m.get('manufacturer') or ''} · {m.get('speed') or ''}".strip(" ·")} for m in (pl.get("ram_modules") or [])[:8]]
    if not ram_l and pl.get("ram_total_gb"): ram_l = [{"type":"RAM","capacity":f"{pl['ram_total_gb']} GB","serial":"","status":"Funcional","comments":"Reportado por Puente Python"}]
    dsk_l = [{"type":(pd.get("media_type") or "SSD/HDD"),"capacity":f"{pd.get('size_gb') or 0} GB","serial":pd.get("serial") or "","status":pd.get("health_status") or "OK","comments":f"{pd.get('model') or ''} · {pd.get('bus_type') or ''}".strip(" ·")} for pd in (pl.get("physical_disks") or [])[:8]]
    if not dsk_l: dsk_l = [{"type":d.get("fstype") or "Disco","capacity":f"{d.get('total_gb') or 0} GB ({d.get('mount') or '/'})","serial":"","status":"Funcional","comments":f"Uso {d.get('percent') or 0}%"} for d in (pl.get("disks") or [])[:6]]
    vlist = [{"model":g.get("name") or "GPU","serial":"","capacity":f"{g['vram_gb']} GB" if g.get("vram_gb") else (g.get("gpu_type") or ""),"status":g.get("status") or "OK","comments":f"Driver {g.get('driver_version') or ''}".strip()} for g in (pl.get("gpu_details") or [])[:4]]
    if not vlist and pl.get("gpu"): vlist = [{"model":pl["gpu"],"serial":"","capacity":"","status":"Funcional","comments":""}]
    lt = {"online":not is_off,"last_seen_at":now_iso,"report_interval_sec":pl.get("report_interval_sec") or 5,"agent_version":pl.get("agent_version") or AGENT_VERSION,"cpu_percent":pl.get("cpu_percent") or 0,"ram_percent":pl.get("ram_percent") or 0,"ram_used_gb":pl.get("ram_used_gb") or 0,"ram_total_gb":pl.get("ram_total_gb") or 0,"disk_percent":compute_disk_summary_percent(pl.get("disks") or []),"battery_percent":pl.get("battery_percent"),"battery_plugged":pl.get("battery_plugged"),"uptime_seconds":pl.get("uptime_seconds") or 0,"os_user":pl.get("os_user") or "","ip":pl.get("ip") or "","mac":pl.get("mac") or "","disks":(pl.get("disks") or [])[:6],"interfaces":(pl.get("interfaces") or [])[:6],"drivers":(pl.get("drivers") or [])[:60],"installed_apps":(pl.get("installed_apps") or [])[:120],"top_processes":(pl.get("top_processes") or [])[:6]}
    rec = {
        "company_id":cid,"section_id":(pl.get("section_id") or (ex.get("section_id") if ex else None) or None),
        "code":(ex.get("code") if ex and ex.get("code") else f"PC-{did[-6:].upper()}"),"name":(ex.get("name") if ex and ex.get("name") else hn),
        "equipment_type":(pl.get("device_type") or (ex.get("equipment_type") if ex else None) or "PC"),
        "responsible":(pl.get("responsible") or (ex.get("responsible") if ex else None) or "Sin asignar"),
        "brand":pl.get("brand") or (ex.get("brand") if ex else None) or "Genérico","model":pl.get("model") or (ex.get("model") if ex else None) or pl.get("hostname") or (ex.get("model") if ex else None) or "Equipo",
        "serial":ser or (ex.get("serial") if ex else None) or "","status":"Desconectado" if is_off else "Funcional",
        "hw_data":{**ehw,"bridge_device_id":did,"bridge_token_id":CONFIG.get("bridge_token_id") or "","hostname":pl.get("hostname") or did,"motherboard":pl.get("motherboard") or {},"chassis":pl.get("chassis") or {},"processor":{"model":pl.get("cpu_model") or "N/D","serial":"","cores":str(pl.get("cpu_cores") or 1),"status":"Funcional","comments":f"Hilos: {pl.get('cpu_logical') or 1} · Uso: {pl.get('cpu_percent') or 0}%"},"ram":ram_l,"disk":dsk_l,"video":vlist,"peripherals":pl.get("peripherals") or {"input":[],"output":[],"mixed_network":[]},"power_thermal":pl.get("power_thermal") or {},"live_telemetry":lt,"remote_desktop":ehw.get("remote_desktop") if isinstance(ehw.get("remote_desktop"),dict) else {"capabilities":detect_remote_capabilities()},"last_updated_at":now_iso},
        "sw_data":{**esw,"os":pl.get("os_version") or pl.get("os_name") or "","build":pl.get("os_build") or "","arch":pl.get("os_arch") or "","drivers_count":len(pl.get("drivers") or []),"apps_count":len(pl.get("installed_apps") or []),"comments":f"Puente Python v{pl.get('agent_version') or AGENT_VERSION}"},
        "net_data":{**enet,"ip":pl.get("ip") or "","mac":pl.get("mac") or "","mask":pl.get("mask") or "","gateway":pl.get("gateway") or "","dns":pl.get("dns") or "","type":enet.get("type") or "DHCP/Dinámica"},
    }
    if ex and ex.get("id"): _supabase_request("PATCH", f"it_equipment?id=eq.{urllib.parse.quote(str(ex['id']),safe='')}", rec); return 204, "actualizado"
    st, _ = _supabase_request("POST", "it_equipment", rec); return st, "registrado"

# ESCRITORIO REMOTO EN VIVO (v3.2.0) - WIN / LINUX / MACOS / ANDROID
_WIN_VK = {"backspace":0x08,"tab":0x09,"enter":0x0D,"return":0x0D,"shift":0x10,"ctrl":0x11,"control":0x11,"alt":0x12,"pause":0x13,"capslock":0x14,"escape":0x1B,"esc":0x1B,"space":0x20," ":0x20,"pageup":0x21,"pagedown":0x22,"end":0x23,"home":0x24,"arrowleft":0x25,"left":0x25,"arrowup":0x26,"up":0x26,"arrowright":0x27,"right":0x27,"arrowdown":0x28,"down":0x28,"printscreen":0x2C,"insert":0x2D,"delete":0x2E,"del":0x2E,"meta":0x5B,"win":0x5B,"super":0x5B,"command":0x5B,"contextmenu":0x5D,"apps":0x5D,"numlock":0x90,"scrolllock":0x91,"f1":0x70,"f2":0x71,"f3":0x72,"f4":0x73,"f5":0x74,"f6":0x75,"f7":0x76,"f8":0x77,"f9":0x78,"f10":0x79,"f11":0x7A,"f12":0x7B,"vol_mute":0xAD,"vol_down":0xAE,"vol_up":0xAF,"media_next":0xB0,"media_prev":0xB1,"media_play":0xB3}
_WIN_EXT = {0x21,0x22,0x23,0x24,0x25,0x26,0x27,0x28,0x2C,0x2D,0x2E,0x5B,0x5C,0x5D,0x90}
_LIN_K = {"backspace":"BackSpace","tab":"Tab","enter":"Return","return":"Return","pause":"Pause","capslock":"Caps_Lock","escape":"Escape","esc":"Escape","space":"space"," ":"space","pageup":"Prior","pagedown":"Next","end":"End","home":"Home","arrowleft":"Left","left":"Left","arrowup":"Up","up":"Up","arrowright":"Right","right":"Right","arrowdown":"Down","down":"Down","printscreen":"Print","insert":"Insert","delete":"Delete","del":"Delete","contextmenu":"Menu","apps":"Menu","numlock":"Num_Lock","scrolllock":"Scroll_Lock","f1":"F1","f2":"F2","f3":"F3","f4":"F4","f5":"F5","f6":"F6","f7":"F7","f8":"F8","f9":"F9","f10":"F10","f11":"F11","f12":"F12","vol_mute":"XF86AudioMute","vol_down":"XF86AudioLowerVolume","vol_up":"XF86AudioRaiseVolume","media_next":"XF86AudioNext","media_prev":"XF86AudioPrev","media_play":"XF86AudioPlay","-":"minus","+":"plus","=":"equal",".":"period",",":"comma","/":"slash"}
_LIN_MS = {"shift":"Shift_L","ctrl":"Control_L","control":"Control_L","alt":"Alt_L","meta":"Super_L","win":"Super_L","super":"Super_L","command":"Super_L"}
_LIN_MC = {"shift":"shift","ctrl":"ctrl","control":"ctrl","alt":"alt","meta":"super","win":"super","super":"super","command":"super"}
_MAC_KC = {"enter":36,"return":36,"tab":48,"space":49," ":49,"backspace":51,"escape":53,"esc":53,"capslock":57,"home":115,"pageup":116,"delete":117,"del":117,"end":119,"pagedown":121,"arrowleft":123,"left":123,"arrowright":124,"right":124,"arrowdown":125,"down":125,"arrowup":126,"up":126,"f1":122,"f2":120,"f3":99,"f4":118,"f5":96,"f6":97,"f7":98,"f8":100,"f9":101,"f10":109,"f11":103,"f12":111}
_AND_KC = {"home":3,"back":4,"enter":66,"return":66,"backspace":67,"del":112,"delete":112,"escape":111,"esc":111,"tab":61,"space":62," ":62,"arrowup":19,"up":19,"arrowdown":20,"down":20,"arrowleft":21,"left":21,"arrowright":22,"right":22,"pageup":92,"pagedown":93,"move_home":122,"end":123,"insert":124,"meta":3,"win":3,"super":3,"menu":82,"contextmenu":82,"apps":187,"vol_up":24,"vol_down":25,"power":26,"vol_mute":164,"media_play":85,"media_next":87,"media_prev":88,"f1":131,"f2":132,"f3":133,"f4":134,"f5":135,"f6":136,"f7":137,"f8":138,"f9":139,"f10":140,"f11":141,"f12":142}

def _win_key_event(vk, is_up=False): ctypes.windll.user32.keybd_event(vk, 0, (0x0001 if vk in _WIN_EXT else 0)|(0x0002 if is_up else 0), 0)
def _parse_iso_ts(val):
    try:
        dt = datetime.datetime.fromisoformat(str(val or "").strip().replace("Z","+00:00"))
        return (dt.replace(tzinfo=datetime.timezone.utc) if dt.tzinfo is None else dt).timestamp()
    except Exception: return 0.0

def _get_monitor_rects():
    ia, sn = _is_android(), platform.system()
    if HAS_MSS and not ia:
        try:
            with mss.mss() as sct: return [{"left":int(m["left"]),"top":int(m["top"]),"width":int(m["width"]),"height":int(m["height"])} for m in (sct.monitors[1:] or [sct.monitors[0]])]
        except Exception: pass
    if ia:
        for cmd in (["wm","size"],["dumpsys","window","displays"]):
            out = run_cmd(cmd, 4); mov = re.findall(r"(?:Override|Physical)\s+size:\s*(\d+)x(\d+)", out, re.I) or re.findall(r"cur=(\d+)x(\d+)", out, re.I)
            if mov and int(mov[-1][0]) > 0: return [{"left":0,"top":0,"width":int(mov[-1][0]),"height":int(mov[-1][1])}]
    if sn == "Windows":
        try:
            u = ctypes.windll.user32; w, h = int(u.GetSystemMetrics(0)), int(u.GetSystemMetrics(1))
            if w > 0 and h > 0: return [{"left":0,"top":0,"width":w,"height":h}]
        except Exception: pass
    if sn == "Darwin":
        try:
            cg = ctypes.CDLL("/System/Library/Frameworks/CoreGraphics.framework/CoreGraphics")
            cg.CGMainDisplayID.restype = ctypes.c_uint32; cg.CGDisplayPixelsWide.argtypes = cg.CGDisplayPixelsHigh.argtypes = [ctypes.c_uint32]; cg.CGDisplayPixelsWide.restype = cg.CGDisplayPixelsHigh.restype = ctypes.c_size_t
            d = cg.CGMainDisplayID(); w, h = int(cg.CGDisplayPixelsWide(d)), int(cg.CGDisplayPixelsHigh(d))
            if w > 0 and h > 0: return [{"left":0,"top":0,"width":w,"height":h}]
        except Exception: pass
        m = re.search(r"Resolution:\s*(\d+)\s*x\s*(\d+)", run_cmd(["system_profiler","SPDisplaysDataType"], 6))
        if m: return [{"left":0,"top":0,"width":int(m.group(1)),"height":int(m.group(2))}]
    if sn == "Linux" and not ia:
        env = _linux_gui_env()
        if shutil.which("xrandr") and env.get("DISPLAY"):
            try:
                xm = [ {"left":int(m.group(3)),"top":int(m.group(4)),"width":int(m.group(1)),"height":int(m.group(2))} for l in (subprocess.run(["xrandr","--current"],env=env,capture_output=True,text=True,timeout=4).stdout or "").splitlines() if " connected" in l for m in [re.search(r"(\d+)x(\d+)\+(-?\d+)\+(-?\d+)", l)] if m ]
                if xm: return xm
            except Exception: pass
        for tool, pat in (("wlr-randr", r"(\d+)x(\d+)\s+px"),("xdpyinfo", r"dimensions:\s*(\d+)x(\d+)\s+pixels")):
            if shutil.which(tool):
                try:
                    m = re.search(pat, subprocess.run([tool], env=env, capture_output=True, text=True, timeout=4).stdout or "")
                    if m: return [{"left":0,"top":0,"width":int(m.group(1)),"height":int(m.group(2))}]
                except Exception: pass
    return [{"left":0,"top":0,"width":1920,"height":1080}]

def detect_remote_capabilities():
    global REMOTE_CACHED_CAPS
    if REMOTE_CACHED_CAPS is not None: return REMOTE_CACHED_CAPS
    allow, sn, ia = bool(CONFIG.get("allow_remote_control", True)), platform.system(), _is_android()
    sb = ib = "none"; hc = ha = False
    if ia:
        sb = "android-screencap" if shutil.which("screencap") else ("termux-screenshot" if shutil.which("termux-screenshot") else "none")
        ib = "android-input" if shutil.which("input") else ("xdotool-x11" if os.environ.get("DISPLAY") and shutil.which("xdotool") else "none")
        hc = bool(shutil.which("termux-clipboard-get") or shutil.which("termux-clipboard-set")); ha = bool(shutil.which("input"))
    elif sn == "Windows":
        sb = "mss+pillow" if (HAS_MSS and HAS_PIL) else ("pillow" if HAS_PIL else "windows-gdiplus")
        ib = "pyautogui" if HAS_PYAUTOGUI else "windows-win32"; hc = ha = True
    elif sn == "Darwin":
        sb = "mss+pillow" if (HAS_MSS and HAS_PIL) else ("macos-screencapture" if shutil.which("screencapture") else "none")
        ib = "pyautogui" if HAS_PYAUTOGUI else "macos-coregraphics"; hc = ha = True
    else:
        env = _linux_gui_env()
        if HAS_MSS and HAS_PIL and env.get("DISPLAY"): sb = "mss+pillow"
        else:
            for t, b in (("grim","linux-grim-wayland"),("scrot","linux-scrot"),("maim","linux-maim"),("import","linux-imagemagick"),("gnome-screenshot","linux-gnome"),("spectacle","linux-spectacle"),("xfce4-screenshooter","linux-xfce")):
                if shutil.which(t): sb = b; break
        if HAS_PYAUTOGUI and env.get("DISPLAY"): ib = "pyautogui"
        elif shutil.which("xdotool") and env.get("DISPLAY"): ib = "linux-xdotool"
        elif shutil.which("ydotool"): ib = "linux-ydotool"
        elif shutil.which("wtype"): ib = "linux-wtype"
        hc = bool(shutil.which("wl-copy") or shutil.which("xclip") or shutil.which("xsel"))
        ha = bool(shutil.which("wpctl") or shutil.which("pactl") or shutil.which("amixer"))
    REMOTE_CACHED_CAPS = {"screen_capture": allow and sb!="none", "mouse_control": allow and ib!="none", "keyboard_control": allow and ib!="none", "clipboard": allow and hc, "file_manager": allow, "terminal": allow, "power_control": allow, "audio_control": allow and ha, "screen_backend": sb, "input_backend": ib, "monitor_count": len(_get_monitor_rects())}
    return REMOTE_CACHED_CAPS

def _win_capture_gdiplus(mon, max_w, q):
    g32, u32, ole, gp = ctypes.windll.gdi32, ctypes.windll.user32, ctypes.windll.ole32, ctypes.windll.gdiplus
    class SI(ctypes.Structure): _fields_=[("GdiplusVersion",ctypes.c_uint32),("DebugEventCallback",ctypes.c_void_p),("SuppressBackgroundThread",ctypes.c_int),("SuppressExternalCodecs",ctypes.c_int)]
    class EP(ctypes.Structure): _fields_=[("Guid",(ctypes.c_ubyte*16)),("NumberOfValues",ctypes.c_ulong),("Type",ctypes.c_ulong),("Value",ctypes.c_void_p)]
    class EPS(ctypes.Structure): _fields_=[("Count",ctypes.c_uint),("Parameter",(EP*1))]
    class GUID(ctypes.Structure): _fields_=[("Data1",ctypes.c_uint32),("Data2",ctypes.c_uint16),("Data3",ctypes.c_uint16),("Data4",(ctypes.c_ubyte*8))]
    class STAT(ctypes.Structure): _fields_=[("pwcsName",ctypes.c_void_p),("type",ctypes.c_ulong),("cbSize",ctypes.c_uint64),("m1",ctypes.c_uint64),("c1",ctypes.c_uint64),("a1",ctypes.c_uint64),("gm",ctypes.c_ulong),("ls",ctypes.c_ulong),("c",(ctypes.c_ubyte*16)),("st",ctypes.c_ulong),("r",ctypes.c_ulong)]
    tok = ctypes.c_void_p(); si = SI(1,None,0,0)
    if gp.GdiplusStartup(ctypes.byref(tok), ctypes.byref(si), None) != 0: raise RuntimeError("GdiplusStartup fallo")
    sw, sh = int(mon["width"]), int(mon["height"]); tw = min(max_w, sw); th = max(1, int(sh * (tw / float(sw))))
    hdc = mdc = hbmp = gimg = pstm = hmem = None
    try:
        hdc = u32.GetDC(0); mdc = g32.CreateCompatibleDC(hdc); hbmp = g32.CreateCompatibleBitmap(hdc, tw, th)
        old = g32.SelectObject(mdc, hbmp); g32.SetStretchBltMode(mdc, 4); g32.StretchBlt(mdc,0,0,tw,th,hdc,int(mon["left"]),int(mon["top"]),sw,sh,0x00CC0020); g32.SelectObject(mdc, old)
        gimg = ctypes.c_void_p()
        if gp.GdipCreateBitmapFromHBITMAP(hbmp, None, ctypes.byref(gimg)) != 0: raise RuntimeError("GdipCreateBitmapFromHBITMAP fallo")
        pstm = ctypes.c_void_p()
        if ole.CreateStreamOnHGlobal(None, True, ctypes.byref(pstm)) != 0: raise RuntimeError("CreateStreamOnHGlobal fallo")
        jpeg_g = GUID(0x557CF401,0x1A04,0x11D3,(ctypes.c_ubyte*8)(0x9A,0x73,0x00,0x00,0xF8,0x1E,0xF3,0x2E))
        qv = ctypes.c_ulong(int(q)); eps = EPS(); eps.Count = 1; eps.Parameter[0].Guid = (ctypes.c_ubyte*16)(0xB5,0xE4,0x5B,0x1D,0x4A,0xFA,0x2D,0x45,0x9C,0xDD,0x5D,0xB3,0x51,0x05,0xE7,0xEB); eps.Parameter[0].NumberOfValues = 1; eps.Parameter[0].Type = 4; eps.Parameter[0].Value = ctypes.cast(ctypes.byref(qv), ctypes.c_void_p)
        if gp.GdipSaveImageToStream(gimg, pstm, ctypes.byref(jpeg_g), ctypes.byref(eps)) != 0: raise RuntimeError("GdipSaveImageToStream fallo")
        vt = ctypes.cast(ctypes.cast(pstm, ctypes.POINTER(ctypes.c_void_p)).contents, ctypes.POINTER(ctypes.c_void_p))
        stat = STAT(); ctypes.WINFUNCTYPE(ctypes.c_long, ctypes.c_void_p, ctypes.POINTER(STAT), ctypes.c_ulong)(vt[12])(pstm, ctypes.byref(stat), 1)
        sz = int(stat.cbSize); ctypes.WINFUNCTYPE(ctypes.c_long, ctypes.c_void_p, ctypes.c_int64, ctypes.c_ulong, ctypes.POINTER(ctypes.c_uint64))(vt[5])(pstm, 0, 0, ctypes.byref(ctypes.c_uint64(0)))
        buf = (ctypes.c_ubyte * sz)(); rd = ctypes.c_ulong(0)
        ctypes.WINFUNCTYPE(ctypes.c_long, ctypes.c_void_p, ctypes.c_void_p, ctypes.c_ulong, ctypes.POINTER(ctypes.c_ulong))(vt[3])(pstm, buf, sz, ctypes.byref(rd))
        return bytes(buf[:rd.value]), tw, th
    finally:
        if gimg: gp.GdipDisposeImage(gimg)
        if pstm:
            try:
                vt = ctypes.cast(ctypes.cast(pstm, ctypes.POINTER(ctypes.c_void_p)).contents, ctypes.POINTER(ctypes.c_void_p))
                ctypes.WINFUNCTYPE(ctypes.c_ulong, ctypes.c_void_p)(vt[2])(pstm)
            except Exception: pass
        if hbmp: g32.DeleteObject(hbmp)
        if mdc: g32.DeleteDC(mdc)
        if hdc: u32.ReleaseDC(0, hdc)
        gp.GdiplusShutdown(tok)

def _win_capture_ps(mi, max_w):
    tmp = os.path.join(tempfile.gettempdir(), f"it_rd_ps_{os.getpid()}.jpg")
    ps = r"Add-Type -AssemblyName System.Windows.Forms,System.Drawing;$s=[System.Windows.Forms.Screen]::AllScreens;$m=$s[" + str(int(mi) if mi<8 else 0) + r"];$b=$m.Bounds;$tw=[Math]::Min(" + str(int(max_w)) + r",$b.Width);$th=[int][Math]::Max(1,$b.Height*($tw/$b.Width));$bm=New-Object System.Drawing.Bitmap($tw,$th);$g=[System.Drawing.Graphics]::FromImage($bm);$tmp=New-Object System.Drawing.Bitmap($b.Width,$b.Height);$gt=[System.Drawing.Graphics]::FromImage($tmp);$gt.CopyFromScreen($b.Location,[System.Drawing.Point]::Empty,$b.Size);$g.DrawImage($tmp,0,0,$tw,$th);$bm.Save('" + tmp.replace("'", "''") + r"',[System.Drawing.Imaging.ImageFormat]::Jpeg);$gt.Dispose();$tmp.Dispose();$g.Dispose();$bm.Dispose();Write-Output ($tw.ToString()+'x'+$th.ToString())"
    try:
        out = run_ps(ps, 10)
        if os.path.exists(tmp) and os.path.getsize(tmp) > 100:
            w, h = (int(x) for x in out.split("x",1)) if "x" in out else (0,0)
            return open(tmp,"rb").read(), w, h
    finally:
        if os.path.exists(tmp):
            try: os.remove(tmp)
            except Exception: pass
    return None, 0, 0

def _read_img_dims(b):
    if b.startswith(bytes([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A])) and len(b) >= 24:
        return int.from_bytes(b[16:20],"big"), int.from_bytes(b[20:24],"big")
    if b.startswith(bytes([0xFF, 0xD8])):
        i = 2
        while i + 9 < len(b):
            if b[i] != 0xFF: i += 1; continue
            m = b[i+1]
            if m in (0xC0,0xC1,0xC2,0xC3): return int.from_bytes(b[i+7:i+9],"big"), int.from_bytes(b[i+5:i+7],"big")
            if m in (0xD8,0xD9,0x01): i += 2; continue
            if i + 4 >= len(b): break
            i += 2 + int.from_bytes(b[i+2:i+4],"big")
    return 0, 0

def _finalize_img_file(raw_p, max_w, q):
    cj = raw_p + ".conv.jpg"
    try:
        if HAS_PIL:
            im = Image.open(raw_p)
            if im.mode != "RGB": im = im.convert("RGB")
            if im.width > max_w: im = im.resize((max_w, max(1, int(im.height*(max_w/float(im.width))))))
            buf = io.BytesIO(); im.save(buf, format="JPEG", quality=q, optimize=True); return buf.getvalue(), "image/jpeg", im.width, im.height
        rb = open(raw_p,"rb").read(); is_png = rb[:8] == bytes([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A]); rw, rh = _read_img_dims(rb)
        if is_png or rw > max_w or len(rb) > 220_000:
            if platform.system() == "Darwin" and shutil.which("sips"): subprocess.run(["sips","-s","format","jpeg","-s","formatOptions",str(q),"-Z",str(max_w),raw_p,"--out",cj],timeout=8,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
            elif shutil.which("magick") or shutil.which("convert"): subprocess.run([shutil.which("magick") or shutil.which("convert"),raw_p,"-resize",f"{max_w}x>","-quality",str(q),cj],timeout=8,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
            elif shutil.which("ffmpeg"): subprocess.run(["ffmpeg","-y","-i",raw_p,"-vf",f"scale='min({max_w},iw)':-2","-q:v",str(max(2,min(18,int((100-q)/4.5)))),cj],timeout=8,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
        if os.path.exists(cj) and os.path.getsize(cj) > 100: jb = open(cj,"rb").read(); cw, ch = _read_img_dims(jb); return jb, "image/jpeg", cw or rw, ch or rh
        return rb, ("image/png" if is_png else "image/jpeg"), rw, rh
    finally:
        if os.path.exists(cj):
            try: os.remove(cj)
            except Exception: pass

def capture_screen_frame(monitor_index=0, max_width=1120, quality=60):
    global REMOTE_FRAME_SEQ, REMOTE_LAST_CAPTURE_ERROR, REMOTE_LAST_ERR_LOG_AT
    if not CONFIG.get("allow_remote_control", True): return None
    mw, q = max(480, min(1920, int(max_width or 1120))), max(25, min(90, int(quality or 60)))
    _ensure_win_dpi_aware(); mons = _get_monitor_rects(); mi = max(0, min(len(mons)-1, int(monitor_index or 0)))
    sn, ia = platform.system(), _is_android(); fb, fm, ow, oh, errs = None, "image/jpeg", 0, 0, []
    try:
        if HAS_MSS and HAS_PIL and not (sn == "Linux" and not ia and not _linux_gui_env().get("DISPLAY")):
            with mss.mss() as sct:
                sh = sct.grab((sct.monitors[1:] or [sct.monitors[0]])[mi]); im = Image.frombytes("RGB", sh.size, sh.rgb)
                if im.width > mw: im = im.resize((mw, max(1, int(im.height*(mw/float(im.width))))))
                ow, oh = im.size; buf = io.BytesIO(); im.save(buf, format="JPEG", quality=q, optimize=True); fb = buf.getvalue()
        elif HAS_PIL and sn in ("Windows","Darwin"):
            im = ImageGrab.grab()
            if im.mode != "RGB": im = im.convert("RGB")
            if im.width > mw: im = im.resize((mw, max(1, int(im.height*(mw/float(im.width))))))
            ow, oh = im.size; buf = io.BytesIO(); im.save(buf, format="JPEG", quality=q, optimize=True); fb = buf.getvalue()
    except Exception as e1: errs.append(f"PIL/MSS: {e1}")
    if not fb and sn == "Windows":
        try: fb, ow, oh = _win_capture_gdiplus(mons[mi], mw, q)
        except Exception as eg:
            errs.append(f"GDI+: {eg}")
            try: fb, ow, oh = _win_capture_ps(mi, mw)
            except Exception as ep: errs.append(f"PS: {ep}")
    elif not fb and sn == "Darwin" and shutil.which("screencapture"):
        tmp = os.path.join(tempfile.gettempdir(), f"it_rd_mac_{os.getpid()}.jpg")
        try:
            subprocess.run(["screencapture","-x","-t","jpg",tmp], timeout=8, stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True)
            if os.path.exists(tmp) and os.path.getsize(tmp) > 100: fb, fm, ow, oh = _finalize_img_file(tmp, mw, q)
        except Exception as em: errs.append(f"macOS: {em}")
        finally:
            if os.path.exists(tmp):
                try: os.remove(tmp)
                except Exception: pass
    elif not fb and (ia or sn == "Linux"):
        env = _linux_gui_env() if not ia else os.environ.copy(); tb = os.path.join(tempfile.gettempdir(), f"it_rd_x_{os.getpid()}")
        cands = ([("screencap",["screencap","-p",f"{tb}.png"],f"{tb}.png"),("termux-screenshot",["termux-screenshot","-f",f"{tb}.png"],f"{tb}.png"),("scrot",["scrot","-q",str(q),f"{tb}.jpg"],f"{tb}.jpg")] if ia else ([("grim",["grim","-t","jpeg","-q",str(q),f"{tb}.jpg"],f"{tb}.jpg")] if env.get("WAYLAND_DISPLAY") else []) + [("scrot",["scrot","-q",str(q),f"{tb}.jpg"],f"{tb}.jpg"),("maim",["maim","-f","jpg","-m","7",f"{tb}.jpg"],f"{tb}.jpg"),("import",["import","-window","root","-quality",str(q),f"{tb}.jpg"],f"{tb}.jpg"),("gnome-screenshot",["gnome-screenshot","-f",f"{tb}.png"],f"{tb}.png"),("spectacle",["spectacle","-b","-n","-o",f"{tb}.png"],f"{tb}.png"),("xfce4-screenshooter",["xfce4-screenshooter","-f","-s",f"{tb}.png"],f"{tb}.png")])
        for tn, cl, op in cands:
            if not shutil.which(cl[0]): continue
            try:
                if os.path.exists(op): os.remove(op)
                pr = subprocess.run(cl, env=env, timeout=8, stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True)
                if os.path.exists(op) and os.path.getsize(op) > 100:
                    fb, fm, ow, oh = _finalize_img_file(op, mw, q)
                    if os.path.exists(op): os.remove(op)
                    if fb: break
                else: errs.append(f"{tn}: {(pr.stderr or pr.stdout or '').strip()[:80] or pr.returncode}")
            except Exception as ec: errs.append(f"{tn}: {ec}")
            finally:
                if os.path.exists(op):
                    try: os.remove(op)
                    except Exception: pass
    if not fb:
        REMOTE_LAST_CAPTURE_ERROR = (" | ".join(errs) or "Sin motor de captura disponible.")[:240]
        if time.time() - REMOTE_LAST_ERR_LOG_AT >= 15.0: REMOTE_LAST_ERR_LOG_AT = time.time(); print(f"[CAPTURA ERROR] {REMOTE_LAST_CAPTURE_ERROR}")
        return None
    if len(fb) > 220_000 and sn == "Windows" and mw > 760:
        try:
            sb, sw, sh = _win_capture_gdiplus(mons[mi], 760, 42)
            if sb and len(sb) < len(fb): fb, ow, oh = sb, sw, sh
        except Exception: pass
    REMOTE_LAST_CAPTURE_ERROR = ""; REMOTE_FRAME_SEQ += 1
    return {"data_url": f"data:{fm};base64,{base64.b64encode(fb).decode('ascii')}", "width": ow or mons[mi]["width"], "height": oh or mons[mi]["height"], "monitor_index": mi, "monitor_count": max(1, len(mons)), "seq": REMOTE_FRAME_SEQ, "captured_at": utc_now_iso()}

def _norm_to_abs(nx, ny, mi=0):
    ms = _get_monitor_rects(); m = ms[max(0, min(len(ms)-1, int(mi or 0)))]
    return int(m["left"] + max(0.0,min(1.0,float(nx)))*m["width"]), int(m["top"] + max(0.0,min(1.0,float(ny)))*m["height"])

def _win_vk(k):
    kl = str(k or "").lower()
    if kl in _WIN_VK: return _WIN_VK[kl]
    if len(kl) == 1:
        ch = ord(kl.upper())
        if 48 <= ch <= 90: return ch
        try:
            r = ctypes.windll.user32.VkKeyScanW(ord(k))
            if r != -1: return r & 0xFF
        except Exception: pass
    return 0

def _send_win_unicode(text):
    u32, up = ctypes.windll.user32, ctypes.c_size_t
    class MI(ctypes.Structure): _fields_=[("dx",ctypes.c_long),("dy",ctypes.c_long),("mouseData",ctypes.c_ulong),("dwFlags",ctypes.c_ulong),("time",ctypes.c_ulong),("dwExtraInfo",up)]
    class KI(ctypes.Structure): _fields_=[("wVk",ctypes.c_ushort),("wScan",ctypes.c_ushort),("dwFlags",ctypes.c_ulong),("time",ctypes.c_ulong),("dwExtraInfo",up)]
    class HI(ctypes.Structure): _fields_=[("uMsg",ctypes.c_ulong),("wParamL",ctypes.c_ushort),("wParamH",ctypes.c_ushort)]
    class INP(ctypes.Structure):
        class _U(ctypes.Union): _fields_=[("mi",MI),("ki",KI),("hi",HI)]
        _anonymous_=("u",); _fields_=[("type",ctypes.c_ulong),("u",_U)]
    u32.SendInput.argtypes=[ctypes.c_uint,ctypes.POINTER(INP),ctypes.c_int]
    for ch in str(text or "").replace(chr(13)+chr(10), chr(10)).replace(chr(13), chr(10)):
        if ch in (chr(10), chr(9)): vk = 0x0D if ch == chr(10) else 0x09; _win_key_event(vk,False); _win_key_event(vk,True); continue
        raw = ch.encode("utf-16-le")
        for i in range(0,len(raw),2):
            cu = int.from_bytes(raw[i:i+2],"little"); d, u = INP(type=1), INP(type=1); d.ki = KI(0,cu,0x0004,0,0); u.ki = KI(0,cu,0x0006,0,0)
            u32.SendInput(1,ctypes.byref(d),ctypes.sizeof(INP)); u32.SendInput(1,ctypes.byref(u),ctypes.sizeof(INP))

def _resolve_path(rp):
    h = os.path.expanduser("~")
    if not rp or rp == "__HOME__": return ("/sdcard" if os.path.isdir("/sdcard") else "/") if (_is_android() and not os.path.isdir(h)) else h
    if rp == "__DESKTOP__": return ("/sdcard" if os.path.isdir("/sdcard") else h) if _is_android() else os.path.join(h,"Desktop")
    if rp == "__DOWNLOADS__":
        if _is_android():
            for c in ("/sdcard/Download",os.path.join(h,"storage","downloads"),os.path.join(h,"Downloads")):
                if os.path.isdir(c): return c
        return os.path.join(h,"Downloads")
    if "\\x00" in rp: raise ValueError("Ruta invalida.")
    return os.path.abspath(rp)

def _get_clip():
    sn = platform.system()
    if sn == "Windows": return run_cmd(["powershell","-NoProfile","-Command","Get-Clipboard -Raw"],6)
    if sn == "Darwin": return run_cmd(["pbpaste"],5)
    if _is_android() and shutil.which("termux-clipboard-get"): return run_cmd(["termux-clipboard-get"],5)
    env = _linux_gui_env()
    for t, c in (("wl-paste",["wl-paste","--no-newline"]),("xclip",["xclip","-o","-selection","clipboard"]),("xsel",["xsel","--clipboard","--output"])):
        if shutil.which(t):
            p = subprocess.run(c, env=env, capture_output=True, text=True, timeout=5)
            if p.returncode == 0 or t != "wl-paste": return p.stdout or ""
    raise RuntimeError("Sin utilidad de portapapeles.")

def _set_clip(text):
    sn, s = platform.system(), str(text or "")
    if sn == "Windows": subprocess.run(["clip"],input=s.encode("utf-16le"),timeout=6,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL); return
    if sn == "Darwin": subprocess.run(["pbcopy"],input=s.encode("utf-8"),timeout=5,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL); return
    if _is_android() and shutil.which("termux-clipboard-set"): subprocess.run(["termux-clipboard-set",s],timeout=5,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL); return
    env = _linux_gui_env()
    for cond, cmd in ((env.get("WAYLAND_DISPLAY") and shutil.which("wl-copy"),["wl-copy"]),(shutil.which("xclip"),["xclip","-i","-selection","clipboard"]),(shutil.which("xsel"),["xsel","--clipboard","--input"]),(shutil.which("wl-copy"),["wl-copy"])):
        if cond: subprocess.run(cmd,input=s.encode("utf-8"),env=env,timeout=5,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL); return
    raise RuntimeError("Sin utilidad de portapapeles.")

def _mac_cg_mouse(act, x=0, y=0, btn="left", clicks=1, x2=0, y2=0, dx=0, dy=0):
    class _CGP(ctypes.Structure): _fields_=[("x",ctypes.c_double),("y",ctypes.c_double)]
    cg, cf = ctypes.CDLL("/System/Library/Frameworks/CoreGraphics.framework/CoreGraphics"), ctypes.CDLL("/System/Library/Frameworks/CoreFoundation.framework/CoreFoundation")
    cg.CGEventCreateMouseEvent.argtypes, cg.CGEventCreateMouseEvent.restype = [ctypes.c_void_p,ctypes.c_uint32,_CGP,ctypes.c_uint32], ctypes.c_void_p
    cg.CGEventPost.argtypes = [ctypes.c_uint32,ctypes.c_void_p]; cg.CGEventSetIntegerValueField.argtypes = [ctypes.c_void_p,ctypes.c_uint32,ctypes.c_int64]
    cg.CGEventCreateScrollWheelEvent.argtypes, cg.CGEventCreateScrollWheelEvent.restype = [ctypes.c_void_p,ctypes.c_uint32,ctypes.c_uint32,ctypes.c_int32,ctypes.c_int32], ctypes.c_void_p
    cf.CFRelease.argtypes = [ctypes.c_void_p]
    bi = 1 if btn=="right" else (2 if btn=="middle" else 0); dt, ut, drt = (3,4,7) if btn=="right" else ((25,26,27) if btn=="middle" else (1,2,6))
    def post(et, px, py, cs=0):
        ev = cg.CGEventCreateMouseEvent(None, et, _CGP(float(px),float(py)), bi)
        if ev:
            if cs > 0: cg.CGEventSetIntegerValueField(ev,1,int(cs))
            cg.CGEventPost(0,ev); cf.CFRelease(ev)
    if act == "move": post(5,x,y)
    elif act == "click":
        post(5,x,y); time.sleep(0.01)
        for ci in range(1,clicks+1):
            post(dt,x,y,ci); time.sleep(0.015); post(ut,x,y,ci)
            if ci < clicks: time.sleep(0.055)
    elif act == "drag":
        post(5,x,y); time.sleep(0.015); post(dt,x,y,1)
        for i in range(1,9): t=i/8.0; post(drt,int(x+(x2-x)*t),int(y+(y2-y)*t),1); time.sleep(0.016)
        post(ut,x2,y2,1)
    elif act == "scroll":
        if x or y: post(5,x,y)
        ev = cg.CGEventCreateScrollWheelEvent(None,0,2,int(dy*3),int(dx*3))
        if ev: cg.CGEventPost(0,ev); cf.CFRelease(ev)

def _mac_send_key(k, mods=None):
    mmap = {"ctrl":"control down","control":"control down","alt":"option down","option":"option down","shift":"shift down","meta":"command down","win":"command down","super":"command down","command":"command down","cmd":"command down"}
    ml = [mmap[str(m).lower()] for m in (mods or []) if str(m).lower() in mmap]
    uc = (" using {" + ", ".join(ml) + "}") if ml else ""
    kl = str(k or "").lower()
    if kl in _MAC_KC: sc = f'tell application "System Events" to key code {_MAC_KC[kl]}{uc}'
    elif len(str(k or "")) == 1:
        ch_esc = str(k).replace(chr(92), chr(92)+chr(92)).replace(chr(34), chr(92)+chr(34))
        sc = f'tell application "System Events" to keystroke "{ch_esc}"{uc}'
    else: return False
    return subprocess.run(["osascript","-e",sc],timeout=5,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL).returncode == 0

def _lin_k(k, combo=False):
    kl = str(k or "").lower()
    return (_LIN_MC if combo else _LIN_MS).get(kl) or _LIN_K.get(kl, str(k))

def _and_run(cmd, timeout=6):
    p = subprocess.run(cmd, stdin=subprocess.DEVNULL, stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True, timeout=timeout)
    return (True, "") if p.returncode == 0 else (False, (p.stderr or p.stdout or f"exit {p.returncode}").strip()[:160])

def _win_click_xy(x, y, btn="left", clicks=1):
    u = ctypes.windll.user32; u.SetCursorPos(x, y)
    df, uf = (0x0008,0x0010) if btn=="right" else ((0x0020,0x0040) if btn=="middle" else (0x0002,0x0004))
    for i in range(clicks):
        u.mouse_event(df,0,0,0,0); time.sleep(0.015); u.mouse_event(uf,0,0,0,0)
        if i+1 < clicks: time.sleep(0.055)

def execute_remote_command(cmd):
    cid, ctype = str(cmd.get("id") or ""), str(cmd.get("type") or "")
    pl = cmd.get("payload") if isinstance(cmd.get("payload"), dict) else {}
    def done(ok, msg, data=None): return {"id":cid,"type":ctype,"ok":bool(ok),"message":str(msg)[:240],"data":data,"finished_at":utc_now_iso()}
    if not CONFIG.get("allow_remote_control", True): return done(False, "Control remoto deshabilitado.")
    sn, ia = platform.system(), _is_android()
    env = _linux_gui_env() if (sn == "Linux" and not ia) else None
    has_pg = HAS_PYAUTOGUI and not (sn == "Linux" and not env.get("DISPLAY"))
    try:
        if ctype == "input_batch":
            acts = pl.get("actions")
            if not isinstance(acts, list) or not acts: return done(False, "Lote vacio.")
            okc = sum(1 for i, sub in enumerate(acts[:25]) if isinstance(sub, dict) and str(sub.get("type") or "") in ("mouse_move","mouse_click","mouse_drag","mouse_scroll","key_press","key_combo","type_text","clipboard_set") and execute_remote_command({"id":f"{cid}_{i}","type":str(sub["type"]),"payload":sub.get("payload") if isinstance(sub.get("payload"),dict) else {}}).get("ok"))
            return done(okc > 0, f"Lote ejecutado ({okc}/{min(len(acts),25)})")
        if ctype == "mouse_move":
            _ensure_win_dpi_aware(); x, y = _norm_to_abs(pl.get("x",0.5), pl.get("y",0.5), pl.get("monitor_index",0))
            if sn == "Windows": ctypes.windll.user32.SetCursorPos(x, y)
            elif ia:
                if os.environ.get("DISPLAY") and shutil.which("xdotool"): subprocess.run(["xdotool","mousemove",str(x),str(y)], timeout=4)
                return done(True, f"Puntero {x},{y}")
            elif has_pg: pyautogui.moveTo(x, y)
            elif sn == "Darwin": _mac_cg_mouse("move", x, y)
            elif shutil.which("xdotool") and env and env.get("DISPLAY"): subprocess.run(["xdotool","mousemove",str(x),str(y)], env=env, timeout=4)
            elif shutil.which("ydotool"): subprocess.run(["ydotool","mousemove","--absolute","-x",str(x),"-y",str(y)], timeout=4)
            else: return done(False, "Sin motor de puntero.")
            return done(True, f"Cursor en {x},{y}")
        if ctype == "mouse_click":
            _ensure_win_dpi_aware(); x, y = _norm_to_abs(pl.get("x",0.5), pl.get("y",0.5), pl.get("monitor_index",0))
            btn, clicks = str(pl.get("button") or "left"), max(1, min(3, int(pl.get("clicks") or 1)))
            if sn == "Windows": _win_click_xy(x, y, btn, clicks)
            elif ia:
                if shutil.which("input"):
                    if btn == "right":
                        ok, er = _and_run(["input","swipe",str(x),str(y),str(x),str(y),"550"], 5)
                        return done(ok, f"Toque largo {x},{y}" if ok else f"Android fallo: {er}")
                    for ci in range(clicks):
                        ok, er = _and_run(["input","tap",str(x),str(y)], 5)
                        if not ok: return done(False, f"Android tap fallo: {er}")
                        if ci+1 < clicks: time.sleep(0.08)
                    return done(True, f"Tap Android x{clicks}")
                elif os.environ.get("DISPLAY") and shutil.which("xdotool"): subprocess.run(["xdotool","mousemove",str(x),str(y),"click","--repeat",str(clicks),"3" if btn=="right" else ("2" if btn=="middle" else "1")], timeout=5)
                else: return done(False, "Sin motor tactil Android.")
            elif has_pg: pyautogui.click(x=x, y=y, button=btn, clicks=clicks)
            elif sn == "Darwin": _mac_cg_mouse("click", x, y, btn, clicks)
            elif shutil.which("xdotool"): subprocess.run(["xdotool","mousemove",str(x),str(y),"click","--repeat",str(clicks),"3" if btn=="right" else ("2" if btn=="middle" else "1")], env=env, timeout=5)
            elif shutil.which("ydotool"):
                subprocess.run(["ydotool","mousemove","--absolute","-x",str(x),"-y",str(y)], timeout=4)
                for _ in range(clicks): subprocess.run(["ydotool","click","0xC1" if btn=="right" else ("0xC2" if btn=="middle" else "0xC0")], timeout=4)
            else: return done(False, "Sin motor de mouse.")
            return done(True, f"Clic {btn} x{clicks}")
        if ctype == "mouse_drag":
            _ensure_win_dpi_aware()
            x1, y1 = _norm_to_abs(pl.get("x1",0.5), pl.get("y1",0.5), pl.get("monitor_index",0))
            x2, y2 = _norm_to_abs(pl.get("x2",0.5), pl.get("y2",0.5), pl.get("monitor_index",0))
            btn, steps = str(pl.get("button") or "left"), max(4, min(14, int(pl.get("steps") or 8)))
            if sn == "Windows":
                u = ctypes.windll.user32; df, uf = (0x0008,0x0010) if btn=="right" else ((0x0020,0x0040) if btn=="middle" else (0x0002,0x0004))
                u.SetCursorPos(x1,y1); time.sleep(0.02); u.mouse_event(df,0,0,0,0)
                for i in range(1,steps+1): t=i/float(steps); u.SetCursorPos(int(x1+(x2-x1)*t),int(y1+(y2-y1)*t)); time.sleep(0.016)
                u.mouse_event(uf,0,0,0,0)
            elif ia:
                if shutil.which("input"):
                    ok, er = _and_run(["input","swipe",str(x1),str(y1),str(x2),str(y2),"260"], 6)
                    return done(ok, "Swipe Android OK" if ok else f"Swipe fallo: {er}")
                return done(False, "Sin motor tactil Android.")
            elif has_pg: pyautogui.moveTo(x1,y1); pyautogui.dragTo(x2,y2,duration=0.22,button=btn if btn in ("left","right","middle") else "left")
            elif sn == "Darwin": _mac_cg_mouse("drag", x1, y1, btn, 1, x2, y2)
            elif shutil.which("xdotool"):
                bn = "3" if btn=="right" else ("2" if btn=="middle" else "1")
                args = ["xdotool","mousemove",str(x1),str(y1),"mousedown",bn] + sum((["mousemove","--sync",str(int(x1+(x2-x1)*(i/float(steps)))),str(int(y1+(y2-y1)*(i/float(steps))))] for i in range(1,steps+1)),[]) + ["mouseup",bn]
                subprocess.run(args, env=env, timeout=7)
            elif shutil.which("ydotool"):
                subprocess.run(["ydotool","mousemove","--absolute","-x",str(x1),"-y",str(y1)],timeout=4); subprocess.run(["ydotool","click","0x41" if btn=="right" else "0x40"],timeout=4)
                for i in range(1,steps+1): t=i/float(steps); subprocess.run(["ydotool","mousemove","--absolute","-x",str(int(x1+(x2-x1)*t)),"-y",str(int(y1+(y2-y1)*t))],timeout=3)
                subprocess.run(["ydotool","click","0x81" if btn=="right" else "0x80"],timeout=4)
            else: return done(False, "Sin motor de arrastre.")
            return done(True, f"Arrastre {btn} ejecutado")
        if ctype == "mouse_scroll":
            dy, dx = max(-18,min(18,int(pl.get("delta") if pl.get("delta") is not None else (pl.get("delta_y") or 0)))), max(-18,min(18,int(pl.get("delta_x") or 0)))
            sx, sy = _norm_to_abs(pl.get("x",0.5), pl.get("y",0.5), pl.get("monitor_index",0))
            if pl.get("x") is not None and pl.get("y") is not None:
                _ensure_win_dpi_aware()
                if sn == "Windows": ctypes.windll.user32.SetCursorPos(sx, sy)
                elif has_pg: pyautogui.moveTo(sx, sy)
            if sn == "Windows":
                if dy: ctypes.windll.user32.mouse_event(0x0800,0,0,int(dy*120),0)
                if dx: ctypes.windll.user32.mouse_event(0x1000,0,0,int(dx*120),0)
            elif ia:
                if shutil.which("input"):
                    ok, er = _and_run(["input","swipe",str(sx),str(sy),str(max(10,sx+max(-350,min(350,dx*90)))),str(max(10,sy+max(-500,min(500,dy*110)))),"220"],5)
                    if not ok: return done(False, f"Scroll Android fallo: {er}")
                else: return done(False, "Sin scroll Android.")
            elif has_pg:
                if dy: pyautogui.scroll(dy*90)
                if dx and hasattr(pyautogui,"hscroll"): pyautogui.hscroll(dx*90)
            elif sn == "Darwin": _mac_cg_mouse("scroll", sx, sy, "left", 1, 0, 0, dx, dy)
            elif shutil.which("xdotool"):
                if pl.get("x") is not None and pl.get("y") is not None: subprocess.run(["xdotool","mousemove",str(sx),str(sy)],env=env,timeout=3)
                if dy: subprocess.run(["xdotool","click","--repeat",str(abs(dy)),"4" if dy>0 else "5"],env=env,timeout=4)
                if dx: subprocess.run(["xdotool","click","--repeat",str(abs(dx)),"7" if dx>0 else "6"],env=env,timeout=4)
            else: return done(False, "Sin motor de scroll.")
            return done(True, f"Scroll ({dx},{dy}) aplicado")
        if ctype == "key_press":
            k = str(pl.get("key") or "")
            if not k: return done(False, "Tecla vacia.")
            if sn == "Windows":
                vk = _win_vk(k)
                if vk: _win_key_event(vk,False); time.sleep(0.01); _win_key_event(vk,True)
                elif len(k) == 1: _send_win_unicode(k)
            elif ia:
                kc = _AND_KC.get(k.lower())
                if kc and shutil.which("input"): ok, er = _and_run(["input","keyevent",str(kc)],5)
                elif len(k)==1 and shutil.which("input"): ok, er = _and_run(["input","text","%s" if k==" " else k],5)
                else: return done(False, f"Tecla no soportada en Android: {k}")
                if not ok: return done(False, er)
            elif has_pg: pyautogui.press(k)
            elif sn == "Darwin":
                if not _mac_send_key(k): return done(False, f"Tecla macOS fallo: {k}")
            elif shutil.which("xdotool"): subprocess.run(["xdotool","key",_lin_k(k)],env=env,timeout=4)
            elif shutil.which("wtype"): subprocess.run(["wtype","-k",_lin_k(k)],env=env,timeout=4)
            else: return done(False, "Sin motor de teclado.")
            return done(True, f"Tecla {k} enviada")
        if ctype == "key_combo":
            keys = [str(x).lower() for x in (pl.get("keys") or []) if x]
            if not keys: return done(False, "Atajo vacio.")
            if sn == "Windows":
                vks = [v for v in (_win_vk(k) for k in keys) if v]
                for v in vks: _win_key_event(v,False); time.sleep(0.015)
                time.sleep(0.015)
                for v in reversed(vks): _win_key_event(v,True); time.sleep(0.012)
            elif ia:
                if shutil.which("input"):
                    ok, er = _and_run(["input","keyevent","279"],5) if (set(keys)>= {"ctrl","v"} or set(keys)>={"control","v"}) else (_and_run(["input","keyevent",str(_AND_KC[keys[-1]])],5) if keys[-1] in _AND_KC else (False,"Atajo no soportado en Android."))
                    if not ok: return done(False, er)
                else: return done(False, "Sin entrada Android.")
            elif has_pg: pyautogui.hotkey(*[("command" if (sn=="Darwin" and k in ("meta","win","super")) else k) for k in keys])
            elif sn == "Darwin":
                if not _mac_send_key(keys[-1], keys[:-1]): return done(False, f"Atajo macOS fallo")
            elif shutil.which("xdotool"): subprocess.run(["xdotool","key","+".join(_lin_k(k,True) for k in keys)],env=env,timeout=4)
            elif shutil.which("wtype"):
                mods, main_k = [_lin_k(m,True) for m in keys[:-1]], _lin_k(keys[-1],False)
                subprocess.run(["wtype"] + sum((["-M",m] for m in mods),[]) + ["-k",main_k] + sum((["-m",m] for m in reversed(mods)),[]), env=env, timeout=4)
            else: return done(False, "Sin motor de atajos.")
            return done(True, f"Atajo {'+'.join(keys)}")
        if ctype == "type_text":
            txt = str(pl.get("text") or "")[:12000 if pl.get("use_clipboard") else 1500]
            if pl.get("click_first") and pl.get("x") is not None and pl.get("y") is not None:
                _ensure_win_dpi_aware(); tx, ty = _norm_to_abs(pl.get("x",0.5), pl.get("y",0.5), pl.get("monitor_index",0))
                if sn == "Windows": _win_click_xy(tx, ty, "left", 1)
                elif ia and shutil.which("input"): _and_run(["input","tap",str(tx),str(ty)],5)
                elif has_pg: pyautogui.click(x=tx, y=ty, button="left", clicks=1)
                elif sn == "Darwin": _mac_cg_mouse("click", tx, ty, "left", 1)
                elif shutil.which("xdotool"): subprocess.run(["xdotool","mousemove",str(tx),str(ty),"click","1"],env=env,timeout=4)
                elif shutil.which("ydotool"): subprocess.run(["ydotool","mousemove","--absolute","-x",str(tx),"-y",str(ty)],timeout=4); subprocess.run(["ydotool","click","0xC0"],timeout=4)
                time.sleep(0.06)
            if pl.get("use_clipboard"):
                _set_clip(txt); time.sleep(0.04)
                if sn == "Windows":
                    _win_key_event(0x11,False); time.sleep(0.02); _win_key_event(0x56,False); time.sleep(0.02); _win_key_event(0x56,True); time.sleep(0.02); _win_key_event(0x11,True)
                    if pl.get("press_enter"): time.sleep(0.03); _win_key_event(0x0D,False); _win_key_event(0x0D,True)
                elif ia and shutil.which("input"):
                    ok, er = _and_run(["input","keyevent","279"],5)
                    if not ok: return done(False, er)
                    if pl.get("press_enter"): _and_run(["input","keyevent","66"],4)
                elif sn == "Darwin":
                    _mac_send_key("v",["command"])
                    if pl.get("press_enter"): time.sleep(0.02); _mac_send_key("return")
                elif has_pg:
                    pyautogui.hotkey("ctrl","v")
                    if pl.get("press_enter"): pyautogui.press("enter")
                elif shutil.which("xdotool"):
                    subprocess.run(["xdotool","key","ctrl+v"],env=env,timeout=4)
                    if pl.get("press_enter"): subprocess.run(["xdotool","key","Return"],env=env,timeout=3)
                elif shutil.which("wtype"):
                    subprocess.run(["wtype","-M","ctrl","v","-m","ctrl"],env=env,timeout=4)
                    if pl.get("press_enter"): subprocess.run(["wtype","-k","Return"],env=env,timeout=3)
                else: return done(False, "Sin motor para pegar.")
                return done(True, f"Texto pegado ({len(txt)} chars)")
            if sn == "Windows":
                _send_win_unicode(txt)
                if pl.get("press_enter"): _win_key_event(0x0D,False); _win_key_event(0x0D,True)
            elif ia and shutil.which("input"):
                if any(ord(c)>126 for c in txt) and shutil.which("termux-clipboard-set"): _set_clip(txt); time.sleep(0.04); ok, er = _and_run(["input","keyevent","279"],5)
                else: ok, er = _and_run(["input","text",txt.replace(" ","%s").replace(chr(10),"")],8)
                if not ok: return done(False, er)
                if pl.get("press_enter"): _and_run(["input","keyevent","66"],4)
            elif sn == "Darwin":
                if len(txt)>60 or chr(10) in txt or chr(13) in txt or any(ord(c)>126 for c in txt): _set_clip(txt); time.sleep(0.04); _mac_send_key("v",["command"])
                else:
                    t_esc = str(txt).replace(chr(92), chr(92)+chr(92)).replace(chr(34), chr(92)+chr(34))
                    subprocess.run(["osascript","-e",f'tell application "System Events" to keystroke "{t_esc}"'],timeout=8,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
                if pl.get("press_enter"): time.sleep(0.02); _mac_send_key("return")
            elif has_pg:
                pyautogui.write(txt, interval=0.008)
                if pl.get("press_enter"): pyautogui.press("enter")
            elif shutil.which("xdotool"):
                subprocess.run(["xdotool","type","--clearmodifiers","--delay","6",txt],env=env,timeout=8)
                if pl.get("press_enter"): subprocess.run(["xdotool","key","Return"],env=env,timeout=3)
            elif shutil.which("wtype"):
                subprocess.run(["wtype",txt],env=env,timeout=8)
                if pl.get("press_enter"): subprocess.run(["wtype","-k","Return"],env=env,timeout=3)
            elif shutil.which("ydotool"):
                subprocess.run(["ydotool","type",txt],timeout=8)
                if pl.get("press_enter"): subprocess.run(["ydotool","key","28:1","28:0"],timeout=3)
            else: return done(False, "Sin motor para escribir.")
            return done(True, f"Texto enviado ({len(txt)} chars)")
        if ctype == "screenshot":
            f = capture_screen_frame(pl.get("monitor_index",0), 1280, 75)
            return done(True, "Captura lista", f) if f else done(False, f"Captura fallida: {REMOTE_LAST_CAPTURE_ERROR or 'Sin motor'}")
        if ctype == "clipboard_get": return done(True, "Portapapeles leido", {"text": _get_clip()[:12000]})
        if ctype == "clipboard_set": _set_clip(str(pl.get("text") or "")[:12000]); return done(True, "Portapapeles actualizado")
        if ctype == "popup_message":
            t, m = str(pl.get("title") or "Soporte TI")[:100], str(pl.get("message") or "")[:500]
            if not m: return done(False, "Mensaje vacio.")
            if sn == "Windows": threading.Thread(target=lambda: ctypes.windll.user32.MessageBoxW(0,m,t,0x40|0x40000),daemon=True).start()
            elif sn == "Darwin": subprocess.Popen(["osascript","-e",f'display dialog "{m.replace(chr(34),chr(39))}" with title "{t.replace(chr(34),chr(39))}" buttons {{"OK"}} default button "OK"'])
            elif ia:
                if shutil.which("termux-notification"): subprocess.Popen(["termux-notification","--title",t,"--content",m])
                if shutil.which("termux-toast"): subprocess.Popen(["termux-toast",f"{t}: {m}"])
            elif shutil.which("notify-send"): subprocess.Popen(["notify-send",t,m],env=env)
            elif shutil.which("zenity"): subprocess.Popen(["zenity","--info",f"--title={t}",f"--text={m}"],env=env)
            elif shutil.which("kdialog"): subprocess.Popen(["kdialog","--title",t,"--msgbox",m],env=env)
            return done(True, "Aviso mostrado")
        if ctype == "open_target":
            tgt = str(pl.get("target") or "").strip()[:300]
            if not tgt: return done(False, "Vacio.")
            if re.match(r"^https?://", tgt, re.I):
                if ia: subprocess.Popen(["termux-open-url",tgt] if shutil.which("termux-open-url") else ["am","start","-a","android.intent.action.VIEW","-d",tgt])
                elif sn == "Linux" and shutil.which("xdg-open"): subprocess.Popen(["xdg-open",tgt],env=env)
                else: webbrowser.open(tgt)
                return done(True, f"URL abierta: {tgt}")
            if not re.match(r"^[A-Za-z0-9_\.\-\s:/\\\]+$", tgt): return done(False, "Aplicacion no permitida.")
            if sn == "Windows": os.startfile(tgt)
            elif sn == "Darwin": subprocess.Popen(["open","-a",tgt])
            elif ia: subprocess.Popen(["monkey","-p",tgt,"-c","android.intent.category.LAUNCHER","1"] if ("." in tgt and shutil.which("monkey")) else (["termux-open",tgt] if shutil.which("termux-open") else [tgt]))
            elif shutil.which(tgt.split()[0]): subprocess.Popen(tgt.split(),env=env)
            elif shutil.which("xdg-open"): subprocess.Popen(["xdg-open",tgt],env=env)
            else: subprocess.Popen([tgt],env=env)
            return done(True, f"Ejecutado: {tgt}")
        if ctype == "audio_action":
            aud = str(pl.get("audio") or "")
            if sn == "Windows":
                vk = _WIN_VK.get("vol_mute" if aud=="mute" else ("vol_up" if aud=="vol_up" else "vol_down"),0)
                for _ in range(1 if aud=="mute" else 4):
                    if vk: ctypes.windll.user32.keybd_event(vk,0,0,0); ctypes.windll.user32.keybd_event(vk,0,2,0)
            elif sn == "Darwin": subprocess.run(["osascript","-e","set volume output muted not (output muted of (get volume settings))" if aud=="mute" else f"set volume output volume ((output volume of (get volume settings)) {'+' if aud=='vol_up' else '-'} 10)"],timeout=5)
            elif ia and shutil.which("input"): _and_run(["input","keyevent",str(164 if aud=="mute" else (24 if aud=="vol_up" else 25))],5)
            elif shutil.which("wpctl"): subprocess.run(["wpctl","set-mute" if aud=="mute" else "set-volume","@DEFAULT_AUDIO_SINK@","toggle" if aud=="mute" else ("10%+" if aud=="vol_up" else "10%-")],env=env,timeout=5)
            elif shutil.which("pactl"): subprocess.run(["pactl","set-sink-mute" if aud=="mute" else "set-sink-volume","@DEFAULT_SINK@","toggle" if aud=="mute" else ("+10%" if aud=="vol_up" else "-10%")],env=env,timeout=5)
            elif shutil.which("amixer"): subprocess.run(["amixer","sset","Master","toggle" if aud=="mute" else ("10%+" if aud=="vol_up" else "10%-")],env=env,timeout=5)
            else: return done(False, "Sin controlador de audio.")
            return done(True, f"Audio: {aud}")
        if ctype == "power_action":
            pw = str(pl.get("power") or "")
            if pw == "lock":
                if sn == "Windows": ctypes.windll.user32.LockWorkStation()
                elif sn == "Darwin": subprocess.Popen(["pmset","displaysleepnow"])
                elif ia and shutil.which("input"): _and_run(["input","keyevent","26"],5)
                elif shutil.which("loginctl"): subprocess.Popen(["loginctl","lock-session"],env=env)
                elif shutil.which("xdg-screensaver"): subprocess.Popen(["xdg-screensaver","lock"],env=env)
                elif shutil.which("dm-tool"): subprocess.Popen(["dm-tool","lock"],env=env)
                else: return done(False, "Sin comando de bloqueo.")
                return done(True, "Pantalla bloqueada")
            if pw == "sleep":
                if sn == "Windows": subprocess.Popen(["rundll32.exe","powrprof.dll,SetSuspendState","0,1,0"])
                elif sn == "Darwin": subprocess.Popen(["pmset","sleepnow"])
                elif ia and shutil.which("input"): _and_run(["input","keyevent","223"],5)
                else: subprocess.Popen(["systemctl","suspend"])
                return done(True, "Suspension iniciada")
            if pw == "logout":
                if ia: return done(False, "No aplica en Android.")
                subprocess.Popen(["shutdown","/l"] if sn=="Windows" else (["osascript","-e",'tell application "System Events" to log out'] if sn=="Darwin" else ["loginctl","terminate-user",getpass.getuser()]))
                return done(True, "Cierre de sesion")
            if pw in ("restart","shutdown"):
                is_r = pw == "restart"
                subprocess.Popen(["shutdown","/r" if is_r else "/s","/t","5"] if sn=="Windows" else (["osascript","-e",f'tell application "System Events" to {"restart" if is_r else "shut down"}'] if sn=="Darwin" else ((["reboot"] if is_r else ["reboot","-p"]) if ia else (["systemctl","reboot" if is_r else "poweroff"] if shutil.which("systemctl") else ["shutdown","-r" if is_r else "-h","+0"]))))
                return done(True, "Reinicio (5s)" if is_r else "Apagado (5s)")
            return done(False, "Accion de energia no reconocida.")
        if ctype == "process_list":
            procs = []
            if HAS_PSUTIL:
                for p in psutil.process_iter(["pid","name","cpu_percent","memory_info"]):
                    try:
                        i = p.info; mi = i.get("memory_info")
                        procs.append({"pid":int(i.get("pid") or 0),"name":str(i.get("name") or "")[:80],"cpu_percent":round(float(i.get("cpu_percent") or 0),1),"mem_mb":round((mi.rss/(1024*1024)),1) if mi else 0.0})
                    except Exception: continue
                procs.sort(key=lambda x: x.get("mem_mb") or 0, reverse=True); procs = procs[:80]
            elif sn == "Windows":
                for row in csv.reader(io.StringIO(run_cmd(["tasklist","/FO","CSV","/NH"],10))):
                    if len(row) >= 5 and len(procs) < 80: procs.append({"pid":int(re.sub(r"[^\d]","",row[1]) or 0),"name":row[0][:80],"mem_mb":round(int(re.sub(r"[^\d]","",row[4]) or 0)/1024.0,1)})
            else:
                for l in (run_cmd(["ps","-eo","pid,comm,pcpu,rss","--no-headers"],8) or run_cmd(["ps","-A","-o","PID,NAME,RSS"],8)).splitlines()[:80]:
                    ps = l.split()
                    if len(ps)>=3 and ps[0].isdigit(): procs.append({"pid":int(ps[0]),"name":ps[1][:80],"cpu_percent":float(ps[2]) if len(ps)>=4 and re.match(r"^[\d.]+$",ps[2]) else 0.0,"mem_mb":round(int(ps[3 if len(ps)>=4 else 2])/1024.0,1) if ps[3 if len(ps)>=4 else 2].isdigit() else 0.0})
            return done(True, f"{len(procs)} procesos", {"processes": procs})
        if ctype == "process_kill":
            pid = int(pl.get("pid") or 0)
            if pid <= 0 or pid == os.getpid(): return done(False, "PID invalido.")
            if sn == "Windows": subprocess.run(["taskkill","/F","/PID",str(pid)],timeout=8,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
            else: os.kill(pid, signal.SIGTERM)
            return done(True, f"PID {pid} finalizado")
        if ctype == "file_list":
            tgt = _resolve_path(str(pl.get("path") or ""))
            if not os.path.isdir(tgt): return done(False, f"No es directorio: {tgt}")
            ents = []
            for nm in sorted(os.listdir(tgt), key=lambda n: (not os.path.isdir(os.path.join(tgt,n)), n.lower()))[:120]:
                fp = os.path.join(tgt,nm)
                try: st = os.stat(fp); ents.append({"name":nm,"path":fp,"is_dir":os.path.isdir(fp),"size":int(st.st_size) if os.path.isfile(fp) else 0,"modified":datetime.datetime.fromtimestamp(st.st_mtime).strftime("%Y-%m-%d %H:%M")})
                except Exception: continue
            return done(True, f"{len(ents)} elementos", {"path":tgt,"parent":os.path.dirname(tgt),"entries":ents})
        if ctype == "file_mkdir":
            bd, nm = _resolve_path(str(pl.get("dir_path") or "")), str(pl.get("name") or "").strip()
            if not nm or os.sep in nm or "/" in nm or chr(92) in nm or nm in (".",".."): return done(False, "Nombre invalido.")
            os.makedirs(os.path.join(bd,nm), exist_ok=True); return done(True, f"Carpeta creada: {nm}")
        if ctype == "file_delete":
            tgt = _resolve_path(str(pl.get("path") or ""))
            if os.path.isdir(tgt): shutil.rmtree(tgt)
            elif os.path.isfile(tgt): os.remove(tgt)
            else: return done(False, "No encontrado.")
            return done(True, f"Eliminado: {os.path.basename(tgt)}")
        if ctype == "file_download":
            tgt = _resolve_path(str(pl.get("path") or ""))
            if not os.path.isfile(tgt): return done(False, "No encontrado.")
            sz = os.path.getsize(tgt)
            if sz > 550*1024: return done(False, f"Excede 550 KB ({round(sz/1024)} KB).")
            return done(True, f"Descargando {os.path.basename(tgt)}", {"name":os.path.basename(tgt),"size":sz,"base64":base64.b64encode(open(tgt,"rb").read()).decode("ascii")})
        if ctype == "file_upload":
            bd, nm, b64 = _resolve_path(str(pl.get("dir_path") or "")), os.path.basename(str(pl.get("name") or "").strip()), str(pl.get("base64") or "")
            if not nm or not b64: return done(False, "Datos incompletos.")
            raw = base64.b64decode(b64)
            if len(raw) > 550*1024: return done(False, "Excede 550 KB.")
            with open(os.path.join(bd,nm),"wb") as f: f.write(raw)
            return done(True, f"Guardado: {nm}")
        if ctype == "terminal_exec":
            cs = str(pl.get("command") or "").strip()[:1000]
            if not cs: return done(False, "Comando vacio.")
            pr = subprocess.run(["powershell","-NoProfile","-Command",cs] if sn=="Windows" else ["sh","-c",cs], capture_output=True, text=True, timeout=15, encoding="utf-8", errors="replace")
            comb = ((pr.stdout or "") + ((chr(10) + pr.stderr) if pr.stderr else "")).strip()
            if len(comb) > 16000: comb = comb[:16000] + chr(10) + "...[truncado]"
            return done(pr.returncode == 0, f"Salida: {pr.returncode}", {"output":comb or "(Sin salida)","code":pr.returncode})
        return done(False, f"No soportado: {ctype}")
    except subprocess.TimeoutExpired: return done(False, "Tiempo agotado.")
    except Exception as exc: return done(False, f"Error: {exc}")

def _direct_remote_request(method, path_s, body_obj=None):
    hdrs = {"X-Bridge-Token": CONFIG["bridge_token"], "User-Agent": f"ITToolsBridge/{AGENT_VERSION}"}
    data = json.dumps(body_obj).encode("utf-8") if body_obj is not None else None
    if data is not None: hdrs["Content-Type"] = "application/json"
    req = urllib.request.Request(f"{CONFIG['server_url']}{path_s}", data=data, headers=hdrs, method=method)
    try:
        with urllib.request.urlopen(req, timeout=8) as r:
            raw = r.read().decode("utf-8", errors="ignore").strip(); return json.loads(raw) if raw else {"ok": True}
    except Exception: return None

def cloud_remote_step(cid, did, ser):
    global REMOTE_HANDLED_IDS, REMOTE_LAST_FRAME_AT
    ex = _find_existing_equipment(cid, did, ser)
    if not ex or not ex.get("id"): return False
    eq_id = urllib.parse.quote(str(ex["id"]), safe="")
    hw = dict(ex.get("hw_data") or {}) if isinstance(ex.get("hw_data"), dict) else {}
    rd = dict(hw.get("remote_desktop") or {}) if isinstance(hw.get("remote_desktop"), dict) else {}
    sess = rd.get("session") if isinstance(rd.get("session"), dict) else {}
    if not sess.get("active") or _parse_iso_ts(sess.get("expires_at")) <= time.time(): return False
    caps, did_chg, had_cmds = detect_remote_capabilities(), False, False
    if not isinstance(rd.get("capabilities"), dict): rd["capabilities"], did_chg = caps, True
    cmds = rd.get("commands") if isinstance(rd.get("commands"), list) else []
    res_l = rd.get("results") if isinstance(rd.get("results"), list) else []
    pend = [c for c in cmds if isinstance(c, dict) and str(c.get("id") or "") not in REMOTE_HANDLED_IDS]
    if pend:
        had_cmds = True
        for c in pend[:12]:
            cid_ = str(c.get("id") or ""); res = execute_remote_command(c); REMOTE_HANDLED_IDS.append(cid_)
            if len(REMOTE_HANDLED_IDS) > 200: REMOTE_HANDLED_IDS = REMOTE_HANDLED_IDS[-140:]
            if str(c.get("type") or "") not in _QUIET_INPUT or not res.get("ok"): res_l = [res] + [x for x in res_l if isinstance(x, dict) and x.get("id") != res.get("id")]
        rd["commands"] = [c for c in cmds if str((c or {}).get("id") or "") not in set(REMOTE_HANDLED_IDS[-140:])][-10:]
        rd["results"], did_chg = res_l[:20], True
        if caps.get("screen_capture") and time.time() - REMOTE_LAST_FRAME_AT >= 0.28:
            fr = capture_screen_frame(int(sess.get("monitor_index") or 0), int(sess.get("max_width") or 1120), int(sess.get("quality") or 60)); REMOTE_LAST_FRAME_AT = time.time()
            if fr: fr["transport"] = "cloud"; rd["frame"] = fr
        fex = _find_existing_equipment(cid, did, ser)
        fhw = dict(fex.get("hw_data") or {}) if isinstance(fex,dict) and isinstance(fex.get("hw_data"),dict) else hw
        frd = dict(fhw.get("remote_desktop") or {}) if isinstance(fhw.get("remote_desktop"),dict) else rd
        hset = set(REMOTE_HANDLED_IDS[-140:])
        frd["commands"] = [c for c in (frd.get("commands") if isinstance(frd.get("commands"),list) else []) if str((c or {}).get("id") or "") not in hset][-10:]
        frd["results"], frd["capabilities"] = rd["results"], caps
        if rd.get("frame"): frd["frame"] = rd["frame"]
        fhw["remote_desktop"] = frd; _supabase_request("PATCH", f"it_equipment?id=eq.{eq_id}", {"hw_data": fhw}); hw, rd, did_chg = fhw, frd, False
    if caps.get("screen_capture") and time.time() - REMOTE_LAST_FRAME_AT >= (0.28 if had_cmds else 0.55):
        fr_img = capture_screen_frame(int(sess.get("monitor_index") or 0), int(sess.get("max_width") or 1120), int(sess.get("quality") or 60)); REMOTE_LAST_FRAME_AT = time.time()
        if fr_img:
            fr_img["transport"] = "cloud"; lt = _find_existing_equipment(cid, did, ser)
            if isinstance(lt,dict) and isinstance(lt.get("hw_data"),dict): hw = dict(lt["hw_data"]); rd = dict(hw.get("remote_desktop") or {}) if isinstance(hw.get("remote_desktop"),dict) else rd
            rd["frame"], rd["capabilities"], did_chg = fr_img, caps, True
            if rd.get("last_error"): rd["last_error"] = ""
        elif REMOTE_LAST_CAPTURE_ERROR and rd.get("last_error") != REMOTE_LAST_CAPTURE_ERROR: rd["last_error"], rd["capabilities"], did_chg = REMOTE_LAST_CAPTURE_ERROR, caps, True
    if did_chg: hw["remote_desktop"] = rd; _supabase_request("PATCH", f"it_equipment?id=eq.{eq_id}", {"hw_data": hw})
    return True

def direct_remote_step(cid, did):
    global REMOTE_HANDLED_IDS, REMOTE_LAST_FRAME_AT
    data = _direct_remote_request("GET", f"/api/it-tools/bridge/remote/poll?companyId={urllib.parse.quote(cid,safe='')}&deviceId={urllib.parse.quote(did,safe='')}")
    if not isinstance(data,dict) or not data.get("ok"): return False
    sess = data.get("session") or {}; active = bool(sess.get("active")); caps = detect_remote_capabilities(); had_cmds = False
    for c in (data.get("commands") or []):
        id_ = str((c or {}).get("id") or "")
        if not id_ or id_ in REMOTE_HANDLED_IDS: continue
        had_cmds = True; res = execute_remote_command(c); REMOTE_HANDLED_IDS.append(id_)
        if len(REMOTE_HANDLED_IDS) > 200: REMOTE_HANDLED_IDS = REMOTE_HANDLED_IDS[-140:]
        if str((c or {}).get("type") or "") not in _QUIET_INPUT or not res.get("ok"):
            _direct_remote_request("POST", "/api/it-tools/bridge/remote/result", {"company_id":cid,"device_id":did,"result":res})
    if active and caps.get("screen_capture") and time.time() - REMOTE_LAST_FRAME_AT >= (0.14 if had_cmds else 0.24):
        f = capture_screen_frame(int(sess.get("monitor_index") or 0), int(sess.get("max_width") or 1120), int(sess.get("quality") or 60)); REMOTE_LAST_FRAME_AT = time.time()
        if f: f["transport"] = "direct"; _direct_remote_request("POST", "/api/it-tools/bridge/remote/frame", {"company_id":cid,"device_id":did,"frame":f,"capabilities":caps})
    return active

def main():
    hn = socket.gethostname(); shw = collect_static_hardware(); dinv = collect_peripherals_and_software(); inv_t = time.time(); inv_iso = utc_now_iso()
    pmac = format_mac(uuid.getnode()); did = "pc_" + hashlib.sha256(f"{shw.get('serial') or ''}|{pmac}|{hn}".encode("utf-8")).hexdigest()[:16]
    osn = "Android" if _is_android() else ("macOS" if platform.system()=="Darwin" else platform.system())
    osv = (f"Android {run_cmd(['getprop','ro.build.version.release'])}" if run_cmd(["getprop","ro.build.version.release"]) else "Android") if _is_android() else f"{osn} {platform.release()}"
    osa = platform.machine() or platform.architecture()[0]
    try: osu = getpass.getuser()
    except Exception: osu = "Usuario"
    resp, iv = (CONFIG.get("default_responsible") or "").strip() or osu, max(2, min(300, int(CONFIG.get("interval_sec") or 5)))
    if HAS_PSUTIL:
        try: psutil.cpu_percent(interval=None)
        except Exception: pass
    caps = detect_remote_capabilities()
    print(f"Puente TI v{AGENT_VERSION} | {hn} ({did}) | {osv} | Remoto: {'ACTIVO' if CONFIG.get('allow_remote_control',True) else 'OFF'} ({caps['screen_backend']} / {caps['input_backend']})")
    def snap(act="heartbeat"):
        nonlocal dinv, inv_t, inv_iso
        if act == "heartbeat" and time.time() - inv_t >= 600:
            try: dinv = collect_peripherals_and_software(); inv_t = time.time(); inv_iso = utc_now_iso()
            except Exception: pass
        pip = get_primary_ip(); ifs = collect_interfaces(pip, pmac, shw.get("mask","")); ci = next((i for i in ifs if i.get("ip")==pip), ifs[0] if ifs else {})
        ram, cp, (cm, cc), dsk = collect_ram(), collect_cpu_percent(), collect_cpu_freq(), collect_disks()
        bp, bpl = collect_battery(); pt = collect_power_and_thermal(bp, bpl); pt["power_plan"], pt["battery_health"] = dinv.get("power_plan") or "", dinv.get("battery_health") or ""
        dt = shw.get("device_type","PC"); ct = (dinv.get("chassis",{}).get("chassis_type") or "").lower()
        if any(w in ct for w in ("laptop","notebook","portátil","convertible")) or (bp is not None and dt=="PC"): dt = "Laptop"
        elif "servidor" in ct: dt = "Servidor"
        return {"action":act,"company_id":CONFIG["company_id"],"section_id":CONFIG.get("section_id") or "","section_name":CONFIG.get("section_name") or "","responsible":resp,"device_id":did,"hostname":hn,"device_type":dt,"brand":shw.get("brand") or "","model":shw.get("model") or "","serial":shw.get("serial") or "","os_name":osn,"os_version":osv,"os_build":dinv.get("os_build") or "","os_arch":osa,"os_user":osu,"cpu_model":shw.get("cpu_model") or "","cpu_cores":shw.get("cpu_cores") or 1,"cpu_logical":shw.get("cpu_logical") or 1,"cpu_max_mhz":cm or shw.get("cpu_max_mhz"),"cpu_current_mhz":cc,"cpu_percent":cp,"ram_total_gb":ram["total_gb"],"ram_used_gb":ram["used_gb"],"ram_free_gb":ram["free_gb"],"ram_percent":ram["percent"],"ram_modules":shw.get("ram_modules") or [],"disks":dsk,"physical_disks":dinv.get("physical_disks") or [],"gpu":shw.get("gpu") or "","gpu_details":dinv.get("gpu_details") or [],"motherboard":dinv.get("motherboard") or {},"chassis":dinv.get("chassis") or {},"power_thermal":pt,"peripherals":dinv.get("peripherals") or {"input":[],"output":[],"mixed_network":[]},"drivers":dinv.get("drivers") or [],"installed_apps":dinv.get("installed_apps") or [],"ip":pip,"mac":ci.get("mac") or pmac,"mask":ci.get("mask") or shw.get("mask") or "","gateway":shw.get("gateway") or "","dns":shw.get("dns") or "","interfaces":ifs,"battery_percent":bp,"battery_plugged":bpl,"uptime_seconds":collect_uptime(),"top_processes":collect_top_processes(),"python_version":platform.python_version(),"agent_version":AGENT_VERSION,"has_psutil":HAS_PSUTIL,"report_interval_sec":iv,"inventory_updated_at":inv_iso}
    use_c = False; last_t = 0.0; r_act = False
    while RUNNING:
        if time.time() - last_t >= iv:
            pl = snap("heartbeat"); last_t = time.time()
            if not use_c:
                try: post_payload(pl)
                except urllib.error.HTTPError as e:
                    eb = ""
                    try: eb = e.read().decode("utf-8",errors="ignore")[:180]
                    except Exception: pass
                    if e.code in (401,403) and "token" in eb.lower(): break
                    if e.code in (301,302,303,307,308,404,405):
                        use_c = True
                        try: sync_to_supabase(pl)
                        except Exception: pass
                except Exception:
                    use_c = True
                    try: sync_to_supabase(pl)
                    except Exception: pass
            else:
                try: sync_to_supabase(pl)
                except Exception: pass
        if CONFIG.get("allow_remote_control", True):
            try: r_act = cloud_remote_step(CONFIG["company_id"], did, shw.get("serial") or "") if use_c else direct_remote_step(CONFIG["company_id"], did)
            except Exception: pass
        for _ in range(max(1, int(round((0.20 if (r_act and use_c) else (0.08 if r_act else 0.85))/0.04)))):
            if not RUNNING: break
            time.sleep(0.04)
    try:
        off = snap("offline")
        if use_c: sync_to_supabase(off)
        else:
            try: post_payload(off)
            except Exception: sync_to_supabase(off)
    except Exception: pass

LOG_FILE = os.path.join(tempfile.gettempdir(), "puente_inventario_ti.log")
PID_FILE = os.path.join(tempfile.gettempdir(), "puente_inventario_ti.pid")

def _is_pid_alive(pid):
    try:
        pid = int(pid)
        if pid <= 0: return False
    except Exception: return False
    if os.name == "nt":
        try:
            k = ctypes.windll.kernel32; h = k.OpenProcess(0x1000,False,pid)
            if not h: return False
            try: ec = ctypes.c_ulong(0); return bool(k.GetExitCodeProcess(h,ctypes.byref(ec)) and ec.value == 259)
            finally: k.CloseHandle(h)
        except Exception: return False
    try: os.kill(pid, 0); return True
    except OSError: return False

def _read_running_pid():
    try:
        if os.path.exists(PID_FILE):
            p = int(open(PID_FILE,"r",encoding="utf-8",errors="ignore").read().strip())
            if p > 0 and p != os.getpid() and _is_pid_alive(p): return p
    except Exception: pass
    return 0

if __name__ == "__main__":
    args = set(sys.argv[1:])
    if "--stop" in args:
        p = _read_running_pid()
        if not p: print("No hay instancia activa.")
        else:
            try:
                if os.name == "nt":
                    h = ctypes.windll.kernel32.OpenProcess(0x0001,False,p)
                    if h:
                        try: ctypes.windll.kernel32.TerminateProcess(h,0)
                        finally: ctypes.windll.kernel32.CloseHandle(h)
                else: os.kill(p, signal.SIGTERM)
                print(f"Detenido PID {p}.")
            except Exception as e: print(f"Error: {e}")
            if os.path.exists(PID_FILE):
                try: os.remove(PID_FILE)
                except Exception: pass
        sys.exit(0)
    if "--foreground" not in args and "--console" not in args and "--bg-worker" not in args:
        try:
            ep = _read_running_pid()
            if ep: print(f"Puente ya activo (PID {ep})."); sys.exit(0)
            sp, tail = os.path.abspath(__file__), [a for a in sys.argv[1:] if a not in ("--bg-worker","--background")]
            if os.name == "nt":
                pyw = os.path.join(os.path.dirname(sys.executable),"pythonw.exe"); up = os.path.isfile(pyw)
                subprocess.Popen([pyw if up else sys.executable,sp,"--bg-worker",*tail],stdin=subprocess.DEVNULL,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL,close_fds=True,creationflags=(0x00000200 if up else 0x08000200))
            else:
                subprocess.Popen([sys.executable,sp,"--bg-worker",*tail],stdin=subprocess.DEVNULL,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL,close_fds=True,start_new_session=True)
            print(f"Puente iniciado en segundo plano. Log: {LOG_FILE} | Usa --stop para detenerlo."); sys.exit(0)
        except Exception: pass
    if "--bg-worker" in args or sys.stdout is None or sys.stderr is None:
        try: sys.stdout = sys.stderr = open(LOG_FILE, "w" if (os.path.exists(LOG_FILE) and os.path.getsize(LOG_FILE)>2*1024*1024) else "a", encoding="utf-8", errors="replace", buffering=1)
        except Exception: pass
    try: open(PID_FILE,"w",encoding="utf-8").write(str(os.getpid()))
    except Exception: pass
    try: main()
    finally:
        try:
            if os.path.exists(PID_FILE) and open(PID_FILE,"r",encoding="utf-8",errors="ignore").read().strip()==str(os.getpid()): os.remove(PID_FILE)
        except Exception: pass
`;
};

const issueCompanyBridgeToken = (companyId) => {
  const cs = getCompanyStore(companyId);
  const rawToken = crypto.randomBytes(24).toString("base64url");
  const tokenHash = hashToken(rawToken);
  cs.token_hashes = [tokenHash, ...cs.token_hashes.filter((h) => h !== tokenHash)].slice(0, MAX_TOKENS_PER_COMPANY);
  schedulePersist();
  return rawToken;
};

function registerITBridgeRoutes(appInstance, ioInstance) {
  const bridgeLimiter = rateLimit({ windowMs: 15 * 60 * 1000, max: 900, message: { ok: false, error: "Límite de reportes alcanzado temporalmente. Reintenta en unos segundos." }, validate: false });
  appInstance.use("/api/it-tools/bridge", bridgeLimiter);
  const sessionLimiter = rateLimit({ windowMs: 15 * 60 * 1000, max: 30, message: { ok: false, error: "Demasiados intentos de autenticación del puente. Espera unos minutos." }, validate: false });

  appInstance.post("/api/it-tools/bridge/session", sessionLimiter, async (req, res) => {
    const profileId = safeStr(req.body?.profileId, 120);
    const companyId = safeStr(req.body?.companyId, 120);
    const emailHash = safeStr(req.body?.emailHash, 64).toLowerCase();
    const credentialHash = safeStr(req.body?.credentialHash, 64).toLowerCase();
    if (!isSafeId(profileId) || !isSafeId(companyId)) return res.status(400).json({ ok: false, error: "Datos de sesión o empresa inválidos." });
    try {
      const sc = createServerSupabaseClient();
      const [pRes, cRes] = await Promise.all([
        sc.from("profiles").select("id, email, password").eq("id", profileId).maybeSingle(),
        sc.from("it_companies").select("id, name, owner_id").eq("id", companyId).eq("owner_id", profileId).maybeSingle(),
      ]);
      const profile = pRes.data, company = cRes.data;
      if (pRes.error || cRes.error || !profile || !company) return res.status(403).json({ ok: false, error: "No se pudo validar tu propiedad sobre esta empresa." });
      const storedEmail = safeStr(profile.email, 160).toLowerCase();
      if (storedEmail && (!isSha256Hex(emailHash) || !timingSafeHexEqual(emailHash, hashToken(storedEmail)))) {
        return res.status(401).json({ ok: false, error: "No se pudo verificar tu sesión actual. Vuelve a iniciar sesión e intenta de nuevo." });
      }
      const storedPassword = typeof profile.password === "string" ? profile.password : "";
      if (storedPassword.length > 0 && (!isSha256Hex(credentialHash) || !timingSafeHexEqual(credentialHash, hashToken(storedPassword)))) {
        return res.status(401).json({ ok: false, error: "No se pudo verificar tu sesión actual. Vuelve a iniciar sesión e intenta de nuevo." });
      }
      const { token, expMs } = signBridgeSessionToken(profile.id, company.id);
      return res.json({
        ok: true,
        sessionToken: token,
        expiresAt: new Date(expMs).toISOString(),
        expiresInSec: BRIDGE_SESSION_TTL_SEC,
        activeTokensCount: getCompanyStore(company.id).token_hashes.length,
      });
    } catch {
      return res.status(500).json({ ok: false, error: "Error al iniciar la sesión segura del puente TI." });
    }
  });

  appInstance.post("/api/it-tools/bridge/token", async (req, res) => {
    const companyId = safeStr(req.body?.companyId, 120);
    const auth = await verifySupabaseCompanyOwner(extractBearerToken(req), companyId);
    if (!auth.ok) return res.status(auth.status).json({ ok: false, error: auth.error });
    const token = issueCompanyBridgeToken(companyId);
    return res.json({ ok: true, companyId, activeTokensCount: getCompanyStore(companyId).token_hashes.length, token });
  });

  appInstance.post("/api/it-tools/bridge/revoke", async (req, res) => {
    const companyId = safeStr(req.body?.companyId, 120);
    const auth = await verifySupabaseCompanyOwner(extractBearerToken(req), companyId);
    if (!auth.ok) return res.status(auth.status).json({ ok: false, error: auth.error });
    getCompanyStore(companyId).token_hashes = [];
    persistStoreNow();
    return res.json({ ok: true, companyId, activeTokensCount: 0 });
  });

  appInstance.post("/api/it-tools/bridge/script", async (req, res) => {
    const companyId = safeStr(req.body?.companyId, 120);
    const auth = await verifySupabaseCompanyOwner(extractBearerToken(req), companyId);
    if (!auth.ok) return res.status(auth.status).json({ ok: false, error: auth.error });
    const rawServerUrl = safeStr(req.body?.serverUrl, 240);
    const proto = String(req.headers["x-forwarded-proto"] || req.protocol || "https").split(",")[0].trim() || "https";
    const fallbackOrigin = `${proto}://${req.get("host") || "apiavatar.onrender.com"}`;
    const serverUrl = rawServerUrl && isValidHttpUrl(rawServerUrl) ? rawServerUrl : fallbackOrigin;
    const script = buildPythonBridgeScript({
      serverUrl,
      companyId,
      companyName: auth.companyName,
      sectionId: safeStr(req.body?.sectionId, 100),
      sectionName: safeStr(req.body?.sectionName, 100),
      defaultResponsible: safeStr(req.body?.responsible, 120),
      bridgeToken: issueCompanyBridgeToken(companyId),
      intervalSec: safeInt(req.body?.intervalSec, 2, 300, 5),
      allowRemoteControl: req.body?.allowRemoteControl !== false,
    });
    const filename = `puente_inventario_${slugifyFilename(auth.companyName)}.py`;
    res.setHeader("Content-Type", "text/x-python; charset=utf-8");
    res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);
    res.setHeader("X-Bridge-Filename", filename);
    res.setHeader("Access-Control-Expose-Headers", "X-Bridge-Filename, Content-Disposition");
    return res.send(script);
  });

  appInstance.post("/api/it-tools/bridge/report", (req, res) => {
    const companyId = safeStr(req.body?.company_id, 120);
    const hdr = typeof req.headers["x-bridge-token"] === "string" ? req.headers["x-bridge-token"] : extractBearerToken(req);
    if (!verifyBridgeTokenForCompany(companyId, hdr)) {
      return res.status(401).json({ ok: false, error: "Token del puente inválido o revocado. Descarga un nuevo script desde Herramientas TI." });
    }
    const cs = getCompanyStore(companyId);
    const existing = cs.devices[safeStr(req.body?.device_id, 96)];
    if (!existing && Object.keys(cs.devices).length >= MAX_DEVICES_PER_COMPANY) {
      return res.status(429).json({ ok: false, error: "Se alcanzó el límite de equipos simultáneos para esta empresa." });
    }
    const sanitized = sanitizeDevicePayload(req.body, companyId, existing);
    if (!sanitized) return res.status(400).json({ ok: false, error: "Datos del equipo inválidos." });
    cs.devices[sanitized.device_id] = sanitized;
    schedulePersist();
    const formatted = formatDeviceForClient(sanitized);
    ioInstance.to(`it-company:${companyId}`).emit("it-bridge:device-updated", formatted);
    return res.json({ ok: true, device_id: sanitized.device_id, online: formatted.online });
  });

  appInstance.get("/api/it-tools/bridge/devices", async (req, res) => {
    const companyId = safeStr(req.query?.companyId, 120);
    const auth = await verifySupabaseCompanyOwner(extractBearerToken(req), companyId);
    if (!auth.ok) return res.status(auth.status).json({ ok: false, error: auth.error });
    const cs = getCompanyStore(companyId);
    const nowMs = Date.now();
    const devices = Object.values(cs.devices)
      .map((d) => formatDeviceForClient(d, nowMs))
      .sort((a, b) => Number(b.online) - Number(a.online) || b.last_seen_at.localeCompare(a.last_seen_at));
    return res.json({ ok: true, companyId, activeTokensCount: cs.token_hashes.length, devices, serverTime: new Date(nowMs).toISOString() });
  });

  appInstance.delete("/api/it-tools/bridge/devices/:deviceId", async (req, res) => {
    const companyId = safeStr(req.query?.companyId, 120);
    const deviceId = safeStr(req.params?.deviceId, 96);
    const auth = await verifySupabaseCompanyOwner(extractBearerToken(req), companyId);
    if (!auth.ok) return res.status(auth.status).json({ ok: false, error: auth.error });
    const cs = getCompanyStore(companyId);
    if (cs.devices[deviceId]) {
      delete cs.devices[deviceId];
      schedulePersist();
      ioInstance.to(`it-company:${companyId}`).emit("it-bridge:device-removed", { companyId, device_id: deviceId });
    }
    return res.json({ ok: true, companyId, device_id: deviceId });
  });

  const REMOTE_ALLOWED_ACTIONS = new Set([
    "mouse_move", "mouse_click", "mouse_drag", "mouse_scroll",
    "key_press", "key_combo", "type_text", "input_batch", "screenshot",
    "clipboard_get", "clipboard_set", "popup_message", "open_target",
    "power_action", "audio_action", "process_list", "process_kill",
    "file_list", "file_mkdir", "file_delete", "file_download", "file_upload",
    "terminal_exec",
  ]);
  const remoteBuckets = new Map();
  const getRemoteBucket = (companyId, deviceId) => {
    const key = `${companyId}:${deviceId}`;
    let b = remoteBuckets.get(key);
    if (!b) { b = { session: null, frame: null, capabilities: null, commands: [], results: [] }; remoteBuckets.set(key, b); }
    return b;
  };

  appInstance.post("/api/it-tools/bridge/remote/session", async (req, res) => {
    const companyId = safeStr(req.body?.companyId, 120), deviceId = safeStr(req.body?.deviceId, 96);
    const auth = await verifySupabaseCompanyOwner(extractBearerToken(req), companyId);
    if (!auth.ok) return res.status(auth.status).json({ ok: false, error: auth.error });
    if (!isSafeId(deviceId)) return res.status(400).json({ ok: false, error: "Identificador de equipo inválido." });
    const bucket = getRemoteBucket(companyId, deviceId);
    const active = Boolean(req.body?.active);
    bucket.session = {
      active,
      session_id: safeStr(req.body?.session_id, 80, `rs_${Date.now()}`),
      requested_by: safeStr(req.body?.requested_by, 120, "Administrador TI"),
      quality: safeInt(req.body?.quality, 25, 90, 60),
      max_width: safeInt(req.body?.max_width, 480, 1920, 1120),
      monitor_index: safeInt(req.body?.monitor_index, 0, 8, 0),
      updated_at: new Date().toISOString(),
      expires_at: active ? new Date(Date.now() + 90_000).toISOString() : new Date().toISOString(),
    };
    if (!active) bucket.commands = [];
    ioInstance.to(`it-company:${companyId}`).emit("it-remote:session", { device_id: deviceId, session: bucket.session });
    return res.json({ ok: true, session: bucket.session });
  });

  appInstance.post("/api/it-tools/bridge/remote/action", async (req, res) => {
    const companyId = safeStr(req.body?.companyId, 120), deviceId = safeStr(req.body?.deviceId, 96);
    const auth = await verifySupabaseCompanyOwner(extractBearerToken(req), companyId);
    if (!auth.ok) return res.status(auth.status).json({ ok: false, error: auth.error });
    const rawCmd = req.body?.command, type = safeStr(rawCmd?.type, 40);
    if (!isSafeId(deviceId) || !REMOTE_ALLOWED_ACTIONS.has(type)) return res.status(400).json({ ok: false, error: "Acción remota no válida o no permitida." });
    const bucket = getRemoteBucket(companyId, deviceId);
    const cmd = {
      id: safeStr(rawCmd?.id, 80, `rc_${Date.now()}`), type,
      payload: rawCmd?.payload && typeof rawCmd.payload === "object" ? rawCmd.payload : {},
      issued_by: safeStr(rawCmd?.issued_by, 120, "Administrador TI"), created_at: new Date().toISOString(),
    };
    if (type === "mouse_move") bucket.commands = bucket.commands.filter((c) => c.type !== "mouse_move");
    bucket.commands = [...bucket.commands.slice(-29), cmd];
    return res.json({ ok: true, id: cmd.id });
  });

  appInstance.get("/api/it-tools/bridge/remote/state", async (req, res) => {
    const companyId = safeStr(req.query?.companyId, 120), deviceId = safeStr(req.query?.deviceId, 96);
    const auth = await verifySupabaseCompanyOwner(extractBearerToken(req), companyId);
    if (!auth.ok) return res.status(auth.status).json({ ok: false, error: auth.error });
    const bucket = getRemoteBucket(companyId, deviceId);
    return res.json({ ok: true, session: bucket.session, frame: bucket.frame, capabilities: bucket.capabilities, results: bucket.results });
  });

  appInstance.get("/api/it-tools/bridge/remote/poll", (req, res) => {
    const companyId = safeStr(req.query?.companyId, 120), deviceId = safeStr(req.query?.deviceId, 96);
    const hdr = typeof req.headers["x-bridge-token"] === "string" ? req.headers["x-bridge-token"] : extractBearerToken(req);
    if (!verifyBridgeTokenForCompany(companyId, hdr)) return res.status(401).json({ ok: false, error: "Token del puente inválido." });
    const bucket = getRemoteBucket(companyId, deviceId);
    const expMs = Date.parse(bucket.session?.expires_at || "") || 0;
    const active = Boolean(bucket.session?.active) && expMs > Date.now();
    if (!active && bucket.session?.active) bucket.session = { ...bucket.session, active: false };
    const queued = active ? bucket.commands.splice(0, 20) : [];
    return res.json({ ok: true, session: active ? bucket.session : { active: false }, commands: queued });
  });

  appInstance.post("/api/it-tools/bridge/remote/frame", (req, res) => {
    const companyId = safeStr(req.body?.company_id, 120), deviceId = safeStr(req.body?.device_id, 96);
    const hdr = typeof req.headers["x-bridge-token"] === "string" ? req.headers["x-bridge-token"] : extractBearerToken(req);
    if (!verifyBridgeTokenForCompany(companyId, hdr)) return res.status(401).json({ ok: false, error: "Token del puente inválido." });
    const rf = req.body?.frame;
    if (!rf || typeof rf.data_url !== "string" || (!rf.data_url.startsWith("data:image/jpeg;base64,") && !rf.data_url.startsWith("data:image/png;base64,"))) {
      return res.status(400).json({ ok: false, error: "Fotograma inválido." });
    }
    if (rf.data_url.length > 700_000) return res.status(413).json({ ok: false, error: "Fotograma excede tamaño máximo." });
    const bucket = getRemoteBucket(companyId, deviceId);
    bucket.frame = rf;
    if (req.body?.capabilities && typeof req.body.capabilities === "object") bucket.capabilities = req.body.capabilities;
    ioInstance.to(`it-company:${companyId}`).emit("it-remote:frame", { device_id: deviceId, frame: bucket.frame, capabilities: bucket.capabilities });
    return res.json({ ok: true });
  });

  appInstance.post("/api/it-tools/bridge/remote/result", (req, res) => {
    const companyId = safeStr(req.body?.company_id, 120), deviceId = safeStr(req.body?.device_id, 96);
    const hdr = typeof req.headers["x-bridge-token"] === "string" ? req.headers["x-bridge-token"] : extractBearerToken(req);
    if (!verifyBridgeTokenForCompany(companyId, hdr)) return res.status(401).json({ ok: false, error: "Token del puente inválido." });
    const result = req.body?.result;
    if (!result || typeof result.id !== "string") return res.status(400).json({ ok: false, error: "Resultado inválido." });
    const bucket = getRemoteBucket(companyId, deviceId);
    bucket.results = [result, ...bucket.results.filter((r) => r.id !== result.id)].slice(0, 25);
    ioInstance.to(`it-company:${companyId}`).emit("it-remote:result", { device_id: deviceId, result });
    return res.json({ ok: true });
  });

  setInterval(() => {
    const nowMs = Date.now();
    let changed = false;
    for (const [companyId, cs] of Object.entries(storeData.companies)) {
      for (const device of Object.values(cs.devices)) {
        if (device.online && !computeIsOnline(device, nowMs)) {
          device.online = false; device.status = "Desconectado (Offline)"; changed = true;
          ioInstance.to(`it-company:${companyId}`).emit("it-bridge:device-updated", formatDeviceForClient(device, nowMs));
        }
      }
    }
    if (changed) schedulePersist();
  }, 15000);

  ioInstance.on("connection", (socket) => {
    socket.on("it-bridge:join", async (payload) => {
      try {
        const companyId = safeStr(payload?.companyId, 120);
        const auth = await verifySupabaseCompanyOwner(typeof payload?.accessToken === "string" ? payload.accessToken : undefined, companyId);
        if (!auth.ok) { socket.emit("it-bridge:error", { error: auth.error }); return; }
        socket.join(`it-company:${companyId}`);
        const nowMs = Date.now();
        const devices = Object.values(getCompanyStore(companyId).devices).map((d) => formatDeviceForClient(d, nowMs));
        socket.emit("it-bridge:snapshot", { companyId, devices });
      } catch {
        socket.emit("it-bridge:error", { error: "No se pudo suscribir a los equipos en tiempo real." });
      }
    });
    socket.on("it-bridge:leave", (companyId) => { if (isSafeId(companyId)) socket.leave(`it-company:${companyId}`); });
  });
}

registerITBridgeRoutes(app, io);

// ========================================
// 404
// ========================================

app.use((req, res) => {
  res.status(404).json({
    ok: false,
    error: "Ruta no encontrada",
    metodo: req.method,
    url: req.originalUrl
  });
});

// ========================================
// INICIAR SERVIDOR
// ========================================

httpServer.listen(PORT, () => {
  console.log("\n=================================");
  console.log("🚀 SERVIDOR EJECUTÁNDOSE");
  console.log("=================================");
  console.log(`🌐 http://localhost:${PORT}`);
  console.log("=================================\n");
});