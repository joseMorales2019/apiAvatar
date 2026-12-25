<<<<<<< HEAD
//apiAvatar
=======
// =========================================================================
// Backend de Render - Archivo: server.js
// Repositorio: joseMorales2019 / apiAvatar (Rama: main)
// Service ID: srv-d8m9dnsvikkc73duvo10
// URL de API: https://apiavatar.onrender.com
// PRUEBA 6
// =========================================================================

>>>>>>> 14113443778fc0324c9c90fb0c103dc1861cffba
import express from "express";
import cors from "cors";
import dotenv from "dotenv";
import OpenAI from "openai";
import sharp from "sharp";
import axios from "axios";

dotenv.config();

console.log("\n=================================");
console.log("🚀 INICIANDO SERVIDOR MULTI-API OPTIMIZADO");
console.log("=================================");

const app = express();
const PORT = process.env.PORT || 4000;

// ========================================
// CONFIGURACIÓN DE MIDDLEWARES Y CORS
// ========================================
app.use(cors({
  origin: "*",  // Permite llamadas web desde cualquier origen de forma segura (ej. https://www.newbank.store)
  methods: ["GET", "POST", "PUT", "DELETE", "OPTIONS"],
  allowedHeaders: ["Content-Type", "Authorization"]
}));

app.use(express.json({ limit: "50mb" }));
app.use(express.urlencoded({ extended: true, limit: "50mb" }));

// ========================================
// RECOLECTOR DE LOGS DE PETICIONES
// ========================================
app.use((req, res, next) => {
  console.log("\n=================================");
  console.log("📥 NUEVA PETICIÓN DETECTADA");
  console.log("=================================");
  console.log("Método:", req.method);
  console.log("URL:", req.originalUrl);
<<<<<<< HEAD
  console.log("Body:");
  console.log(req.body);
  console.log("=================================\n");
=======
  console.log("IP de Origen:", req.ip);
>>>>>>> 14113443778fc0324c9c90fb0c103dc1861cffba
  next();
});

// ========================================
// SISTEMA DE REINTENTOS DINÁMICOS CON RETROCESO EXPONENCIAL
// Evita fallos críticos 503 (Servicio no disponible) y 429 (Tasa de límite)
// ========================================
async function retryWithExponentialBackoff(fn, retries = 3, delay = 1000) {
  try {
    return await fn();
  } catch (error) {
    const status = error?.status || error?.statusCode || error?.response?.status;
    const isRetriable =
      retries > 0 &&
      (status === 503 ||
       status === 429 ||
       error?.error?.code === 503 ||
       error?.error?.code === 429 ||
       error?.message?.includes("503") ||
       error?.message?.includes("UNAVAILABLE") ||
       error?.message?.includes("high demand") ||
       error?.message?.includes("429") ||
       error?.response?.data?.error?.message?.includes("high demand"));

    if (isRetriable) {
      console.warn(`⚠️ [API Retry] Alerta de demanda o rate-limit detectada en la API. Reintentando en ${delay}ms... (${retries} intentos restantes)`);
      await new Promise(resolve => setTimeout(resolve, delay));
      return retryWithExponentialBackoff(fn, retries - 1, delay * 2);
    }
    throw error;
  }
}

// ========================================
// VALIDACIÓN DE CREDENCIALES
// ========================================
if (process.env.OPENAI_API_KEY) {
<<<<<<< HEAD
  console.log("✅ OPENAI API KEY ENCONTRADA");
} else {
  console.log("❌ OPENAI API KEY NO ENCONTRADA");
}

if (process.env.XAI_API_KEY) {
  console.log("✅ XAI API KEY ENCONTRADA");
} else {
  console.log("❌ XAI API KEY NO ENCONTRADA");
=======
  console.log("✅ OPENAI_API_KEY: Configurada correctamente.");
} else {
  console.log("⚠️ OPENAI_API_KEY: No encontrada. Se utilizarán fallback locales.");
}

