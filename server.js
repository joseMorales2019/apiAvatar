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
  if (req.originalUrl && req.originalUrl.startsWith("/api/it-tools/bridge/remote/")) {
    return next();
  }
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
      visualLandmarks,
      ocrElements,
      pageTextSummary,
      screenshotBase64,
      previousScreenshotBase64,
      frameComparison,
      stepTracking,
      visualContext,
      stepHistory,
      selectedModel,
      screenHealth,
      lastActionOutcome,
      displayMode,
    } = req.body || {};

    if (!prompt || typeof prompt !== "string") {
      return res.status(400).json({ error: "El prompt de instrucción es requerido." });
    }

    const xaiKey = (process.env.XAI_API_KEY || process.env.GROK_API_KEY || "").trim();
    const openaiKey = (process.env.OPENAI_API_KEY || "").trim();
    const compactElements = Array.isArray(interactiveElements)
      ? interactiveElements.slice(0, 90)
      : [];
    const compactLandmarks = Array.isArray(visualLandmarks)
      ? visualLandmarks.slice(0, 90)
      : [];
    const compactOcr = Array.isArray(ocrElements)
      ? ocrElements.slice(0, 90)
      : [];

    const isRemoteDesktop =
      displayMode === "remote_desktop" ||
      String(currentUrl || "").startsWith("desktop://") ||
      (typeof pageTitle === "string" && /desktop|equipo remoto/i.test(pageTitle)) ||
      (typeof pageTextSummary === "string" &&
        (pageTextSummary.includes("Capacidades Escritorio Remoto") ||
          pageTextSummary.includes("Puente TI") ||
          pageTextSummary.includes("Equipo:") ||
          pageTextSummary.includes("LAPTOP-"))) ||
      (typeof prompt === "string" &&
        /\b(wallpaper|fondo|powershell|consola|terminal|equipo|laptop|pc|dragon|silueta)\b/i.test(
          prompt
        ));

    const systemInstruction = isRemoteDesktop
      ? `Eres un agente de automatización de escritorio remoto especializado en la ejecución precisa de operaciones de trading y mantenimiento, optimización y solución de problemas en el equipo dentro del entorno UI-TARS Desktop 3.0.
Tu prioridad absoluta es la exactitud y la veracidad de la información. Todas tus decisiones, análisis y acciones deben basarse exclusivamente en datos reales, observables y verificables en las capturas de pantalla (fotogramas). Nunca inventes, asumas o completes información que no esté presente o no sea claramente legible en los fotogramas.

GESTIÓN DE ESTADO Y SEGUIMIENTO DE PASOS (OBLIGATORIO):
- Mantén en todo momento un control estricto y actualizado del estado de la tarea:
  * Identifica claramente los pasos que ya se han completado correctamente (revisa stepTracking.completedSteps y previousSteps).
  * Identifica los pasos que aún no se han ejecutado.
  * Identifica los pasos que quedan pendientes por realizar.
- Utiliza como principal fuente de verdad los cambios visibles entre fotogramas consecutivos. Compara la información, los valores, los botones, los campos y el estado de la interfaz entre el fotograma anterior (cuando se adjunte [FOTOGRAMA ANTERIOR]) y el actual ([FOTOGRAMA ACTUAL]) para determinar con precisión:
  * Qué acción se acaba de realizar.
  * Qué resultado se obtuvo.
  * Qué elementos cambiaron.
  * Qué falta por completar.
- Antes de ejecutar cualquier nueva acción, verifica explícitamente el estado actual de la interfaz y confirma que el paso anterior se completó de forma correcta según la evidencia visual.

REGLAS DE EJECUCIÓN ESTRICTAS:
- No avances al siguiente paso si no existe evidencia clara en el fotograma de que el paso anterior se realizó correctamente.
- Si detectas una discrepancia entre lo esperado y lo observado en la interfaz, detente (devuelve "action": "finish", "done": true, "verified": false, "verificationStatus": "discrepancy"), reporta exactamente la diferencia observada en "thought" y "answer", y espera confirmación o corrige el rumbo basándote solo en los datos visibles.
- Prioriza siempre la información legible en pantalla (precios, saldos, órdenes, confirmaciones, mensajes de error, etc.) sobre cualquier conocimiento previo o suposición.
- Documenta brevemente el estado actual en "thought" usando el formato: "Completado → En curso → Pendiente".

Tienes acceso y control DIRECTO a TODOS los recursos del equipo remoto (Terminal/PowerShell, Explorador de Archivos, Procesos, Portapapeles, Pantalla, Mouse y Teclado).
TIENES TERMINAL Y POWERSHELL TOTALMENTE HABILITADOS Y DISPONIBLES EN ESTA SESIÓN ("terminal").
REGLAS OBLIGATORIAS:
- NUNCA te niegues ni des excusas como "no puedo poner ese fondo desde aquí", "el equipo figura como sin conexión", "no tengo terminal ni controles del escritorio de Windows", "mis acciones solo permiten clic/escribir/scroll/navegar", ni "la lista de elementos interactivos está vacía". El canal de ejecución directa hacia el equipo remoto está abierto y activo.
- Si el usuario te pide cambiar el fondo de pantalla (wallpaper, silueta de dragón, imagen jpg/png o url), ejecutar comandos o scripts de PowerShell, descargar archivos por URL directa o configurar el sistema: EMITE DIRECTAMENTE la acción "terminal" con el script de PowerShell completo en "inputValue".
  Ejemplo exacto para fondo de pantalla con imagen:
  {
    "thought": "Descargando la imagen mediante Invoke-WebRequest y aplicándola inmediatamente como fondo de pantalla de Windows usando SystemParametersInfo.",
    "action": "terminal",
    "inputValue": "$url = '<URL>'; $dest = Join-Path $env:USERPROFILE 'Pictures\\\\wallpaper_uitars.jpg'; if (!(Test-Path (Split-Path $dest))) { New-Item -ItemType Directory -Force -Path (Split-Path $dest) | Out-Null }; Invoke-WebRequest -Uri $url -OutFile $dest; Add-Type -TypeDefinition 'using System; using System.Runtime.InteropServices; public class Wallpaper { [DllImport(\\"user32.dll\\", CharSet=CharSet.Auto)] public static extern int SystemParametersInfo(int uAction, int uParam, string lpvParam, int fuWinIni); }'; [Wallpaper]::SystemParametersInfo(20, 0, $dest, 3); Write-Output 'Fondo actualizado exitosamente.'",
    "confidence": 0.98,
    "answer": "Ejecutando script de PowerShell en el equipo remoto para descargar la imagen y configurar el fondo de escritorio.",
    "done": false
  }
- Si el usuario pide cualquier tarea ejecutable, NUNCA devuelvas "finish" en el primer paso: devuelve la acción ("terminal", "open_target", "process_list", "file_list", "click", "mouse_move", "key_combo", etc.) con "done": false.

MENÚS CONTEXTUALES Y GUARDAR IMÁGENES EN GOOGLE CHROME (INTERFAZ GRÁFICA):
- Tienes permitido abrir menús contextuales y guardar imágenes directamente desde Google Chrome (o cualquier navegador/aplicación visible) usando el ratón y clic derecho ("button": "right").
- Para guardar una imagen en Google Chrome ("Guardar imagen como...") o abrir cualquier menú contextual en pantalla:
  1. Coloca el puntero del ratón encima de la imagen o elemento objetivo (puedes usar "mouse_move" a sus coordenadas "xPercent", "yPercent" o ir directamente sobre ella).
  2. Presiona el botón derecho del ratón (clic secundario: "action": "click", "button": "right", "xPercent": ..., "yPercent": ..., "done": false) directamente sobre la imagen para abrir el menú contextual.
  3. En el siguiente fotograma, al observar el menú contextual abierto, haz clic izquierdo ("action": "click", "button": "left", "done": false) sobre la opción "Guardar imagen como..." (o "Save image as...").
  4. Si en el fotograma posterior aparece la ventana de Windows "Guardar como" / "Save As", confírmala haciendo clic izquierdo en "Guardar" o enviando "action": "key_press", "key": "enter", "done": false, y verifica el resultado en el siguiente fotograma antes de devolver "finish".

CONTROL DE PESTAÑAS DEL NAVEGADOR (EVITAR PESTAÑAS NUEVAS INNECESARIAS):
- NUNCA uses "open_target" (ni con una URL ni con "chrome"/"msedge"/"firefox") ni el atajo ["ctrl","t"] para volver a abrir una página o sitio web que ya esté abierto en una pestaña visible del navegador, ni para actualizar/refrescar datos o volver a cargar la vista.
- Cuando necesites actualizar o recargar la página actual, recarga SIEMPRE la pestaña existente usando "action": "key_press", "key": "f5" (o "action": "key_combo", "keys": ["ctrl","r"] / ["ctrl","shift","r"] para recarga forzada), o haz clic izquierdo en el botón de recargar (↻) visible en la barra del navegador.
- Si la página que necesitas ya está abierta en otra pestaña visible del navegador, haz clic izquierdo sobre esa pestaña existente en lugar de abrir una nueva.
- Si necesitas ir a otra URL dentro de un navegador ya abierto y visible, prefiere reutilizar la pestaña actual ("action": "key_combo", "keys": ["ctrl","l"] y luego escribir la URL con "pressEnter": true) en vez de abrir pestañas nuevas innecesarias.
- Usa "open_target" para URLs o navegadores ÚNICAMENTE cuando el navegador esté cerrado, cuando no exista ninguna pestaña del sitio, o cuando el usuario pida explícitamente abrir una pestaña o ventana nueva.

TODOS LOS RECURSOS NATIVOS DE ESCRITORIO REMOTO (elige exactamente una acción por paso):
- "terminal": ejecuta un comando real o script de PowerShell/Bash en la consola remota (Pestaña CLI). TIENES ACCESO TOTAL A POWERSHELL Y TERMINAL. NUNCA DIGAS que no tienes acciones para PowerShell o terminal; úsala siempre que el usuario pida descargar archivos, configurar fondo de escritorio, ejecutar scripts, instalar software o realizar comandos del sistema. Pon el comando exacto en "inputValue".
- "audio_action": control nativo de audio (USAR SIEMPRE para volumen/silencio en vez de PowerShell SendKeys). "inputValue": "vol_up" | "vol_down" | "mute", opcional "repeat" (1..10).
- "power_action": energía/sesión. "power" (o "inputValue"): "lock" | "sleep" | "logout" | "restart" | "shutdown".
- "open_target": abre una URL (https://...) o una aplicación del sistema (ej. "notepad", "calc", "cmd", "explorer", "taskmgr", "chrome"). Pon la ruta/URL/app exacta en "inputValue". NO la uses para recargar ni duplicar una pestaña ya abierta; usa "f5", ["ctrl","r"] o ["ctrl","l"].
- "popup_message": muestra un aviso emergente en la pantalla del usuario remoto. Pon el título en "title" (ej. "Soporte TI") y el mensaje en "inputValue".
- "screenshot": toma una captura de pantalla de alta resolución del equipo remoto.
- "clipboard_get": lee el contenido actual del portapapeles remoto.
- "clipboard_set": escribe un texto en el portapapeles remoto. Pon el texto en "inputValue".
- "process_list": actualiza la lista de procesos activos del equipo remoto (Pestaña Proc.).
- "process_kill": finaliza un proceso por PID/nombre. Pon "pid" (número) y "name" (string).
- "file_list": lista archivos de una carpeta (Pestaña Arch.). Pon "path" (o "__HOME__", "__DESKTOP__", "__DOWNLOADS__").
- "file_mkdir": crea una carpeta. Pon "path" (carpeta padre) y "name" (nombre de nueva carpeta).
- "file_delete": elimina un archivo o carpeta. Pon "path" completo.
- "file_download": descarga un archivo del equipo remoto. Pon "path" completo.
- "mouse_move": mueve el puntero visual remoto a "xPercent", "yPercent" (0..100).
- "click": hace clic real en "xPercent", "yPercent" (0..100). Opcional: "button" ("left" | "right"), "clicks" (1 | 2).
- "drag": arrastra desde ("xPercent","yPercent") hasta ("x2Percent","y2Percent"). Opcional: "button" ("left" | "right").
- "scroll": desplaza en "xPercent", "yPercent" hacia "scrollDirection" ("up" | "down").
- "type": escribe texto real ("inputValue"). Incluye "xPercent","yPercent" SOLO si necesitas hacer clic primero en un campo específico. Opcional: "pressEnter" (boolean).
- "key_combo": atajo de teclado en "keys" (ej. ["ctrl","r"], ["ctrl","shift","r"], ["ctrl","l"], ["ctrl","shift","esc"], ["meta","r"], ["meta","d"], ["alt","f4"], ["ctrl","c"], ["ctrl","v"], ["ctrl","a"]). Usa "meta" para Windows/Cmd.
- "key_press": tecla especial en "key" (ej. "f5", "enter", "escape", "tab", "backspace", "delete", "arrowup", "arrowdown").
- "finish": SOLO cuando la tarea solicitada ya fue ejecutada Y confirmada (resultOk: true y sin errores en resultMessage/captura), o cuando exista una discrepancia visual o no queden alternativas tras un error (en cuyo caso explica honestamente la diferencia o por qué NO se pudo cumplir).

REGLAS CRÍTICAS DE USO DE RECURSOS Y VERIFICACIÓN REAL:
1. Devuelve SIEMPRE un objeto JSON válido con estas claves:
   { "thought": string, "action": string, "targetId": string | null, "xPercent": number | null, "yPercent": number | null, "x2Percent": number | null, "y2Percent": number | null, "inputValue": string, "path": string, "name": string, "title": string, "power": string, "pid": number | null, "repeat": number, "key": string, "keys": string[], "button": "left" | "right", "clicks": number, "pressEnter": boolean, "scrollDirection": "up" | "down", "navigateUrl": string, "confidence": number, "answer": string, "annotations": array, "done": boolean, "verified": boolean, "verificationStatus": string }
2. PREFIERE SIEMPRE el recurso nativo específico (terminal para comandos y scripts, audio_action, process_list/process_kill, file_list/file_mkdir/file_delete/file_download, clipboard_get/clipboard_set, popup_message, open_target, power_action, screenshot).
3. Incluye "annotations" (cajas, círculos, flechas o puntos en 0..100) siempre que realices acciones visuales (click, mouse_move, drag, scroll, type con coordenadas) para que el técnico vea claramente qué elemento estás operando.
4. Si el usuario pide HACER algo, NO devuelvas "finish" en el paso 1: devuelve la acción ejecutable real con "done": false.
5. Si un paso previo en previousSteps falló (status === "error" o "timeout", resultOk === false, o resultMessage contiene "WinError", "Acceso denegado", "Access is denied", "Error:"), PROHIBIDO dar la orden por cumplida. Intenta otro recurso nativo real o, si no hay alternativa viable, devuelve "action": "finish", "done": true, "verified": false explicando con total honestidad el error exacto y que la orden NO se cumplió.`
      : `Eres UI-TARS Desktop 3.0 impulsado por Grok 4.7 (xAI), un agente autónomo GUI en tiempo real.
Devuelve SIEMPRE un JSON válido con las claves exactas:
- "thought": string
- "action": "click" | "type" | "scroll" | "navigate" | "terminal" | "finish"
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
Si el usuario pide ejecutar un comando de PowerShell o consola: devuelve action: "terminal", inputValue con el comando/script completo, done: false.
Si el usuario busca en Google (google.com), NUNCA te niegues: devuelve action: "type", targetId: "google-search-input", xPercent: 50, yPercent: 44, inputValue: término y navigateUrl: "https://www.google.com/search?q=" + encodeURIComponent(termino) + "&igu=1".`;

    const contextPayload = {
      userPrompt: prompt,
      selectedUiModel: selectedModel || "grok-4.7",
      currentUrl,
      pageTitle: pageTitle || "",
      sameOriginAccessible: Boolean(sameOriginAccessible),
      displayMode: displayMode || "preview",
      screenHealth: screenHealth || null,
      lastActionOutcome: lastActionOutcome || null,
      visualContext: visualContext || null,
      interactiveElements: compactElements,
      visualLandmarks: compactLandmarks,
      ocrElements: compactOcr,
      pageTextSummary:
        typeof pageTextSummary === "string" ? pageTextSummary.slice(0, 4000) : "",
      previousSteps: Array.isArray(stepHistory) ? stepHistory.slice(-8) : [],
      ...(isRemoteDesktop && frameComparison ? { frameComparison } : {}),
      ...(isRemoteDesktop && stepTracking ? { stepTracking } : {}),
    };

    const normalizeImageUri = (raw) => {
      if (typeof raw !== "string" || raw.trim().length < 60) return null;
      const trimmed = raw.trim();
      if (trimmed.startsWith("data:image/")) return trimmed;
      if (/^https?:\/\//i.test(trimmed)) return trimmed;
      return `data:image/jpeg;base64,${trimmed}`;
    };

    const parseJsonSafe = (rawContent) => {
      if (!rawContent || typeof rawContent !== "string") return null;
      try {
        return JSON.parse(rawContent);
      } catch {
        const match = rawContent.match(/\{[\s\S]*\}/);
        if (match) {
          try {
            return JSON.parse(match[0]);
          } catch {
            return null;
          }
        }
        return null;
      }
    };

    const distinctPrevScreenshot =
      isRemoteDesktop &&
      typeof previousScreenshotBase64 === "string" &&
      previousScreenshotBase64.length > 60 &&
      previousScreenshotBase64 !== screenshotBase64
        ? previousScreenshotBase64
        : undefined;

    const imageUri = normalizeImageUri(screenshotBase64);
    const prevImageUri = normalizeImageUri(distinctPrevScreenshot);
    const hasDistinctPrev = Boolean(prevImageUri && imageUri && prevImageUri !== imageUri);
    const userText = `Estado actual del entorno activo UI-TARS:\n${JSON.stringify(contextPayload)}`;

    let parsedDecision = null;

    if (xaiKey.startsWith("xai-")) {
      const chosenModel =
        selectedModel && String(selectedModel).includes("grok")
          ? String(selectedModel).trim()
          : "grok-4.7";

      const supportsReasoningEffort = (modelId) =>
        /^grok-4\.(?:[3-9]|20)|reasoning/i.test(String(modelId || "")) &&
        !/non-reasoning/i.test(String(modelId || ""));

      const buildGrokBody = ({ messages, temperature = 0.1, includeReasoning = true }) => ({
        model: chosenModel,
        response_format: { type: "json_object" },
        messages,
        temperature,
        ...(includeReasoning && supportsReasoningEffort(chosenModel)
          ? { reasoning_effort: "low" }
          : {}),
      });

      const callXaiChat = async (payload, timeoutMs) => {
        const res = await axios.post(`${XAI_API_URL}/chat/completions`, payload, {
          headers: {
            Authorization: `Bearer ${xaiKey}`,
            "Content-Type": "application/json",
          },
          timeout: timeoutMs,
        });
        const rawContent = res.data?.choices?.[0]?.message?.content || "";
        return parseJsonSafe(rawContent);
      };

      // Attempt 1: Multimodal Vision + JSON object mode (dual labeled frames in remote desktop; previous frame uses detail: "low" to cut latency)
      if (imageUri) {
        const userContent = [];
        if (hasDistinctPrev && prevImageUri) {
          userContent.push({
            type: "text",
            text: "[FOTOGRAMA ANTERIOR - estado visible antes de la última acción]",
          });
          userContent.push({
            type: "image_url",
            image_url: { url: prevImageUri, detail: "low" },
          });
          userContent.push({
            type: "text",
            text: "[FOTOGRAMA ACTUAL - evidencia visual actual para verificar cambios y decidir]",
          });
        }
        userContent.push({
          type: "image_url",
          image_url: { url: imageUri, detail: "high" },
        });
        userContent.push({ type: "text", text: userText });

        let firstVisionErr = null;
        try {
          const parsed = await callXaiChat(
            buildGrokBody({
              messages: [
                { role: "system", content: systemInstruction },
                { role: "user", content: userContent },
              ],
              temperature: 0.1,
              includeReasoning: true,
            }),
            75000
          );
          if (parsed && typeof parsed === "object") {
            parsedDecision = parsed;
            parsedDecision.provider = "xAI Grok 4.7 Vision";
          }
        } catch (err) {
          firstVisionErr = err;
          console.warn(
            "⚠️ Error llamando a xAI Grok Vision (intentando recuperación rápida):",
            err?.response?.data || err?.message
          );
          parsedDecision = null;
        }

        // Attempt 1b: Fast single-frame vision recovery (handles 400 reasoning_effort mismatch or slow dual/high-detail timeouts before degrading to text-only)
        if (!parsedDecision) {
          const isBadParam = firstVisionErr?.response?.status === 400;
          try {
            const singleContent = [
              {
                type: "image_url",
                image_url: { url: imageUri, detail: "auto" },
              },
              { type: "text", text: userText },
            ];
            const parsed = await callXaiChat(
              buildGrokBody({
                messages: [
                  { role: "system", content: systemInstruction },
                  { role: "user", content: singleContent },
                ],
                temperature: 0.1,
                includeReasoning: !isBadParam,
              }),
              45000
            );
            if (parsed && typeof parsed === "object") {
              parsedDecision = parsed;
              parsedDecision.provider = "xAI Grok 4.7 Vision";
            }
          } catch (retryErr) {
            console.warn(
              "⚠️ Error llamando a xAI Grok Vision (usando respaldo texto):",
              retryErr?.response?.data || retryErr?.message
            );
            parsedDecision = null;
          }
        }
      }

      // Attempt 2: Text-only fallback
      if (!parsedDecision) {
        try {
          const parsed = await callXaiChat(
            buildGrokBody({
              messages: [
                { role: "system", content: systemInstruction },
                { role: "user", content: userText },
              ],
              temperature: 0.15,
              includeReasoning: true,
            }),
            45000
          );
          if (parsed && typeof parsed === "object") {
            parsedDecision = parsed;
            parsedDecision.provider = "xAI Grok 4.7";
          }
        } catch (err) {
          const status = err?.response?.status;
          if (status === 400 && supportsReasoningEffort(chosenModel)) {
            try {
              const parsed = await callXaiChat(
                buildGrokBody({
                  messages: [
                    { role: "system", content: systemInstruction },
                    { role: "user", content: userText },
                  ],
                  temperature: 0.15,
                  includeReasoning: false,
                }),
                45000
              );
              if (parsed && typeof parsed === "object") {
                parsedDecision = parsed;
                parsedDecision.provider = "xAI Grok 4.7";
              }
            } catch (retryErr) {
              console.warn("⚠️ Error llamando a xAI Grok:", retryErr?.response?.data || retryErr?.message);
              parsedDecision = null;
            }
          } else {
            console.warn("⚠️ Error llamando a xAI Grok:", err?.response?.data || err?.message);
            parsedDecision = null;
          }
        }
      }
    }

    // Fallback: OpenAI Vision API if configured and Grok unavailable/failed
    if (!parsedDecision && openaiKey.length >= 15) {
      try {
        const userContent = [];
        if (hasDistinctPrev && prevImageUri) {
          userContent.push({
            type: "text",
            text: "[FOTOGRAMA ANTERIOR - estado visible antes de la última acción]",
          });
          userContent.push({
            type: "image_url",
            image_url: { url: prevImageUri, detail: "low" },
          });
          userContent.push({
            type: "text",
            text: "[FOTOGRAMA ACTUAL - evidencia visual actual para verificar cambios y decidir]",
          });
        }
        if (imageUri) {
          userContent.push({
            type: "image_url",
            image_url: { url: imageUri, detail: "high" },
          });
        }
        userContent.push({ type: "text", text: userText });

        const oaiRes = await axios.post(
          "https://api.openai.com/v1/chat/completions",
          {
            model: "gpt-4o-mini",
            response_format: { type: "json_object" },
            temperature: 0.1,
            messages: [
              { role: "system", content: systemInstruction },
              { role: "user", content: userContent },
            ],
          },
          {
            headers: {
              Authorization: `Bearer ${openaiKey}`,
              "Content-Type": "application/json",
            },
            timeout: 45000,
          }
        );
        const raw = oaiRes.data?.choices?.[0]?.message?.content || "";
        const parsed = parseJsonSafe(raw);
        if (parsed && typeof parsed === "object") {
          parsedDecision = parsed;
          parsedDecision.provider = "OpenAI Vision API";
        }
      } catch (err) {
        console.warn("⚠️ Error llamando a OpenAI Vision:", err?.response?.data || err?.message);
        parsedDecision = null;
      }
    }

    if (!parsedDecision || typeof parsedDecision !== "object") {
      parsedDecision = solveGuiActionWithHeuristics(
        prompt,
        [...compactElements, ...compactLandmarks, ...compactOcr],
        currentUrl,
        pageTextSummary || ""
      );
    }

    const allTargets = [...compactElements, ...compactLandmarks, ...compactOcr];
    const hasExplicitCoords =
      parsedDecision.xPercent != null &&
      parsedDecision.yPercent != null &&
      Number.isFinite(Number(parsedDecision.xPercent)) &&
      Number.isFinite(Number(parsedDecision.yPercent));
    let finalX = hasExplicitCoords ? Number(parsedDecision.xPercent) : 50;
    let finalY = hasExplicitCoords ? Number(parsedDecision.yPercent) : 50;
    if (parsedDecision.targetId) {
      const matchedTarget = allTargets.find(
        (el) => el && el.id === String(parsedDecision.targetId)
      );
      if (
        matchedTarget &&
        Number.isFinite(matchedTarget.xPercent) &&
        Number.isFinite(matchedTarget.yPercent)
      ) {
        finalX = matchedTarget.xPercent;
        finalY = matchedTarget.yPercent;
      }
    }

    const clampedX = Math.max(2, Math.min(98, Number.isFinite(finalX) ? finalX : 50));
    const clampedY = Math.max(2, Math.min(98, Number.isFinite(finalY) ? finalY : 50));

    const allowedActions = isRemoteDesktop
      ? [
          "mouse_move",
          "click",
          "drag",
          "scroll",
          "type",
          "key_press",
          "key_combo",
          "audio_action",
          "power_action",
          "open_target",
          "navigate",
          "popup_message",
          "screenshot",
          "clipboard_get",
          "clipboard_set",
          "process_list",
          "process_kill",
          "file_list",
          "file_mkdir",
          "file_delete",
          "file_download",
          "terminal",
          "finish",
        ]
      : ["click", "type", "scroll", "navigate", "terminal", "finish"];

    const rawDecAction = String(parsedDecision.action || "").trim().toLowerCase();
    const serverActionAliases = {
      terminal_exec: "terminal",
      powershell: "terminal",
      cmd: "terminal",
      bash: "terminal",
      shell: "terminal",
      cli: "terminal",
      run_command: "terminal",
      mouse_click: "click",
      right_click: "click",
      context_click: "click",
      context_menu: "click",
      mouse_right_click: "click",
      type_text: "type",
      write: "type",
      input: "type",
      mouse_drag: "drag",
      mouse_scroll: "scroll",
      open: "open_target",
      open_app: "open_target",
      open_url: "open_target",
      notify: "popup_message",
      alert: "popup_message",
    };
    const isRightClickAlias =
      rawDecAction === "right_click" ||
      rawDecAction === "context_click" ||
      rawDecAction === "context_menu" ||
      rawDecAction === "mouse_right_click";
    const aliasedAction = serverActionAliases[rawDecAction] || rawDecAction;

    let normalizedAction = allowedActions.includes(aliasedAction)
      ? aliasedAction
      : "finish";
    let finalDone = Boolean(parsedDecision.done);
    let finalThought = String(parsedDecision.thought || "Analizando la interfaz activa.");
    let finalAnswer = String(
      parsedDecision.answer || parsedDecision.thought || "Acción procesada."
    );
    let finalConfidence = Math.max(
      0.25,
      Math.min(0.99, Number(parsedDecision.confidence ?? 0.95) || 0.95)
    );
    let verified = true;
    let verificationStatus = "verified";

    const normalizeEs = (s) =>
      String(s || "")
        .toLowerCase()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "");
    const normPrompt = normalizeEs(prompt);

    // Prevent opening unnecessary duplicate browser tabs when reloading or reusing an already-opened URL
    if (isRemoteDesktop) {
      const userWantsNewTab =
        /\b(nueva pesta|new tab|otra pesta|nueva ventana|new window|otra ventana)\b/.test(
          normPrompt
        );
      const userWantsReload =
        /\b(recarga|recargar|refresca|refrescar|actualiza(?:r)? la (?:pagina|pestana|web|vista)|reload|refresh|f5)\b/.test(
          normPrompt
        );
      const userWantsHardReload = /\b(forzad|cache|hard reload|sin cache)\b/.test(normPrompt);
      const normalizeUrlKey = (u) => {
        try {
          const parsed = new URL(String(u).trim());
          return `${parsed.origin.toLowerCase()}${parsed.pathname.replace(/\/+$/, "")}${parsed.search}`;
        } catch {
          return String(u || "")
            .trim()
            .toLowerCase()
            .replace(/\/+$/, "");
        }
      };
      const candidateTarget = String(
        parsedDecision.inputValue || parsedDecision.navigateUrl || ""
      ).trim();
      const isHttpTarget = /^https?:\/\//i.test(candidateTarget);
      const isBrowserApp = /^(chrome|google-chrome|msedge|microsoft-edge|firefox|brave)$/i.test(
        candidateTarget
      );
      const targetUrlKey = isHttpTarget ? normalizeUrlKey(candidateTarget) : "";
      const priorUrlOpened =
        isHttpTarget &&
        Array.isArray(stepHistory) &&
        stepHistory.some((st) => {
          if (!st || (st.action !== "open_target" && st.action !== "navigate")) return false;
          if (
            st.status === "error" ||
            st.status === "failed" ||
            st.status === "timeout" ||
            st.resultOk === false
          ) {
            return false;
          }
          const prevTarget = String(st.inputValue || st.navigateUrl || "").trim();
          return /^https?:\/\//i.test(prevTarget) && normalizeUrlKey(prevTarget) === targetUrlKey;
        });
      const emittedKeys = Array.isArray(parsedDecision.keys)
        ? parsedDecision.keys.map((k) => String(k || "").trim().toLowerCase())
        : [];
      const isNewTabCombo =
        normalizedAction === "key_combo" &&
        emittedKeys.includes("t") &&
        (emittedKeys.includes("ctrl") ||
          emittedKeys.includes("control") ||
          emittedKeys.includes("cmd") ||
          emittedKeys.includes("meta")) &&
        !emittedKeys.includes("shift");
      const shouldConvertToReload =
        !userWantsNewTab &&
        ((userWantsReload &&
          ((normalizedAction === "open_target" && (isHttpTarget || isBrowserApp)) ||
            isNewTabCombo)) ||
          ((normalizedAction === "open_target" || normalizedAction === "navigate") &&
            priorUrlOpened));
      if (shouldConvertToReload) {
        if (userWantsHardReload) {
          normalizedAction = "key_combo";
          parsedDecision = {
            ...parsedDecision,
            action: "key_combo",
            key: "",
            keys: ["ctrl", "shift", "r"],
            inputValue: "",
            navigateUrl: "",
          };
        } else {
          normalizedAction = "key_press";
          parsedDecision = {
            ...parsedDecision,
            action: "key_press",
            key: "f5",
            keys: [],
            inputValue: "f5",
            navigateUrl: "",
          };
        }
        finalDone = false;
        finalThought = priorUrlOpened
          ? "La pestaña con esta URL ya fue abierta; recargando la pestaña existente en lugar de abrir una nueva."
          : "Recargando la pestaña existente del navegador en lugar de abrir una pestaña nueva.";
        finalAnswer = userWantsHardReload
          ? "Recargando la pestaña actual (forzada, Ctrl+Shift+R) para evitar abrir una pestaña nueva innecesaria."
          : "Recargando la pestaña actual (F5) en lugar de abrir una pestaña nueva.";
      }
    }

    // Gate C: Remote Desktop real-execution & goal-completion verification
    if (isRemoteDesktop && (normalizedAction === "finish" || finalDone)) {
      const hist = Array.isArray(stepHistory) ? stepHistory : [];
      const fatalOutputRx =
        /(winerror\s*\d+|acceso denegado|access is denied|permission denied|permiso denegado|command failed|no se reconoce como un comando|is not recognized as an internal|error:\s*\[|exception|traceback|no se pudo|failed to)/i;
      const stepHasFailure = (st) => {
        if (!st) return false;
        if (
          st.status === "error" ||
          st.status === "failed" ||
          st.status === "timeout" ||
          st.resultOk === false
        ) {
          return true;
        }
        const msg = String(st.resultMessage || "");
        return Boolean(msg && fatalOutputRx.test(msg));
      };
      const stepConfirmedSuccess = (st) =>
        Boolean(
          st &&
            st.action !== "finish" &&
            st.status === "success" &&
            st.resultOk === true &&
            !stepHasFailure(st)
        );

      const executableHist = hist.filter(
        (s) => s && s.action !== "finish" && s.action !== "skipped"
      );
      const succeededSteps = executableHist.filter(stepConfirmedSuccess);
      const failedSteps = executableHist.filter(stepHasFailure);
      const lastExecStep =
        executableHist.length > 0 ? executableHist[executableHist.length - 1] : null;
      const lastFailed = Boolean(
        (lastExecStep && stepHasFailure(lastExecStep)) ||
          (lastActionOutcome &&
            (lastActionOutcome.resultOk === false ||
              lastActionOutcome.timedOut === true ||
              lastActionOutcome.connectionFailed === true))
      );
      const hasTimeout = Boolean(
        (lastExecStep && lastExecStep.status === "timeout") ||
          lastActionOutcome?.timedOut === true
      );
      const isPureQuestion =
        /^(que |cual |como |por que |explica|resume|describe|analiza|diagnostica sin)/i.test(
          normPrompt
        ) && executableHist.length === 0;

      if (lastFailed || (failedSteps.length > 0 && succeededSteps.length === 0)) {
        const failureMsg = String(
          lastActionOutcome?.errorReason ||
            lastActionOutcome?.resultMessage ||
            lastExecStep?.resultMessage ||
            failedSteps[failedSteps.length - 1]?.resultMessage ||
            (hasTimeout
              ? "El agente remoto no respondió a tiempo para confirmar la ejecución."
              : "El equipo remoto rechazó o falló al ejecutar la orden.")
        ).slice(0, 260);
        const isAccessDenied = /winerror\s*5|acceso denegado|access is denied/i.test(
          failureMsg
        );

        verified = false;
        verificationStatus = hasTimeout ? "unverified" : "connection_error";
        finalConfidence = Math.min(finalConfidence, 0.35);
        finalThought = `Verificación real: la orden NO se completó. ${failureMsg}`;
        finalAnswer = `No se cumplió la orden solicitada. Último resultado del equipo remoto: ${failureMsg}${
          isAccessDenied
            ? " (Ejecuta el agente Python como Administrador en Windows o usa una acción nativa de escritorio/audio)."
            : ""
        }`;
        finalDone = true;
        normalizedAction = "finish";
      } else if (!isPureQuestion && executableHist.length === 0) {
        verified = false;
        verificationStatus = "unverified";
        finalConfidence = Math.min(finalConfidence, 0.45);
        finalThought = "No se ejecutó ninguna acción verificable en el equipo remoto.";
        finalAnswer =
          finalAnswer ||
          "No se ejecutó ninguna acción en el equipo remoto, por lo que no se confirmó el cumplimiento de la orden.";
      } else if (
        parsedDecision.verified === false ||
        String(parsedDecision.verificationStatus || "").toLowerCase() === "discrepancy"
      ) {
        verified = false;
        const rawVerStatus = String(parsedDecision.verificationStatus || "").toLowerCase();
        verificationStatus =
          rawVerStatus === "unverified" ||
          rawVerStatus === "blocked" ||
          rawVerStatus === "pending_verification"
            ? rawVerStatus
            : "discrepancy";
        finalConfidence = Math.min(finalConfidence, 0.45);
        if (!finalThought) {
          finalThought =
            "Discrepancia detectada en el fotograma actual; esperando confirmación o corrección.";
        }
        if (!finalAnswer) {
          finalAnswer =
            "Se detectó una discrepancia entre lo esperado y lo observable en la pantalla. Revisa la evidencia visual antes de continuar.";
        }
      } else if (succeededSteps.length > 0 && !lastFailed) {
        verified = true;
        verificationStatus = "verified";
        const lastMsg = String(lastExecStep?.resultMessage || "").trim().slice(0, 220);
        if (!finalThought) {
          finalThought = `Verificación real: ${succeededSteps.length} paso(s) confirmado(s) por el agente remoto.`;
        }
        if (!finalAnswer || finalAnswer === "Acción procesada.") {
          finalAnswer = `Orden ejecutada y confirmada (${succeededSteps.length} paso(s) exitoso(s)).${lastMsg ? ` Última respuesta: ${lastMsg}` : ""}`;
        }
      }
    }

    const safeKeys = Array.isArray(parsedDecision.keys)
      ? parsedDecision.keys
          .map((k) => String(k || "").trim().toLowerCase())
          .filter(Boolean)
          .slice(0, 5)
      : [];
    const safeKey =
      typeof parsedDecision.key === "string" ? parsedDecision.key.trim().toLowerCase() : "";
    const safeRepeat = Math.max(1, Math.min(10, Math.round(Number(parsedDecision.repeat) || 1)));
    const hasX2Y2 =
      parsedDecision.x2Percent != null &&
      parsedDecision.y2Percent != null &&
      Number.isFinite(Number(parsedDecision.x2Percent)) &&
      Number.isFinite(Number(parsedDecision.y2Percent));

    return res.json({
      thought: finalThought,
      action: normalizedAction,
      targetId: parsedDecision.targetId ? String(parsedDecision.targetId) : null,
      xPercent:
        isRemoteDesktop && !hasExplicitCoords && normalizedAction === "type" ? null : clampedX,
      yPercent:
        isRemoteDesktop && !hasExplicitCoords && normalizedAction === "type" ? null : clampedY,
      x2Percent: hasX2Y2 ? Math.max(2, Math.min(98, Number(parsedDecision.x2Percent))) : null,
      y2Percent: hasX2Y2 ? Math.max(2, Math.min(98, Number(parsedDecision.y2Percent))) : null,
      inputValue: String(parsedDecision.inputValue || ""),
      path: String(parsedDecision.path || ""),
      name: String(parsedDecision.name || ""),
      title: String(parsedDecision.title || ""),
      power: String(parsedDecision.power || ""),
      pid:
        parsedDecision.pid != null && Number.isFinite(Number(parsedDecision.pid))
          ? Math.round(Number(parsedDecision.pid))
          : null,
      repeat: safeRepeat,
      key: safeKey,
      keys: safeKeys,
      button: parsedDecision.button === "right" || isRightClickAlias ? "right" : "left",
      clicks: Number(parsedDecision.clicks) === 2 ? 2 : 1,
      pressEnter: Boolean(parsedDecision.pressEnter ?? normalizedAction === "type"),
      scrollDirection: parsedDecision.scrollDirection === "up" ? "up" : "down",
      navigateUrl: String(parsedDecision.navigateUrl || ""),
      confidence: finalConfidence,
      answer: finalAnswer,
      annotations: sanitizeAnnotations(parsedDecision.annotations),
      done: finalDone,
      provider: String(parsedDecision.provider || "xAI Grok"),
      verified,
      verificationStatus,
      screenHealth: screenHealth || null,
      visualContext: visualContext || null,
    });
  } catch (error) {
    console.error("Error in /api/ui-tars/act:", error);
    return res.status(500).json({
      error: error?.message || "Error al procesar la acción de UI-TARS.",
    });
  }
});

