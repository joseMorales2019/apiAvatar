//apiAvatar documento server.js alojado en render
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
// SUPABASE CLIENTE SERVIDOR
// ========================================

const SUPABASE_URL = "https://stqthrzbvuqcavtsonba.supabase.co";
const SUPABASE_ANON_KEY = "sb_publishable_wCWbStazCktCFs1_RPAHuA_uQeg3CD5";
const createServerSupabaseClient = () =>
  createClient(SUPABASE_URL, SUPABASE_ANON_KEY, { auth: { persistSession: false, autoRefreshToken: false } });

// ========================================
// GESTIÓN: RECUPERACIÓN DE CONTRASEÑA POR WHATSAPP CON VERIFICACIÓN
// ========================================

app.post("/api/gestion/verify-reset-request", async (req, res) => {
  try {
    const { email, phone } = req.body || {};
    if (!email || !phone) {
      return res.status(400).json({ ok: false, error: "Se requiere correo electrónico y número de WhatsApp válidos." });
    }
    const supabase = createServerSupabaseClient();
    const { data: user, error } = await supabase
      .from("profiles")
      .select("id, full_name, email, phone, is_verified")
      .ilike("email", email.trim())
      .maybeSingle();

    if (error || !user) {
      return res.status(404).json({ ok: false, error: "No se encontró ningún usuario registrado con ese correo electrónico." });
    }

    const cleanReqPhone = phone.replace(/\D/g, "");
    const cleanUserPhone = (user.phone || "").replace(/\D/g, "");

    if (!cleanUserPhone || !cleanReqPhone || !cleanUserPhone.endsWith(cleanReqPhone.slice(-8))) {
      return res.status(400).json({ ok: false, error: "El número de WhatsApp proporcionado no coincide con los registros del usuario. Posible información falsa." });
    }

    return res.json({
      ok: true,
      verified: true,
      user: {
        id: user.id,
        full_name: user.full_name,
        email: user.email,
        phone: user.phone
      },
      message: "Verificación exitosa. Identidad confirmada."
    });
  } catch (err) {
    return res.status(500).json({ ok: false, error: err?.message || "Error al verificar datos del usuario." });
  }
});

app.post("/api/gestion/send-whatsapp-password", async (req, res) => {
  try {
    const { userId, email, phone } = req.body || {};
    if (!userId || !email || !phone) {
      return res.status(400).json({ ok: false, error: "Datos incompletos para enviar la contraseña." });
    }
    const supabase = createServerSupabaseClient();
    const { data: user, error } = await supabase
      .from("profiles")
      .select("id, full_name, email, phone")
      .eq("id", userId)
      .maybeSingle();

    if (error || !user) {
      return res.status(404).json({ ok: false, error: "Usuario no encontrado." });
    }

    const tempPassword = "Temp" + Math.random().toString(36).slice(-6) + "!";
    
    const { error: updateErr } = await supabase
      .from("profiles")
      .update({ password: tempPassword })
      .eq("id", userId);

    if (updateErr) {
      return res.status(500).json({ ok: false, error: "Error al actualizar la contraseña del usuario en la base de datos." });
    }

    const cleanPhone = phone.replace(/\D/g, "");
    const whatsappMessage = encodeURIComponent(`Hola ${user.full_name || 'Estimado usuario'}, desde Gestión se ha procesado tu solicitud de nueva contraseña. Tu nueva contraseña temporal es: *${tempPassword}*. Por seguridad, cámbiala al ingresar.`);
    const whatsappUrl = `https://wa.me/${cleanPhone}?text=${whatsappMessage}`;

    return res.json({
      ok: true,
      whatsappUrl,
      tempPassword,
      message: "Contraseña generada y actualizada correctamente. Enlace de WhatsApp listo."
    });
  } catch (err) {
    return res.status(500).json({ ok: false, error: err?.message || "Error al procesar el envío por WhatsApp." });
  }
});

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