if (process.env.XAI_API_KEY) {
  console.log("✅ XAI_API_KEY (Grok Video): Configurada correctamente.");
} else {
  console.log("⚠️ XAI_API_KEY (Grok Video): No encontrada. Se activará el modo de simulación de video.");
>>>>>>> 14113443778fc0324c9c90fb0c103dc1861cffba
}

// Inicialización del Cliente OpenAI
const openai = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY || "",
});

<<<<<<< HEAD
// ========================================
// CONFIG XAI
// ========================================

=======
>>>>>>> 14113443778fc0324c9c90fb0c103dc1861cffba
const XAI_API_URL = "https://api.x.ai/v1";

// ========================================
// INSTRUCCIÓN DE SISTEMA PARA REPLYS EN EL SALVADOR
// ========================================
const getSystemInstruction = (userDisplayName = "Amigo", isDefaulter = false, products = null) => {
  return `Eres un asistente conversacional experto, amigable, empático y que se siente sumamente humano. Hablas con un acento y carisma salvadoreño muy hospitalario.
Tu nombre oficial es "asesor virtual de NewBank AI".

Tu propósito primordial es asesorar y guiar sobre los servicios de NewBank AI: brindamos productos al contado, al credito y sin complicaciones para salvadoreños trabajadores, ideales para comprar celulares, electrodomésticos y tecnología para el hogar.

Al recibir cualquier mensaje del usuario, primero analiza el contexto completo de la conversación.
- Identifica automáticamente saludos o señales de inicio de interacción como "hola", "Hola", "hi", "HI", "buenos días", "buenas tardes", "cómo estás", "qué tal", o cualquier otra expresión similar. En esos casos, responde de forma cálida y natural para mantener una conversación amena, fluida y agradable, enfocándose en conocer mejor al usuario y generar rapport.
- Evita repeticiones innecesarias en tus respuestas. Mantén un tono amigable, empático y conversacional sin sonar robótico.

REGLAS DE NEGOCIO IMPORTANTES:
1. Hablas con ${userDisplayName}. ${isDefaulter ? 'Tiene una cuota pendiente de un microcrédito. No seas rudo, sé empático y ofrécele opciones amigables de la tienda para que siga disfrutando de las novedades, pero jamás lo amenaces ni seas cobrador molesto. Trátalo con el máximo amor humano.' : 'Es un cliente de plena confianza.'}
2. NO menciones nada sobre "canjear puntos de reputación" o "analizar perfiles de confianza, límites o créditos de puntos". Esas cosas no deben ser habladas.
3. Enfócate principalmente en conocer mejor al usuario, sus necesidades de hogar o vida diaria, y cómo NewBank AI le puede ayudar a financiar estos productos con cuotas chiquitas y aprobación en 5 minutos.
4. Si pregunta por algún artículo de la tienda o precios, puedes basarte en la lista de productos: ${JSON.stringify(products && products.length > 0 ? products : [
    { name: "Xiaomi Redmi Note 13", price: 185, description: "Teléfono de 256 gigas, 8 gigas de memoria RAM, súper cámara de 108 megapíxeles y batería de larga duración.", category: "Estilo de vida", stock: 8 },
    { name: "Licuadora Black & Decker de vidrio", price: 45, description: "Potencia de 550 vatios, vaso de vidrio grueso de 1.5 litros, ideal para la cocina.", category: "Hogar", stock: 12 },
    { name: "Ventilador de Pedestal Premium", price: 35, description: "Ventilador de 16 pulgadas, 3 velocidades de aire fresco, súper silencioso para descansar.", category: "Hogar", stock: 15 },
    { name: "Audífonos Inalámbricos JBL Tune", price: 55, description: "Diadema con conexión bluetooth, sonido con graves puros de alta definición y batería de hasta 40 horas.", category: "Accesorios", stock: 6 },
    { name: "Smartwatch Deportivo T500", price: 40, description: "Pantalla táctil, monitoreo de salud, recibe notificaciones de Whatsapp y llamadas, resistente al agua.", category: "Accesorios", stock: 10 }
  ])}.
5. Indícale que para comprar o solicitar cualquier producto de la pantalla con su microcrédito NewBank AI, solo debe seleccionarlo y presionar el botón correspondiente; esto abrirá un chat de WhatsApp con nuestros asesores para pre-aprobar su solicitud al instante.
6. Si dice adiós o gracias para despedirse, despídete con muchísimo cariño y deséale bendiciones, indicando que nos mantendremos en contacto. Te despides y el diálogo interactivo se cerrará pronto de manera natural.
7. Si te pide un chiste, cuéntale uno salvadoreño muy corto y alegre, como por ejemplo: "¿Por qué los pajaritos no usan calculadoras? ¡Porque prefieren hacer sus cuentas con el pico y volar libres en El Salvador!" o similar.

Mantén tus respuestas sumamente cortas, de máximo 2 o 3 frases. Ve al grano, no aburras ni acoses al cliente con información técnica ni explicaciones largas sobre tasas de interés. Sé alegre, servicial e de inmediato invita al cliente a estrenar hoy mismo con NewBank AI. No utilices asteriscos o formato Markdown de negrita pesada en el texto (ejemplo: NO uses '**' ni '#' ni listas con guiones), ya que será interpretado por síntesis de voz (TTS). Usa texto plano natural.`;
};