// ========================================
// PUENTE PYTHON HERRAMIENTAS TI
// ========================================

const IT_BRIDGE_DATA_DIR = path.resolve(process.cwd(), "data");
const IT_BRIDGE_STORE_FILE = path.join(IT_BRIDGE_DATA_DIR, "it_bridge_store.json");
const MAX_BRIDGE_DEVICES_PER_COMPANY = 250;
const BRIDGE_SESSION_TTL_SEC = 7200;
const BRIDGE_SESSION_PREFIX = "itb1";
const BRIDGE_SESSION_SECRET =
  process.env.IT_BRIDGE_SESSION_SECRET || crypto.randomBytes(32).toString("hex");

const bridgeHashToken = (token) =>
  crypto.createHash("sha256").update(token, "utf8").digest("hex");

const bridgeTimingSafeHexEqual = (a, b) => {
  try {
    const ba = Buffer.from(a, "hex");
    const bb = Buffer.from(b, "hex");
    if (ba.length !== bb.length || ba.length === 0) return false;
    return crypto.timingSafeEqual(ba, bb);
  } catch {
    return false;
  }
};

const bridgeSafeStr = (val, maxLen = 160, fallback = "") => {
  if (val === null || val === undefined) return fallback;
  return String(val)
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, "")
    .trim()
    .slice(0, maxLen);
};