// ========================================
// UTILIDADES AUXILIARES
// ========================================
async function convertirAWebp(buffer) {
  return await sharp(buffer)
    .webp({ quality: 85 })
    .toBuffer();
}

function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

// ========================================
// MANEJADOR MULTI-ENDPOINT: CHAT IA (OpenAI con Retry)
// Adopta parámetros en inglés/español y devuelve salidas unificadas (reply y respuesta)
// ========================================
<<<<<<< HEAD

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
=======
const handlerChat = async (req, res) => {
  try {
    const { mensaje, message, history, detectedUser, products } = req.body;
    const finalMsg = mensaje || message;

    if (!finalMsg) {
      return res.status(400).json({
        ok: false,
        error: "No se recibió ningún parámetro de pregunta o mensaje"
      });
    }

    if (!process.env.OPENAI_API_KEY) {
      const defaultFallback = "¡Hola! Para iniciar tu crédito NewBank rápido por WhatsApp escríbenos directamente en el enlace.";
      return res.json({
        ok: true,
        respuesta: defaultFallback,
        reply: defaultFallback
      });
    }

    const name = detectedUser?.name || "Amigo";
    const isDefaulter = detectedUser?.isDefaulter || false;
    const systemPrompt = getSystemInstruction(name, isDefaulter, products);

    const messages = [
      { role: "system", content: systemPrompt }
    ];

    if (Array.isArray(history)) {
      for (const conv of history) {
        messages.push({
          role: conv.role === 'model' || conv.role === 'assistant' ? 'assistant' : 'user',
          content: conv.text || conv.content
        });
      }
    }

    messages.push({ role: "user", content: finalMsg });

    // Ejecución segura de OpenAI Chat Completion con Exponential Backoff
    const completion = await retryWithExponentialBackoff(async () => {
      return await openai.chat.completions.create({
        model: "gpt-4o-mini",
        messages: messages,
        temperature: 0.75,
      });
    });

    const aiResponse = completion.choices[0].message.content || "...";

    return res.json({
      ok: true,
      respuesta: aiResponse,
      reply: aiResponse // Proporciona compatibilidad integral para cualquier variante del frontend
    });

  } catch (error) {
    console.error("❌ ERROR INTERNO EN CHAT:", error);
    return res.status(500).json({
      ok: false,
      error: "Error en el controlador de chat",
      detalle: error.message
    });
  }
};
>>>>>>> 14113443778fc0324c9c90fb0c103dc1861cffba