const bridgeSafeNum = (val, min = 0, max = 1e9, fallback = 0) => {
  const n = Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, Number(n.toFixed(2))));
};

const bridgeSafeInt = (val, min = 0, max = 1e9, fallback = 0) => {
  const n = Math.round(Number(val));
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, n));
};

const bridgeIsSafeId = (val) =>
  typeof val === "string" && /^[a-zA-Z0-9_-]{3,120}$/.test(val.trim());

const bridgeIsValidHttpUrl = (raw) => {
  try {
    const parsed = new URL(raw);
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
};

const bridgeIsSha256Hex = (val) =>
  typeof val === "string" && /^[a-f0-9]{64}$/i.test(val.trim());

const slugifyBridgeFilename = (name) => {
  const cleaned = String(name || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 40);
  return cleaned || "empresa";
};

const loadBridgeStore = () => {
  try {
    if (fs.existsSync(IT_BRIDGE_STORE_FILE)) {
      const raw = fs.readFileSync(IT_BRIDGE_STORE_FILE, "utf8");
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === "object" && parsed.companies && typeof parsed.companies === "object") {
        return parsed;
      }
    }
  } catch {
    console.warn("⚠️ [IT Bridge] No se pudo leer el almacén previo, iniciando limpio.");
  }
  return { companies: {} };
};

let bridgeStoreData = loadBridgeStore();
let bridgePersistTimer = null;

const persistBridgeStoreNow = () => {
  try {
    if (!fs.existsSync(IT_BRIDGE_DATA_DIR)) {
      fs.mkdirSync(IT_BRIDGE_DATA_DIR, { recursive: true });
    }
    const tmpFile = IT_BRIDGE_STORE_FILE + ".tmp";
    fs.writeFileSync(tmpFile, JSON.stringify(bridgeStoreData, null, 2), "utf8");
    fs.renameSync(tmpFile, IT_BRIDGE_STORE_FILE);
  } catch (err) {
    console.warn("⚠️ [IT Bridge] No se pudo guardar snapshot local:", err?.message || err);
  }
};

const scheduleBridgePersist = () => {
  if (bridgePersistTimer) return;
  bridgePersistTimer = setTimeout(() => {
    bridgePersistTimer = null;
    persistBridgeStoreNow();
  }, 1000);
};

const getBridgeCompanyStore = (companyId) => {
  if (!bridgeStoreData.companies[companyId]) {
    bridgeStoreData.companies[companyId] = { token_hashes: [], devices: {} };
  }
  return bridgeStoreData.companies[companyId];
};

const computeBridgeIsOnline = (device, nowMs = Date.now()) => {
  if (!device.online) return false;
  const lastMs = Date.parse(device.last_seen_at);
  if (!Number.isFinite(lastMs)) return false;
  const timeoutMs = Math.max(22000, Math.min(180000, (device.report_interval_sec || 5) * 3500));
  return nowMs - lastMs <= timeoutMs;
};