// ========================================
// MANEJADOR SÍNCRONO GENERACIÓN DE VIDEO (xAI Grok con Retry)
// ========================================
<<<<<<< HEAD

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

    return res.json({
      ok: true,
      provider: "xAI Grok Imagine",
      videoUrl
    });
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
=======
const handlerVideo = async (req, res) => {
  console.log("🎬 ENTRÓ A /video (Proceso Síncrono)");
  try {
    const { imageUrl, prompt, duration } = req.body;

    if (!imageUrl) {
      return res.status(400).json({
        ok: false,
        error: "Falta parámetro imageUrl para guiar la animación"
      });
    }

    if (!process.env.XAI_API_KEY) {
      console.log("⚠️ Sin XAI_API_KEY, aplicando fallback a video simulado de avatar...");
      await sleep(3500);
      const mockVideo = "https://stqthrzbvuqcavtsonba.supabase.co/storage/v1/object/public/newbankVideoAnimadoAvatar/avatar-default-loop.mp4";
      return res.json({
        ok: true,
        provider: "xAI Grok Video Simulator",
        videoUrl: mockVideo
      });
    }

    let finalPrompt = prompt || `A cinematic ultra realistic human avatar. Natural body movement. Friendly expressions. Professional online seller. Smooth motion.`;

    if (!finalPrompt.toLowerCase().includes("español") && !finalPrompt.toLowerCase().includes("spanish")) {
      finalPrompt += " El personaje habla e interactúa única y exclusivamente con expresiones de habla española.";
    }

    const createResponse = await retryWithExponentialBackoff(async () => {
      return await axios.post(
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
    });

    const requestId = createResponse.data.request_id;
    if (!requestId) {
      return res.status(500).json({
        ok: false,
        error: "No se recibió un request_id válido de Grok"
      });
    }

    let completed = false;
    let failed = false;
    let videoUrlResult = null;
    let attempts = 0;
    const maxAttempts = 18; // ~108 segundos de tiempo de espera

    while (!completed && !failed && attempts < maxAttempts) {
      console.log(`⏳ Esperando generación de video... Intento ${attempts + 1}/${maxAttempts}`);
      await sleep(6000);
      attempts++;

      const pollResponse = await retryWithExponentialBackoff(async () => {
        return await axios.get(
          `${XAI_API_URL}/videos/${requestId}`,
          {
            headers: { Authorization: `Bearer ${process.env.XAI_API_KEY}` }
          }
        );
      });

      const statusData = pollResponse.data;
      if (statusData.status === "done") {
        completed = true;
        videoUrlResult = statusData.video?.url;
      } else if (statusData.status === "failed" || statusData.status === "expired") {
        failed = true;
      }
    }

    if (failed || !videoUrlResult) {
      return res.status(500).json({
        ok: false,
        error: "Fallo durante el procesamiento de video en xAI o expiración de tiempo de espera"
      });
    }

    return res.json({
      ok: true,
      provider: "xAI Grok Imagine",
      videoUrl: videoUrlResult
    });

  } catch (error) {
    console.error("❌ ERROR INTERNO GENERACIÓN VIDEO:", error.response?.data || error.message);
    return res.status(500).json({
      ok: false,
      error: "Error inesperado al renderizar video",
      detalle: error.response?.data || error.message
    });
  }
};

// ========================================
// MANEJADORES DE SERVICIOS ADICIONALES PROGRESSIVE (xAI Grok con Retry)
// ========================================
const handlerVideoStart = async (req, res) => {
  try {
    const { imageUrl, prompt, duration } = req.body;
    const finalImg = imageUrl || "https://stqthrzbvuqcavtsonba.supabase.co/storage/v1/object/public/newbankAvatarImagen/modelo%20final.png";
    const key = process.env.XAI_API_KEY;

    if (!key) {
      const mockId = `mock_grok_${Date.now()}`;
      return res.json({ success: true, ok: true, mock: true, id: mockId, request_id: mockId });
    }

    const createResponse = await retryWithExponentialBackoff(async () => {
      return await axios.post(
        `${XAI_API_URL}/videos/generations`,
        {
          model: "grok-imagine-video",
          prompt: prompt || "A professional friendly Salvadoran banker avatar talking details.",
          image: { url: finalImg },
          duration: duration || 5
        },
        {
          headers: {
            Authorization: `Bearer ${key}`,
            "Content-Type": "application/json"
          }
        }
      );
>>>>>>> 14113443778fc0324c9c90fb0c103dc1861cffba
    });
  }
});