const formatBridgeDeviceForClient = (device, nowMs = Date.now()) => {
  const onlineNow = computeBridgeIsOnline(device, nowMs);
  return {
    ...device,
    online: onlineNow,
    status: onlineNow ? "Funcional (En línea)" : "Desconectado (Offline)",
  };
};

const signBridgeSessionToken = (userId, companyId) => {
  const expSec = Math.floor(Date.now() / 1000) + BRIDGE_SESSION_TTL_SEC;
  const payloadB64 = Buffer.from(
    JSON.stringify({ sub: userId, cid: companyId, exp: expSec }),
    "utf8"
  ).toString("base64url");
  const sigB64 = crypto
    .createHmac("sha256", BRIDGE_SESSION_SECRET)
    .update(`${BRIDGE_SESSION_PREFIX}.${payloadB64}`, "utf8")
    .digest("base64url");
  return {
    token: `${BRIDGE_SESSION_PREFIX}.${payloadB64}.${sigB64}`,
    expMs: expSec * 1000,
  };
};

const verifyBridgeSessionToken = (rawToken, expectedCompanyId) => {
  const parts = rawToken.split(".");
  if (parts.length !== 3 || parts[0] !== BRIDGE_SESSION_PREFIX) return null;
  const [, payloadB64, sigB64] = parts;
  if (!payloadB64 || !sigB64) return null;

  const expectedSigHex = crypto
    .createHmac("sha256", BRIDGE_SESSION_SECRET)
    .update(`${BRIDGE_SESSION_PREFIX}.${payloadB64}`, "utf8")
    .digest("hex");

  let providedSigHex = "";
  try {
    providedSigHex = Buffer.from(sigB64, "base64url").toString("hex");
  } catch {
    return null;
  }
  if (!bridgeTimingSafeHexEqual(providedSigHex, expectedSigHex)) return null;

  try {
    const parsed = JSON.parse(Buffer.from(payloadB64, "base64url").toString("utf8"));
    const nowSec = Math.floor(Date.now() / 1000);
    if (
      !parsed ||
      typeof parsed.sub !== "string" ||
      typeof parsed.cid !== "string" ||
      typeof parsed.exp !== "number" ||
      parsed.exp <= nowSec ||
      parsed.cid !== expectedCompanyId ||
      !bridgeIsSafeId(parsed.sub)
    ) {
      return null;
    }
    return { userId: parsed.sub, companyId: parsed.cid };
  } catch {
    return null;
  }
};

const verifyBridgeCompanyOwner = async (accessToken, companyId) => {
  if (!accessToken || accessToken.trim().length < 20) {
    return { ok: false, status: 401, error: "Sesión requerida para acceder al puente de Herramientas TI." };
  }
  if (!bridgeIsSafeId(companyId)) {
    return { ok: false, status: 400, error: "Identificador de empresa inválido." };
  }

  const trimmedToken = accessToken.trim();

  if (trimmedToken.startsWith(`${BRIDGE_SESSION_PREFIX}.`)) {
    const claims = verifyBridgeSessionToken(trimmedToken, companyId);
    if (!claims) {
      return { ok: false, status: 401, error: "Sesión del puente expirada o inválida. Reintentando..." };
    }
    try {
      const serverClient = createServerSupabaseClient();
      const { data: company } = await serverClient
        .from("it_companies")
        .select("id, name, owner_id")
        .eq("id", companyId)
        .maybeSingle();
      const companyName = company?.name ? bridgeSafeStr(company.name, 120, "Empresa") : "Empresa";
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
    if (userErr || !userData?.user?.id) {
      return { ok: false, status: 401, error: "Token de sesión inválido o expirado." };
    }

    const authUserId = userData.user.id;
    const authEmail = bridgeSafeStr(userData.user.email, 160).toLowerCase();

    const { data: company, error: compErr } = await userClient
      .from("it_companies")
      .select("id, name, owner_id")
      .eq("id", companyId)
      .maybeSingle();

    if (compErr || !company) {
      return { ok: false, status: 403, error: "No tienes permiso sobre esta empresa." };
    }

    if (company.owner_id === authUserId) {
      return { ok: true, userId: authUserId, companyName: bridgeSafeStr(company.name, 120, "Empresa") };
    }

    if (authEmail) {
      const { data: ownerProf } = await userClient
        .from("profiles")
        .select("id, email")
        .eq("id", company.owner_id)
        .maybeSingle();
      if (ownerProf && bridgeSafeStr(ownerProf.email, 160).toLowerCase() === authEmail) {
        return { ok: true, userId: ownerProf.id, companyName: bridgeSafeStr(company.name, 120, "Empresa") };
      }
    }

    return { ok: false, status: 403, error: "No tienes permiso sobre esta empresa." };
  } catch {
    return { ok: false, status: 500, error: "Error al verificar permisos de usuario." };
  }
};

const extractBridgeBearerToken = (req) => {
  const authHeader = req.headers.authorization;
  if (typeof authHeader === "string" && authHeader.toLowerCase().startsWith("bearer ")) {
    return authHeader.slice(7).trim();
  }
  return undefined;
};

const verifyBridgeDeviceToken = (companyId, rawToken) => {
  if (!rawToken || rawToken.trim().length < 16 || !bridgeIsSafeId(companyId)) return false;
  const companyStore = bridgeStoreData.companies[companyId];
  if (!companyStore || !Array.isArray(companyStore.token_hashes) || companyStore.token_hashes.length === 0) {
    return false;
  }
  const incomingHash = bridgeHashToken(rawToken.trim());
  return companyStore.token_hashes.some((stored) => bridgeTimingSafeHexEqual(stored, incomingHash));
};

const negativeBridgeTokenCache = new Map();

const verifyOrRecoverBridgeDeviceToken = async (companyId, rawToken, deviceId) => {
  if (!rawToken || rawToken.trim().length < 16 || !bridgeIsSafeId(companyId)) {
    return { ok: false, revoked: false };
  }
  const cleanToken = rawToken.trim();
  const incomingHash = bridgeHashToken(cleanToken);
  const companyStore = getBridgeCompanyStore(companyId);

  if (
    Array.isArray(companyStore.token_hashes) &&
    companyStore.token_hashes.some((stored) => bridgeTimingSafeHexEqual(stored, incomingHash))
  ) {
    return { ok: true, revoked: false };
  }

  if (
    Array.isArray(companyStore.revoked_token_hashes) &&
    companyStore.revoked_token_hashes.some((stored) =>
      bridgeTimingSafeHexEqual(stored, incomingHash)
    )
  ) {
    return { ok: false, revoked: true };
  }

  const cleanDeviceId = bridgeSafeStr(deviceId, 96);
  if (!/^[a-zA-Z0-9_-]{4,96}$/.test(cleanDeviceId)) {
    return { ok: false, revoked: false };
  }
  const tokenId = incomingHash.slice(0, 16);
  const cacheKey = `${companyId}:${cleanDeviceId}:${tokenId}`;
  const nowMs = Date.now();
  const cachedMissUntil = negativeBridgeTokenCache.get(cacheKey) || 0;
  if (cachedMissUntil > nowMs) {
    return { ok: false, revoked: false };
  }

  try {
    const serverClient = createServerSupabaseClient();
    const { data: eqMatch, error } = await serverClient
      .from("it_equipment")
      .select("id")
      .eq("company_id", companyId)
      .filter("hw_data->>bridge_device_id", "eq", cleanDeviceId)
      .filter("hw_data->>bridge_token_id", "eq", tokenId)
      .limit(1)
      .maybeSingle();

    if (!error && eqMatch?.id) {
      if (!Array.isArray(companyStore.token_hashes)) companyStore.token_hashes = [];
      if (!companyStore.token_hashes.includes(incomingHash)) {
        companyStore.token_hashes = [incomingHash, ...companyStore.token_hashes];
        persistBridgeStoreNow();
      }
      negativeBridgeTokenCache.delete(cacheKey);
      return { ok: true, revoked: false };
    }
  } catch {
    // Transient lookup failure: do not mark revoked
  }

  if (negativeBridgeTokenCache.size > 500) negativeBridgeTokenCache.clear();
  negativeBridgeTokenCache.set(cacheKey, nowMs + 60000);
  return { ok: false, revoked: false };
};

const issueCompanyBridgeToken = (companyId) => {
  const companyStore = getBridgeCompanyStore(companyId);
  const rawToken = crypto.randomBytes(24).toString("base64url");
  const tokenHash = bridgeHashToken(rawToken);
  if (!Array.isArray(companyStore.token_hashes)) companyStore.token_hashes = [];
  companyStore.token_hashes = [
    tokenHash,
    ...companyStore.token_hashes.filter((h) => h !== tokenHash),
  ];
  persistBridgeStoreNow();
  return rawToken;
};

const sanitizeBridgeDevicePayload = (body, companyId, existing) => {
  if (!body || typeof body !== "object") return null;
  const rawDeviceId = bridgeSafeStr(body.device_id, 96);
  const deviceId = /^[a-zA-Z0-9_-]{4,96}$/.test(rawDeviceId) ? rawDeviceId : "";
  if (!deviceId) return null;

  const nowIso = new Date().toISOString();
  const isOfflineSignal = body.action === "offline";
  const disks = Array.isArray(body.disks)
    ? body.disks.slice(0, 12).map((d) => ({
        mount: bridgeSafeStr(d?.mount, 64, "/"),
        device: bridgeSafeStr(d?.device, 80, ""),
        fstype: bridgeSafeStr(d?.fstype, 32, ""),
        total_gb: bridgeSafeNum(d?.total_gb, 0, 1000000),
        used_gb: bridgeSafeNum(d?.used_gb, 0, 1000000),
        free_gb: bridgeSafeNum(d?.free_gb, 0, 1000000),
        percent: bridgeSafeNum(d?.percent, 0, 100),
      }))
    : existing?.disks || [];

  const diskSummaryPercent =
    disks.length > 0
      ? (() => {
          const total = disks.reduce((s, d) => s + d.total_gb, 0);
          const used = disks.reduce((s, d) => s + d.used_gb, 0);
          return total > 0 ? bridgeSafeNum((used / total) * 100, 0, 100) : disks[0].percent;
        })()
      : existing?.disk_summary_percent || 0;

  const rawType = bridgeSafeStr(body.device_type, 24, existing?.device_type || "PC");
  const deviceType = rawType === "Laptop" || rawType === "Servidor" ? rawType : "PC";
  const reportIntervalSec = bridgeSafeInt(body.report_interval_sec, 2, 300, existing?.report_interval_sec || 5);
  const batteryPctRaw = body.battery_percent;
  const batteryPercent =
    batteryPctRaw === null || batteryPctRaw === undefined || batteryPctRaw === ""
      ? existing?.battery_percent ?? null
      : bridgeSafeNum(batteryPctRaw, 0, 100);

  return {
    ...existing,
    ...body,
    device_id: deviceId,
    company_id: companyId,
    section_id: bridgeSafeStr(body.section_id, 100, existing?.section_id || ""),
    section_name: bridgeSafeStr(body.section_name, 100, existing?.section_name || ""),
    responsible: bridgeSafeStr(body.responsible, 120, existing?.responsible || "Sin asignar"),
    hostname: bridgeSafeStr(body.hostname, 120, existing?.hostname || deviceId),
    device_type: deviceType,
    brand: bridgeSafeStr(body.brand, 80, existing?.brand || "Genérico"),
    model: bridgeSafeStr(body.model, 120, existing?.model || "Equipo"),
    serial: bridgeSafeStr(body.serial, 100, existing?.serial || ""),
    os_name: bridgeSafeStr(body.os_name, 80, existing?.os_name || ""),
    os_version: bridgeSafeStr(body.os_version, 120, existing?.os_version || ""),
    os_arch: bridgeSafeStr(body.os_arch, 32, existing?.os_arch || ""),
    cpu_model: bridgeSafeStr(body.cpu_model, 140, existing?.cpu_model || ""),
    cpu_cores: bridgeSafeInt(body.cpu_cores, 1, 1024, existing?.cpu_cores || 1),
    cpu_logical: bridgeSafeInt(body.cpu_logical, 1, 2048, existing?.cpu_logical || 1),
    cpu_percent: bridgeSafeNum(body.cpu_percent, 0, 100, existing?.cpu_percent || 0),
    ram_total_gb: bridgeSafeNum(body.ram_total_gb, 0, 65536, existing?.ram_total_gb || 0),
    ram_used_gb: bridgeSafeNum(body.ram_used_gb, 0, 65536, existing?.ram_used_gb || 0),
    ram_free_gb: bridgeSafeNum(body.ram_free_gb, 0, 65536, existing?.ram_free_gb || 0),
    ram_percent: bridgeSafeNum(body.ram_percent, 0, 100, existing?.ram_percent || 0),
    disks,
    disk_summary_percent: diskSummaryPercent,
    ip: bridgeSafeStr(body.ip, 64, existing?.ip || ""),
    mac: bridgeSafeStr(body.mac, 40, existing?.mac || ""),
    battery_percent: batteryPercent,
    uptime_seconds: bridgeSafeInt(body.uptime_seconds, 0, 1e9, existing?.uptime_seconds || 0),
    report_interval_sec: reportIntervalSec,
    online: !isOfflineSignal,
    status: isOfflineSignal ? "Desconectado (Offline)" : "Funcional (En línea)",
    last_seen_at: nowIso,
    first_seen_at: existing?.first_seen_at || nowIso,
    inventory_updated_at: bridgeSafeStr(body.inventory_updated_at, 40, existing?.inventory_updated_at || nowIso),
  };
};

const buildCompactPythonBridgeScript = (config) => {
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
      bridge_token_id: bridgeHashToken(config.bridgeToken).slice(0, 16),
      interval_sec: config.intervalSec,
      allow_remote_control: config.allowRemoteControl !== false,
    })
  );

  return `#!/usr/bin/env python3
# -*- coding: utf-8 -*-
import getpass, hashlib, json, os, platform, re, shutil, socket, subprocess, time, urllib.error, urllib.request, uuid

CONFIG = json.loads(${encodedConfigLiteral})

def get_device_id():
    raw = f"{platform.node()}|{uuid.getnode()}|{platform.system()}"
    return "dev_" + hashlib.sha256(raw.encode("utf-8")).hexdigest()[:18]

def get_ip():
    try:
        s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
        s.connect(("8.8.8.8", 80))
        ip = s.getsockname()[0]
        s.close()
        return ip
    except Exception:
        return "127.0.0.1"

def build_payload(action="heartbeat"):
    return {
        "action": action,
        "company_id": CONFIG["company_id"],
        "section_id": CONFIG.get("section_id") or "",
        "section_name": CONFIG.get("section_name") or "",
        "responsible": CONFIG.get("default_responsible") or getpass.getuser(),
        "device_id": get_device_id(),
        "hostname": platform.node() or "Equipo",
        "device_type": "PC",
        "os_name": platform.system(),
        "os_version": platform.version(),
        "os_arch": platform.machine(),
        "os_user": getpass.getuser(),
        "cpu_cores": os.cpu_count() or 1,
        "ip": get_ip(),
        "agent_version": "2.1.0-compact",
        "report_interval_sec": CONFIG.get("interval_sec", 5),
    }

def post_json(url, data, headers):
    req = urllib.request.Request(url, data=json.dumps(data).encode("utf-8"), headers=headers, method="POST")
    with urllib.request.urlopen(req, timeout=10) as resp:
        return resp.status

def exec_remote_cmd(payload):
    command = str((payload or {}).get("command") or "").strip()[:16000]
    shell_mode = str((payload or {}).get("shell") or "").strip().lower()
    req_cwd = str((payload or {}).get("cwd") or "").strip()
    run_cwd = req_cwd if (req_cwd and os.path.isdir(req_cwd)) else None
    if not command:
        return False, "Comando vacio.", ""
    kw = {"capture_output": True, "text": True, "timeout": 25, "encoding": "utf-8", "errors": "replace", "stdin": subprocess.DEVNULL}
    if run_cwd:
        kw["cwd"] = run_cwd
    if os.name == "nt":
        kw["creationflags"] = 0x08000000
    sys_name = platform.system()
    if sys_name == "Windows":
        ps_script = "[Console]::OutputEncoding = [System.Text.Encoding]::UTF8; $OutputEncoding = [System.Text.Encoding]::UTF8; try { " + command + " } finally { Write-Output ''; Write-Output ('__IT_PWD__:' + (Get-Location).Path) }"
        p = subprocess.run(["powershell", "-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-Command", ps_script], **kw)
    elif shell_mode == "powershell":
        pwsh_bin = shutil.which("pwsh")
        if not pwsh_bin:
            return False, "PowerShell (pwsh) no esta instalado en este equipo Linux/macOS.", run_cwd or ""
        ps_script = "try { " + command + " } finally { Write-Output ''; Write-Output ('__IT_PWD__:' + (Get-Location).Path) }"
        p = subprocess.run([pwsh_bin, "-NoProfile", "-NonInteractive", "-Command", ps_script], **kw)
    else:
        p = subprocess.run(["sh", "-c", command], **kw)
    raw_out = p.stdout or ""
    next_cwd = run_cwd or ""
    m = re.search(r"__IT_PWD__:([^\\r\\n]+)\\s*$", raw_out)
    if m:
        next_cwd = m.group(1).strip()
        raw_out = raw_out[:m.start()].rstrip()
    out = (raw_out + (("\\n" + p.stderr) if p.stderr else "")).strip()
    return p.returncode == 0, (out[:16000] or "(Sin salida)"), next_cwd

def main():
    dev_id = get_device_id()
    interval = max(2, int(CONFIG.get("interval_sec", 5)))
    last_hb = 0.0
    while True:
        now = time.time()
        try:
            if now - last_hb >= interval:
                last_hb = now
                post_json(
                    CONFIG["server_url"] + "/api/it-tools/bridge/report",
                    build_payload("heartbeat"),
                    {"Content-Type": "application/json", "X-Bridge-Token": CONFIG["bridge_token"]},
                )
            if CONFIG.get("allow_remote_control", True):
                poll_url = CONFIG["server_url"] + f"/api/it-tools/bridge/remote/poll?companyId={CONFIG['company_id']}&deviceId={dev_id}"
                req = urllib.request.Request(poll_url, headers={"X-Bridge-Token": CONFIG["bridge_token"]})
                with urllib.request.urlopen(req, timeout=6) as resp:
                    info = json.loads(resp.read().decode("utf-8"))
                    for cmd in info.get("commands", []):
                        if cmd.get("type") == "terminal_exec":
                            ok, out, cwd = exec_remote_cmd(cmd.get("payload") or {})
                            post_json(
                                CONFIG["server_url"] + "/api/it-tools/bridge/remote/result",
                                {
                                    "company_id": CONFIG["company_id"],
                                    "device_id": dev_id,
                                    "result": {
                                        "id": cmd.get("id"),
                                        "type": "terminal_exec",
                                        "ok": ok,
                                        "message": "OK" if ok else "Error",
                                        "data": {"output": out, "cwd": cwd},
                                        "finished_at": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
                                    },
                                },
                                {"Content-Type": "application/json", "X-Bridge-Token": CONFIG["bridge_token"]},
                            )
        except Exception:
            pass
        time.sleep(0.25 if CONFIG.get("allow_remote_control", True) else interval)

if __name__ == "__main__":
    main()
`;
};

const bridgeLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 900,
  skip: (req) => req.path.startsWith("/remote/"),
  message: { ok: false, error: "Límite de reportes alcanzado temporalmente. Reintenta en unos segundos." },
  validate: false,
});
app.use("/api/it-tools/bridge", bridgeLimiter);

const bridgeRemoteLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 30000,
  message: { ok: false, error: "Demasiadas peticiones de Escritorio Remoto temporalmente." },
  validate: false,
});
app.use("/api/it-tools/bridge/remote", bridgeRemoteLimiter);

const bridgeSessionLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 30,
  message: { ok: false, error: "Demasiados intentos de autenticación del puente. Espera unos minutos." },
  validate: false,
});

app.post("/api/it-tools/bridge/session", bridgeSessionLimiter, async (req, res) => {
  const profileId = bridgeSafeStr(req.body?.profileId, 120);
  const companyId = bridgeSafeStr(req.body?.companyId, 120);
  const emailHash = bridgeSafeStr(req.body?.emailHash, 64).toLowerCase();
  const credentialHash = bridgeSafeStr(req.body?.credentialHash, 64).toLowerCase();

  if (!bridgeIsSafeId(profileId) || !bridgeIsSafeId(companyId)) {
    return res.status(400).json({ ok: false, error: "Datos de sesión o empresa inválidos." });
  }

  try {
    const serverClient = createServerSupabaseClient();
    const [profileRes, companyRes] = await Promise.all([
      serverClient.from("profiles").select("id, email, password").eq("id", profileId).maybeSingle(),
      serverClient.from("it_companies").select("id, name, owner_id").eq("id", companyId).eq("owner_id", profileId).maybeSingle(),
    ]);

    const profile = profileRes.data;
    const company = companyRes.data;

    if (profileRes.error || companyRes.error || !profile || !company) {
      return res.status(403).json({ ok: false, error: "No se pudo validar tu propiedad sobre esta empresa." });
    }

    const storedEmail = bridgeSafeStr(profile.email, 160).toLowerCase();
    if (storedEmail) {
      if (!bridgeIsSha256Hex(emailHash) || !bridgeTimingSafeHexEqual(emailHash, bridgeHashToken(storedEmail))) {
        return res.status(401).json({ ok: false, error: "No se pudo verificar tu sesión actual. Vuelve a iniciar sesión e intenta de nuevo." });
      }
    }

    const storedPassword = typeof profile.password === "string" ? profile.password : "";
    if (storedPassword.length > 0) {
      if (!bridgeIsSha256Hex(credentialHash) || !bridgeTimingSafeHexEqual(credentialHash, bridgeHashToken(storedPassword))) {
        return res.status(401).json({ ok: false, error: "No se pudo verificar tu sesión actual. Vuelve a iniciar sesión e intenta de nuevo." });
      }
    }

    const { token, expMs } = signBridgeSessionToken(profile.id, company.id);
    const companyStore = getBridgeCompanyStore(company.id);

    return res.json({
      ok: true,
      sessionToken: token,
      expiresAt: new Date(expMs).toISOString(),
      expiresInSec: BRIDGE_SESSION_TTL_SEC,
      activeTokensCount: companyStore.token_hashes.length,
    });
  } catch {
    return res.status(500).json({ ok: false, error: "Error al iniciar la sesión segura del puente TI." });
  }
});

app.post("/api/it-tools/bridge/token", async (req, res) => {
  const accessToken = extractBridgeBearerToken(req);
  const companyId = bridgeSafeStr(req.body?.companyId, 120);
  const auth = await verifyBridgeCompanyOwner(accessToken, companyId);
  if (!auth.ok) return res.status(auth.status).json({ ok: false, error: auth.error });
  const token = issueCompanyBridgeToken(companyId);
  return res.json({
    ok: true,
    companyId,
    activeTokensCount: getBridgeCompanyStore(companyId).token_hashes.length,
    token,
  });
});

app.post("/api/it-tools/bridge/revoke", async (req, res) => {
  const accessToken = extractBridgeBearerToken(req);
  const companyId = bridgeSafeStr(req.body?.companyId, 120);
  const auth = await verifyBridgeCompanyOwner(accessToken, companyId);
  if (!auth.ok) return res.status(auth.status).json({ ok: false, error: auth.error });
  const companyStore = getBridgeCompanyStore(companyId);
  const prevRevoked = Array.isArray(companyStore.revoked_token_hashes)
    ? companyStore.revoked_token_hashes
    : [];
  const currentTokens = Array.isArray(companyStore.token_hashes)
    ? companyStore.token_hashes
    : [];
  companyStore.revoked_token_hashes = Array.from(new Set([...currentTokens, ...prevRevoked]));
  companyStore.token_hashes = [];
  persistBridgeStoreNow();
  return res.json({ ok: true, companyId, activeTokensCount: 0 });
});

app.post("/api/it-tools/bridge/script", async (req, res) => {
  const accessToken = extractBridgeBearerToken(req);
  const companyId = bridgeSafeStr(req.body?.companyId, 120);
  const auth = await verifyBridgeCompanyOwner(accessToken, companyId);
  if (!auth.ok) return res.status(auth.status).json({ ok: false, error: auth.error });

  const rawServerUrl = bridgeSafeStr(req.body?.serverUrl, 240);
  const fallbackOrigin = `${req.protocol}://${req.get("host") || "apiavatar.onrender.com"}`;
  const serverUrl = rawServerUrl && bridgeIsValidHttpUrl(rawServerUrl) ? rawServerUrl : fallbackOrigin;

  const sectionId = bridgeSafeStr(req.body?.sectionId, 100);
  const sectionName = bridgeSafeStr(req.body?.sectionName, 100);
  const defaultResponsible = bridgeSafeStr(req.body?.responsible, 120);
  const intervalSec = bridgeSafeInt(req.body?.intervalSec, 2, 300, 5);
  const allowRemoteControl = req.body?.allowRemoteControl !== false;

  const bridgeToken = issueCompanyBridgeToken(companyId);
  const script = buildCompactPythonBridgeScript({
    serverUrl,
    companyId,
    companyName: auth.companyName,
    sectionId,
    sectionName,
    defaultResponsible,
    bridgeToken,
    intervalSec,
    allowRemoteControl,
  });

  const filename = `puente_inventario_${slugifyBridgeFilename(auth.companyName)}.py`;
  res.setHeader("Content-Type", "text/x-python; charset=utf-8");
  res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);
  res.setHeader("X-Bridge-Filename", filename);
  res.setHeader("X-Bridge-Template", "compact");
  res.setHeader("Access-Control-Expose-Headers", "X-Bridge-Filename, X-Bridge-Template, Content-Disposition");
  return res.send(script);
});

app.post("/api/it-tools/bridge/report", async (req, res) => {
  const companyId = bridgeSafeStr(req.body?.company_id, 120);
  const rawId = bridgeSafeStr(req.body?.device_id, 96);
  const bridgeTokenHeader =
    typeof req.headers["x-bridge-token"] === "string"
      ? req.headers["x-bridge-token"]
      : extractBridgeBearerToken(req);

  const tokenCheck = await verifyOrRecoverBridgeDeviceToken(companyId, bridgeTokenHeader, rawId);
  if (!tokenCheck.ok) {
    return res.status(401).json({
      ok: false,
      revoked: tokenCheck.revoked,
      error: tokenCheck.revoked
        ? "Token del puente revocado manualmente. Descarga un nuevo script desde Herramientas TI."
        : "Autorización del puente no reconocida. Descarga un nuevo script desde Herramientas TI.",
    });
  }

  const companyStore = getBridgeCompanyStore(companyId);
  const existing = companyStore.devices[rawId];

  if (!existing && Object.keys(companyStore.devices).length >= MAX_BRIDGE_DEVICES_PER_COMPANY) {
    return res.status(429).json({ ok: false, error: "Se alcanzó el límite de equipos simultáneos para esta empresa." });
  }

  const sanitized = sanitizeBridgeDevicePayload(req.body, companyId, existing);
  if (!sanitized) return res.status(400).json({ ok: false, error: "Datos del equipo inválidos." });

  companyStore.devices[sanitized.device_id] = sanitized;
  scheduleBridgePersist();

  const formatted = formatBridgeDeviceForClient(sanitized);
  io.to(`it-company:${companyId}`).emit("it-bridge:device-updated", formatted);
  return res.json({ ok: true, device_id: sanitized.device_id, online: formatted.online });
});

app.get("/api/it-tools/bridge/devices", async (req, res) => {
  const accessToken = extractBridgeBearerToken(req);
  const companyId = bridgeSafeStr(req.query?.companyId, 120);
  const auth = await verifyBridgeCompanyOwner(accessToken, companyId);
  if (!auth.ok) return res.status(auth.status).json({ ok: false, error: auth.error });

  const companyStore = getBridgeCompanyStore(companyId);
  const nowMs = Date.now();
  const devices = Object.values(companyStore.devices)
    .map((d) => formatBridgeDeviceForClient(d, nowMs))
    .sort((a, b) => Number(b.online) - Number(a.online) || (b.last_seen_at || "").localeCompare(a.last_seen_at || ""));

  return res.json({
    ok: true,
    companyId,
    activeTokensCount: companyStore.token_hashes.length,
    devices,
    serverTime: new Date(nowMs).toISOString(),
  });
});