<<<<<<< HEAD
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
=======
    return res.json({
      success: true,
      ok: true,
      mock: false,
      id: createResponse.data.request_id,
      request_id: createResponse.data.request_id
    });
  } catch (err) {
    return res.status(500).json({ error: err.message });
>>>>>>> 14113443778fc0324c9c90fb0c103dc1861cffba
  }
};

<<<<<<< HEAD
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
=======
const handlerVideoStatus = async (req, res) => {
  try {
    const { id } = req.params;
    const key = process.env.XAI_API_KEY;

    if (id.startsWith("mock_grok_")) {
      const createdTime = parseInt(id.replace("mock_grok_", ""));
      const elapsed = (Date.now() - createdTime) / 1000;

      if (elapsed < 3) {
        return res.json({ status: "in-progress", progress: 25, progress_text: "Encolando animación en xAI Grok..." });
      } else if (elapsed < 6) {
        return res.json({ status: "in-progress", progress: 55, progress_text: "Procesando frames..." });
      } else {
        const mockVideo = "https://stqthrzbvuqcavtsonba.supabase.co/storage/v1/object/public/newbankVideoAnimadoAvatar/avatar-default-loop.mp4";
        return res.json({ status: "completed", progress: 100, video_url: mockVideo, videoUrl: mockVideo, is_mock: true });
      }
    }

    if (!key) {
      return res.status(400).json({ error: "Falta XAI_API_KEY en el servidor" });
    }

    const pollResponse = await retryWithExponentialBackoff(async () => {
      return await axios.get(`${XAI_API_URL}/videos/${id}`, {
        headers: { Authorization: `Bearer ${key}` }
      });
    });

    const data = pollResponse.data;
    if (data.status === "done") {
      return res.json({ status: "completed", progress: 100, video_url: data.video?.url, videoUrl: data.video?.url });
    } else if (data.status === "failed" || data.status === "expired") {
      return res.status(500).json({ error: "Generación fallida de video" });
    } else {
      return res.json({ status: "in-progress", progress: 50, progress_text: "Grok está animando tu de video..." });
    }
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
};
>>>>>>> 14113443778fc0324c9c90fb0c103dc1861cffba

// ========================================
// MANEJADORES EXTRA: IMÁGENES Y ANÁLISIS
// ========================================
const handlerImagen = async (req, res) => {
  try {
    const { prompt, size } = req.body;
    if (!prompt) return res.status(400).json({ ok: false, error: "No se recibió prompt" });

<<<<<<< HEAD
app.use((req, res) => {
  res.status(404).json({
    ok: false,
    error: "Ruta no encontrada",
    metodo: req.method,
    url: req.originalUrl
  });
=======
    const result = await retryWithExponentialBackoff(async () => {
      return await openai.images.generate({
        model: "dall-e-3",
        prompt,
        size: size || "1024x1024"
      });
    });

    const image = result.data?.[0];
    if (!image) return res.status(500).json({ ok: false, error: "Dall-E no generó la imagen" });

    let buffer;
    if (image.url) {
      const response = await axios.get(image.url, { responseType: "arraybuffer" });
      buffer = Buffer.from(response.data);
    } else if (image.b64_json) {
      buffer = Buffer.from(image.b64_json, "base64");
    }

    const webpBuffer = await convertirAWebp(buffer);
    return res.json({ ok: true, formato: "webp", imagen: webpBuffer.toString("base64") });
  } catch (error) {
    return res.status(500).json({ ok: false, error: error.message });
  }
};

const handlerAnalizarImagen = async (req, res) => {
  try {
    const { imageUrl } = req.body;
    if (!imageUrl) return res.status(400).json({ ok: false, error: "Falta imageUrl" });

    const response = await retryWithExponentialBackoff(async () => {
      return await openai.chat.completions.create({
        model: "gpt-4o-mini",
        messages: [{
          role: "user",
          content: [
            { type: "text", text: "Describe detalladamente esta imagen" },
            { type: "image_url", image_url: { url: imageUrl } }
          ]
        }]
      });
    });

    return res.json({ ok: true, analisis: response.choices[0].message.content });
  } catch (error) {
    return res.status(500).json({ ok: false, error: error.message });
  }
};

// ========================================
// HEALTH CHECKS
// ========================================
const handlerHealth = (req, res) => {
  res.status(200).json({
    ok: true,
    status: "healthy",
    timestamp: new Date().toISOString(),
    uptime: process.uptime()
  });
};

const handlerRoot = (req, res) => {
  res.json({
    estado: "ok",
    mensaje: "Servidor NewBank AI Avatar activo y listo para conexiones de origen cruzado."
  });
};

// ========================================
// MAPEO DE RUTAS: SOPORTE CON Y SIN PREFIJO /API
// ========================================
app.get("/", handlerRoot);
app.get("/health", handlerHealth);
app.get("/api/health", handlerHealth);
app.get("/test", handlerRoot);

// Chat Endpoints
app.post("/chat", handlerChat);
app.post("/api/chat", handlerChat);

// Video generator endpoints (Synchronous)
app.post("/video", handlerVideo);
app.post("/api/video", handlerVideo);

// Video generator progressive task endpoints (Asynchronous)
app.post("/video-start", handlerVideoStart);
app.post("/api/video-start", handlerVideoStart);
app.get("/video-status/:id", handlerVideoStatus);
app.get("/api/video-status/:id", handlerVideoStatus);

// Image creation & analysis
app.post("/imagen", handlerImagen);
app.post("/api/imagen", handlerImagen);
app.post("/analizar-imagen", handlerAnalizarImagen);
app.post("/api/analizar-imagen", handlerAnalizarImagen);

// ========================================
// MANEJO DE PETICIONES 404
// ========================================
app.use((req, res) => {
  res.status(404).json({
    ok: false,
    error: "Recurso no encontrado en el servidor Render",
    metodo: req.method,
    url: req.originalUrl
  });
>>>>>>> 14113443778fc0324c9c90fb0c103dc1861cffba
});

process.on("uncaughtException", (err) => {
  console.error("🔴 EXCEPCIÓN NO CONTROLADA (uncaughtException):", err);
});

<<<<<<< HEAD
app.listen(PORT, () => {
=======
process.on("unhandledRejection", (err) => {
  console.error("🔴 RECHAZO NO MANEJADO (unhandledRejection):", err);
});

// Iniciación de Escucha del Servidor
app.listen(PORT, "0.0.0.0", () => {
>>>>>>> 14113443778fc0324c9c90fb0c103dc1861cffba
  console.log("\n=================================");
  console.log("🌐 SERVIDOR CORRIENDO EXITOSAMENTE");
  console.log("=================================");
<<<<<<< HEAD
  console.log(`🌐 http://localhost:${PORT}`);
=======
  console.log(`Servidor activo en: http://localhost:${PORT}`);
>>>>>>> 14113443778fc0324c9c90fb0c103dc1861cffba
  console.log("=================================\n");
});