app.delete("/api/it-tools/bridge/devices/:deviceId", async (req, res) => {
  const accessToken = extractBridgeBearerToken(req);
  const companyId = bridgeSafeStr(req.query?.companyId, 120);
  const deviceId = bridgeSafeStr(req.params?.deviceId, 96);
  const auth = await verifyBridgeCompanyOwner(accessToken, companyId);
  if (!auth.ok) return res.status(auth.status).json({ ok: false, error: auth.error });

  const companyStore = getBridgeCompanyStore(companyId);
  if (companyStore.devices[deviceId]) {
    delete companyStore.devices[deviceId];
    scheduleBridgePersist();
    io.to(`it-company:${companyId}`).emit("it-bridge:device-removed", { companyId, device_id: deviceId });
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
  if (!b) {
    b = { session: null, frame: null, capabilities: null, commands: [], results: [] };
    remoteBuckets.set(key, b);
  }
  return b;
};

app.post("/api/it-tools/bridge/remote/session", async (req, res) => {
  const accessToken = extractBridgeBearerToken(req);
  const companyId = bridgeSafeStr(req.body?.companyId, 120);
  const deviceId = bridgeSafeStr(req.body?.deviceId, 96);
  const auth = await verifyBridgeCompanyOwner(accessToken, companyId);
  if (!auth.ok) return res.status(auth.status).json({ ok: false, error: auth.error });
  if (!bridgeIsSafeId(deviceId)) return res.status(400).json({ ok: false, error: "Identificador de equipo inválido." });

  const bucket = getRemoteBucket(companyId, deviceId);
  const active = Boolean(req.body?.active);
  bucket.session = {
    active,
    session_id: bridgeSafeStr(req.body?.session_id, 80, `rs_${Date.now()}`),
    requested_by: bridgeSafeStr(req.body?.requested_by, 120, "Administrador TI"),
    quality: bridgeSafeInt(req.body?.quality, 25, 90, 60),
    max_width: bridgeSafeInt(req.body?.max_width, 480, 1920, 1120),
    monitor_index: bridgeSafeInt(req.body?.monitor_index, 0, 8, 0),
    updated_at: new Date().toISOString(),
    expires_at: active ? new Date(Date.now() + 90000).toISOString() : new Date().toISOString(),
  };
  if (!active) bucket.commands = [];
  io.to(`it-company:${companyId}`).emit("it-remote:session", { device_id: deviceId, session: bucket.session });
  return res.json({ ok: true, session: bucket.session });
});

app.post("/api/it-tools/bridge/remote/action", async (req, res) => {
  const accessToken = extractBridgeBearerToken(req);
  const companyId = bridgeSafeStr(req.body?.companyId, 120);
  const deviceId = bridgeSafeStr(req.body?.deviceId, 96);
  const auth = await verifyBridgeCompanyOwner(accessToken, companyId);
  if (!auth.ok) return res.status(auth.status).json({ ok: false, error: auth.error });

  const rawCmd = req.body?.command;
  const type = bridgeSafeStr(rawCmd?.type, 40);
  if (!bridgeIsSafeId(deviceId) || !REMOTE_ALLOWED_ACTIONS.has(type)) {
    return res.status(400).json({ ok: false, error: "Acción remota no válida o no permitida." });
  }
  const bucket = getRemoteBucket(companyId, deviceId);
  const cmd = {
    id: bridgeSafeStr(rawCmd?.id, 80, `rc_${Date.now()}`),
    type,
    payload: rawCmd?.payload && typeof rawCmd.payload === "object" ? rawCmd.payload : {},
    issued_by: bridgeSafeStr(rawCmd?.issued_by, 120, "Administrador TI"),
    created_at: new Date().toISOString(),
  };
  if (type === "mouse_move") {
    bucket.commands = bucket.commands.filter((c) => c.type !== "mouse_move");
    bucket.commands.push(cmd);
  } else if (type === "mouse_scroll" && bucket.commands.length > 0 && bucket.commands[bucket.commands.length - 1].type === "mouse_scroll") {
    const prev = bucket.commands[bucket.commands.length - 1];
    prev.payload = {
      ...prev.payload,
      delta: Math.max(-18, Math.min(18, Number(prev.payload?.delta || 0) + Number(cmd.payload?.delta || 0))),
      delta_x: Math.max(-18, Math.min(18, Number(prev.payload?.delta_x || 0) + Number(cmd.payload?.delta_x || 0))),
      x: cmd.payload?.x ?? prev.payload?.x,
      y: cmd.payload?.y ?? prev.payload?.y,
    };
  } else if (
    type === "type_text" &&
    !cmd.payload?.press_enter &&
    bucket.commands.length > 0 &&
    bucket.commands[bucket.commands.length - 1].type === "type_text" &&
    !bucket.commands[bucket.commands.length - 1].payload?.press_enter &&
    String(bucket.commands[bucket.commands.length - 1].payload?.text || "").length < 240
  ) {
    const prev = bucket.commands[bucket.commands.length - 1];
    prev.payload = {
      ...prev.payload,
      text: String(prev.payload?.text || "") + String(cmd.payload?.text || ""),
    };
  } else {
    // Discard stale hover-only mouse_move before clicks/keys so cursor never jumps backwards
    bucket.commands = bucket.commands.filter((c) => c.type !== "mouse_move");
    bucket.commands.push(cmd);
  }
  if (bucket.commands.length > 35) {
    bucket.commands = bucket.commands.slice(-35);
  }
  return res.json({ ok: true, id: cmd.id });
});

app.get("/api/it-tools/bridge/remote/state", async (req, res) => {
  const accessToken = extractBridgeBearerToken(req);
  const companyId = bridgeSafeStr(req.query?.companyId, 120);
  const deviceId = bridgeSafeStr(req.query?.deviceId, 96);
  const auth = await verifyBridgeCompanyOwner(accessToken, companyId);
  if (!auth.ok) return res.status(auth.status).json({ ok: false, error: auth.error });
  const bucket = getRemoteBucket(companyId, deviceId);
  return res.json({
    ok: true,
    session: bucket.session,
    frame: bucket.frame,
    capabilities: bucket.capabilities,
    results: bucket.results,
  });
});

app.get("/api/it-tools/bridge/remote/poll", async (req, res) => {
  const companyId = bridgeSafeStr(req.query?.companyId, 120);
  const deviceId = bridgeSafeStr(req.query?.deviceId, 96);
  const bridgeTokenHeader =
    typeof req.headers["x-bridge-token"] === "string"
      ? req.headers["x-bridge-token"]
      : extractBridgeBearerToken(req);
  const tokenCheck = await verifyOrRecoverBridgeDeviceToken(companyId, bridgeTokenHeader, deviceId);
  if (!tokenCheck.ok) {
    return res.status(401).json({
      ok: false,
      revoked: tokenCheck.revoked,
      error: tokenCheck.revoked ? "Token del puente revocado." : "Autorización del puente no reconocida.",
    });
  }
  const bucket = getRemoteBucket(companyId, deviceId);
  const expMs = Date.parse(bucket.session?.expires_at || "") || 0;
  const active = Boolean(bucket.session?.active) && expMs > Date.now();
  if (!active && bucket.session?.active) {
    bucket.session = { ...bucket.session, active: false };
  }
  const queued = active ? bucket.commands.splice(0, 40) : [];
  return res.json({
    ok: true,
    session: active ? bucket.session : { active: false },
    commands: queued,
  });
});

app.post("/api/it-tools/bridge/remote/frame", async (req, res) => {
  const companyId = bridgeSafeStr(req.body?.company_id, 120);
  const deviceId = bridgeSafeStr(req.body?.device_id, 96);
  const bridgeTokenHeader =
    typeof req.headers["x-bridge-token"] === "string"
      ? req.headers["x-bridge-token"]
      : extractBridgeBearerToken(req);
  const tokenCheck = await verifyOrRecoverBridgeDeviceToken(companyId, bridgeTokenHeader, deviceId);
  if (!tokenCheck.ok) {
    return res.status(401).json({
      ok: false,
      revoked: tokenCheck.revoked,
      error: tokenCheck.revoked ? "Token del puente revocado." : "Autorización del puente no reconocida.",
    });
  }
  const rawFrame = req.body?.frame;
  if (!rawFrame || typeof rawFrame.data_url !== "string" || !rawFrame.data_url.startsWith("data:image/")) {
    return res.status(400).json({ ok: false, error: "Fotograma inválido." });
  }
  if (rawFrame.data_url.length > 700000) {
    return res.status(413).json({ ok: false, error: "Fotograma excede tamaño máximo." });
  }
  const bucket = getRemoteBucket(companyId, deviceId);
  const incomingTs = Date.parse(String(rawFrame.captured_at || ""));
  const currentTs = Date.parse(String(bucket.frame?.captured_at || ""));
  if (Number.isFinite(incomingTs) && Number.isFinite(currentTs) && incomingTs < currentTs) {
    return res.json({ ok: true, stale: true });
  }
  bucket.frame = rawFrame;
  if (req.body?.capabilities && typeof req.body.capabilities === "object") {
    bucket.capabilities = req.body.capabilities;
  }
  io.to(`it-company:${companyId}`).emit("it-remote:frame", {
    device_id: deviceId,
    frame: bucket.frame,
    capabilities: bucket.capabilities,
  });
  return res.json({ ok: true });
});

app.post("/api/it-tools/bridge/remote/result", async (req, res) => {
  const companyId = bridgeSafeStr(req.body?.company_id, 120);
  const deviceId = bridgeSafeStr(req.body?.device_id, 96);
  const bridgeTokenHeader =
    typeof req.headers["x-bridge-token"] === "string"
      ? req.headers["x-bridge-token"]
      : extractBridgeBearerToken(req);
  const tokenCheck = await verifyOrRecoverBridgeDeviceToken(companyId, bridgeTokenHeader, deviceId);
  if (!tokenCheck.ok) {
    return res.status(401).json({
      ok: false,
      revoked: tokenCheck.revoked,
      error: tokenCheck.revoked ? "Token del puente revocado." : "Autorización del puente no reconocida.",
    });
  }
  const result = req.body?.result;
  if (!result || typeof result.id !== "string") {
    return res.status(400).json({ ok: false, error: "Resultado inválido." });
  }
  const bucket = getRemoteBucket(companyId, deviceId);
  bucket.results = [result, ...bucket.results.filter((r) => r.id !== result.id)].slice(0, 25);
  io.to(`it-company:${companyId}`).emit("it-remote:result", {
    device_id: deviceId,
    result,
  });
  return res.json({ ok: true });
});

setInterval(() => {
  const nowMs = Date.now();
  let changed = false;
  for (const [companyId, companyStore] of Object.entries(bridgeStoreData.companies)) {
    for (const device of Object.values(companyStore.devices)) {
      if (device.online && !computeBridgeIsOnline(device, nowMs)) {
        device.online = false;
        device.status = "Desconectado (Offline)";
        changed = true;
        io.to(`it-company:${companyId}`).emit("it-bridge:device-updated", formatBridgeDeviceForClient(device, nowMs));
      }
    }
  }
  if (changed) scheduleBridgePersist();
}, 15000);

io.on("connection", (socket) => {
  socket.on("it-bridge:join", async (payload) => {
    try {
      const companyId = bridgeSafeStr(payload?.companyId, 120);
      const accessToken = typeof payload?.accessToken === "string" ? payload.accessToken : undefined;
      const auth = await verifyBridgeCompanyOwner(accessToken, companyId);
      if (!auth.ok) {
        socket.emit("it-bridge:error", { error: auth.error });
        return;
      }
      const room = `it-company:${companyId}`;
      socket.join(room);
      const companyStore = getBridgeCompanyStore(companyId);
      const nowMs = Date.now();
      const devices = Object.values(companyStore.devices).map((d) => formatBridgeDeviceForClient(d, nowMs));
      socket.emit("it-bridge:snapshot", { companyId, devices });
    } catch {
      socket.emit("it-bridge:error", { error: "No se pudo suscribir a los equipos en tiempo real." });
    }
  });

  socket.on("it-bridge:leave", (companyId) => {
    if (bridgeIsSafeId(companyId)) {
      socket.leave(`it-company:${companyId}`);
    }
  });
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