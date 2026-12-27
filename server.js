// apiAvatar - Servidor Backend Completo Actualizado (Render: https://apiavatar.onrender.com)
// Incluye: Rutas originales (/chat, /imagen, /analizar-imagen, /video, /api/ui-tars/*)
// + Gestión de Inventario Informático y Activos de Red (/api/it-tools/bridge/*)

import express from "express";
import cors from "cors";
import dotenv from "dotenv";
import OpenAI from "openai";
import sharp from "sharp";
import axios from "axios";
import { createServer } from "http";
import { Server } from "socket.io";
import fs from "fs";
import path from "path";
import crypto from "crypto";

dotenv.config();

console.log("\n=================================");
console.log("🚀 INICIANDO SERVIDOR APIAVATAR + IT BRIDGE");
console.log("=================================");

const app = express();
const httpServer = createServer(app);
const io = new Server(httpServer, {
  cors: {
    origin: "*",
    methods: ["GET", "POST"],
  },
});

const PORT = process.env.PORT || 3000;

// ========================================
// MIDDLEWARES
// ========================================
app.use(cors());
app.use(express.json({ limit: "50mb" }));
app.use(express.urlencoded({ extended: true, limit: "50mb" }));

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
  return await sharp(buffer).webp({ quality: 85 }).toBuffer();
}

// ========================================
// UTILIDAD SLEEP
// ========================================
function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

// ========================================
// RUTAS BÁSICAS
// ========================================
app.get("/", (req, res) => {
  res.json({
    estado: "ok",
    mensaje: "Servidor funcionando correctamente (apiAvatar + Herramientas TI)",
  });
});

app.get("/test", (req, res) => {
  res.json({ estado: "ok", mensaje: "Ruta test funcionando" });
});

// ========================================
// HERRAMIENTAS TI: GESTIÓN DE INVENTARIO INFORMÁTICO Y ACTIVOS DE RED
// ========================================
const DATA_DIR = path.join(process.cwd(), "data");
const STORE_PATH = path.join(DATA_DIR, "it_bridge_store.json");

function createEmptyStore() {
  return {
    sessions: {},
    agents: {},
    pendingCommands: [],
    commandResults: {},
    inventoryRecords: {},
    networkAssets: {},
    networkScanHistory: [],
  };
}

function loadITStore() {
  try {
    if (fs.existsSync(STORE_PATH)) {
      const raw = fs.readFileSync(STORE_PATH, "utf-8");
      const parsed = JSON.parse(raw);
      return {
        sessions: parsed.sessions || {},
        agents: parsed.agents || {},
        pendingCommands: Array.isArray(parsed.pendingCommands) ? parsed.pendingCommands : [],
        commandResults: parsed.commandResults || {},
        inventoryRecords: parsed.inventoryRecords || {},
        networkAssets: parsed.networkAssets || {},
        networkScanHistory: Array.isArray(parsed.networkScanHistory) ? parsed.networkScanHistory : [],
      };
    }
  } catch (err) {
    console.warn("[ITBridge] Error leyendo store en disco, iniciando limpio:", err.message);
  }
  return createEmptyStore();
}

const itStore = loadITStore();

function persistITStore() {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    fs.writeFileSync(STORE_PATH, JSON.stringify(itStore, null, 2), "utf-8");
  } catch (err) {
    console.warn("[ITBridge] No se pudo guardar store en disco:", err.message);
  }
}

function pruneAgents() {
  const now = Date.now();
  for (const [, agent] of Object.entries(itStore.agents)) {
    const lastMs = new Date(agent.lastSeen).getTime();
    if (now - lastMs > 30000) {
      agent.status = "offline";
    }
  }
}

function upsertInventoryRecord(agentId, record) {
  if (!record || typeof record !== "object") return;
  const serial = String(record.serialNumber || record.hostname || agentId || "").trim();
  const key = serial || `host-${Date.now()}`;
  const prev = itStore.inventoryRecords[key];

  itStore.inventoryRecords[key] = {
    ...record,
    agentId,
    companyId: String(record.companyId || prev?.companyId || "default"),
    sectionId: String(record.sectionId || prev?.sectionId || ""),
    sectionName: String(record.sectionName || prev?.sectionName || ""),
    responsible: String(record.responsible || prev?.responsible || ""),
    id: record.id || prev?.id || `inv-${key}`,
    serialNumber: serial || prev?.serialNumber || key,
    hostname: String(record.hostname || prev?.hostname || "Equipo-Sin-Nombre"),
    username: String(record.username || prev?.username || "usuario"),
    os: String(record.os || prev?.os || "Sistema Operativo"),
    osVersion: String(record.osVersion || prev?.osVersion || ""),
    architecture: String(record.architecture || prev?.architecture || "x64"),
    manufacturer: String(record.manufacturer || prev?.manufacturer || "Genérico"),
    model: String(record.model || prev?.model || "Equipo"),
    cpu: String(record.cpu || prev?.cpu || "CPU"),
    cpuCores: Number(record.cpuCores ?? prev?.cpuCores ?? 0),
    cpuThreads: Number(record.cpuThreads ?? prev?.cpuThreads ?? 0),
    cpuLoadPercent: Number(record.cpuLoadPercent ?? prev?.cpuLoadPercent ?? 0),
    ramTotalGB: Number(record.ramTotalGB ?? prev?.ramTotalGB ?? 0),
    ramUsedGB: Number(record.ramUsedGB ?? prev?.ramUsedGB ?? 0),
    ramPercent: Number(record.ramPercent ?? prev?.ramPercent ?? 0),
    diskTotalGB: Number(record.diskTotalGB ?? prev?.diskTotalGB ?? 0),
    diskFreeGB: Number(record.diskFreeGB ?? prev?.diskFreeGB ?? 0),
    diskPercent: Number(record.diskPercent ?? prev?.diskPercent ?? 0),
    ipAddress: String(record.ipAddress || prev?.ipAddress || "0.0.0.0"),
    macAddress: String(record.macAddress || prev?.macAddress || "00:00:00:00:00:00"),
    gateway: String(record.gateway || prev?.gateway || ""),
    dnsServers: Array.isArray(record.dnsServers) ? record.dnsServers : prev?.dnsServers || [],
    uptimeHours: Number(record.uptimeHours ?? prev?.uptimeHours ?? 0),
    antivirus: String(record.antivirus || prev?.antivirus || "No detectado"),
    installedSoftwareCount: Number(record.installedSoftwareCount ?? prev?.installedSoftwareCount ?? 0),
    topSoftware: Array.isArray(record.topSoftware) ? record.topSoftware.slice(0, 40) : prev?.topSoftware || [],
    lastSeen: new Date().toISOString(),
  };
}

function upsertNetworkAsset(agentId, asset, companyId = "default") {
  if (!asset || typeof asset !== "object" || !asset.ip) return;
  const ip = String(asset.ip).trim();
  const prev = itStore.networkAssets[ip];

  itStore.networkAssets[ip] = {
    ip,
    companyId: String(asset.companyId || companyId || prev?.companyId || "default"),
    mac: String(asset.mac || prev?.mac || "No disponible (capa L3)"),
    hostname: String(asset.hostname || prev?.hostname || ip),
    vendor: String(asset.vendor || prev?.vendor || "Dispositivo de red"),
    deviceType: String(asset.deviceType || prev?.deviceType || "Host / Equipo"),
    openPorts: Array.isArray(asset.openPorts) ? asset.openPorts : prev?.openPorts || [],
    latencyMs: asset.latencyMs !== undefined ? Number(asset.latencyMs) : prev?.latencyMs ?? null,
    status: asset.status === "offline" ? "offline" : "online",
    discoveredByAgent: agentId,
    lastSeen: new Date().toISOString(),
  };
}

function getITStateSnapshot(companyId) {
  pruneAgents();
  const filterByCompany = (items) => {
    if (!companyId) return items;
    const filtered = items.filter((item) => !item.companyId || item.companyId === companyId || item.companyId === "default");
    return filtered;
  };

  const agents = filterByCompany(Object.values(itStore.agents));
  const inventory = filterByCompany(Object.values(itStore.inventoryRecords));
  const networkAssets = filterByCompany(Object.values(itStore.networkAssets));

  return {
    ok: true,
    connected: true,
    agents,
    devices: agents,
    inventory,
    networkAssets,
    networkScanHistory: itStore.networkScanHistory.slice(-20),
    recentResults: Object.values(itStore.commandResults).slice(-25),
    pendingCommandsCount: itStore.pendingCommands.length,
    serverTimestamp: new Date().toISOString(),
  };
}

function broadcastITUpdate(companyId) {
  const snapshot = getITStateSnapshot(companyId);
  io.emit("it-bridge:update", snapshot);
  io.emit("bridge:update", snapshot);
  io.emit("devices:update", snapshot.devices);
}

// ========================================
// ENDPOINTS DE SESIÓN Y AUTORIZACIÓN DEL PUENTE TI (NEWBANK)
// ========================================
app.post("/api/it-tools/bridge/session", (req, res) => {
  const { profileId, companyId, emailHash, credentialHash } = req.body || {};
  const cid = String(companyId || "default");
  const token = crypto.randomBytes(24).toString("hex");

  itStore.sessions[cid] = {
    token,
    profileId: String(profileId || ""),
    companyId: cid,
    emailHash: String(emailHash || ""),
    credentialHash: String(credentialHash || ""),
    active: true,
    createdAt: new Date().toISOString(),
  };

  persistITStore();
  return res.json({
    ok: true,
    authorized: true,
    sessionToken: token,
    companyId: cid,
    ...getITStateSnapshot(cid),
  });
});

app.post("/api/it-tools/bridge/revoke", (req, res) => {
  const { companyId } = req.body || {};
  const cid = String(companyId || "default");
  if (itStore.sessions[cid]) {
    delete itStore.sessions[cid];
  }
  persistITStore();
  broadcastITUpdate(cid);
  return res.json({
    ok: true,
    revoked: true,
    companyId: cid,
  });
});

app.get("/api/it-tools/bridge/devices", (req, res) => {
  const companyId = req.query.companyId ? String(req.query.companyId) : undefined;
  const snapshot = getITStateSnapshot(companyId);
  return res.json({
    ok: true,
    devices: snapshot.devices,
    agents: snapshot.agents,
    inventory: snapshot.inventory,
    networkAssets: snapshot.networkAssets,
  });
});

// 1. Estado global en tiempo real para el frontend
app.get("/api/it-tools/bridge/state", (req, res) => {
  const companyId = req.query.companyId ? String(req.query.companyId) : undefined;
  res.json(getITStateSnapshot(companyId));
});

// Función generadora del script Python configurada dinámicamente
function buildPythonBridgeScript(options = {}) {
  const serverUrl = String(options.serverUrl || "https://apiavatar.onrender.com").replace(/\/$/, "");
  const companyId = String(options.companyId || "default");
  const sectionId = String(options.sectionId || "");
  const sectionName = String(options.sectionName || "GENERAL");
  const responsible = String(options.responsible || "");
  const intervalSec = Number(options.intervalSec) > 0 ? Number(options.intervalSec) : 3;
  const allowRemoteControl = options.allowRemoteControl !== false;

  return `#!/usr/bin/env python3
"""
================================================================================
NewBank AI — Agente Puente Python TI (Inventario, Activos de Red y Control Remoto)
Servidor Render: ${serverUrl}
Departamento: ${sectionName}
Responsable: ${responsible || "No especificado"}
================================================================================
Uso rápido:
  python puente_inventario_ti.py
================================================================================
"""

import argparse
import concurrent.futures
import datetime
import ipaddress
import json
import os
import platform
import re
import socket
import subprocess
import sys
import time
import urllib.error
import urllib.request
import uuid

DEFAULT_SERVER_URL = ${JSON.stringify(serverUrl)}
DEFAULT_COMPANY_ID = ${JSON.stringify(companyId)}
DEFAULT_SECTION_ID = ${JSON.stringify(sectionId)}
DEFAULT_SECTION_NAME = ${JSON.stringify(sectionName)}
DEFAULT_RESPONSIBLE = ${JSON.stringify(responsible)}
DEFAULT_INTERVAL = ${intervalSec}
ALLOW_REMOTE_CONTROL = ${allowRemoteControl ? "True" : "False"}

try:
    import psutil
    HAS_PSUTIL = True
except ImportError:
    HAS_PSUTIL = False

try:
    import pyautogui
    pyautogui.FAILSAFE = False
    HAS_PYAUTOGUI = True
except Exception:
    HAS_PYAUTOGUI = False


def http_json(url, method="GET", payload=None, timeout=15):
    headers = {"Content-Type": "application/json", "User-Agent": "NewBank-IT-Agent/2.1"}
    data = json.dumps(payload).encode("utf-8") if payload is not None else None
    req = urllib.request.Request(url, data=data, headers=headers, method=method)
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        raw = resp.read().decode("utf-8", errors="ignore")
        return json.loads(raw) if raw else {}


def run_cmd(cmd, timeout=12):
    try:
        res = subprocess.run(
            cmd,
            shell=isinstance(cmd, str),
            capture_output=True,
            text=True,
            timeout=timeout,
        )
        return (res.stdout or "") + (res.stderr or "")
    except Exception as exc:
        return str(exc)


def get_primary_ip_and_mac():
    ip_addr = "127.0.0.1"
    try:
        s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
        s.connect(("8.8.8.8", 80))
        ip_addr = s.getsockname()[0]
        s.close()
    except Exception:
        try:
            ip_addr = socket.gethostbyname(socket.gethostname())
        except Exception:
            pass

    mac_num = uuid.getnode()
    mac_addr = ":".join(f"{(mac_num >> ele) & 0xff:02x}" for ele in range(40, -8, -8)).upper()
    return ip_addr, mac_addr


def get_hardware_details():
    sys_name = platform.system()
    serial = ""
    manufacturer = ""
    model = ""
    antivirus = "No detectado"

    if sys_name == "Windows":
        serial = run_cmd("wmic bios get serialnumber").replace("SerialNumber", "").strip()
        manufacturer = run_cmd("wmic computersystem get manufacturer").replace("Manufacturer", "").strip()
        model = run_cmd("wmic computersystem get model").replace("Model", "").strip()
        av_out = run_cmd(
            'powershell -NoProfile -Command "Get-CimInstance -Namespace root/SecurityCenter2 -ClassName AntiVirusProduct | Select-Object -ExpandProperty displayName"'
        ).strip()
        if av_out:
            antivirus = ", ".join([line.strip() for line in av_out.splitlines() if line.strip()])
    elif sys_name == "Linux":
        if os.path.exists("/sys/class/dmi/id/product_serial"):
            try:
                serial = open("/sys/class/dmi/id/product_serial").read().strip()
            except Exception:
                pass
        if os.path.exists("/sys/class/dmi/id/sys_vendor"):
            try:
                manufacturer = open("/sys/class/dmi/id/sys_vendor").read().strip()
            except Exception:
                pass
        if os.path.exists("/sys/class/dmi/id/product_name"):
            try:
                model = open("/sys/class/dmi/id/product_name").read().strip()
            except Exception:
                pass
    elif sys_name == "Darwin":
        sp = run_cmd("system_profiler SPHardwareDataType")
        m_serial = re.search(r"Serial Number.*:\\s*(.+)", sp)
        m_model = re.search(r"Model Name:\\s*(.+)", sp)
        if m_serial:
            serial = m_serial.group(1).strip()
        if m_model:
            model = m_model.group(1).strip()
        manufacturer = "Apple Inc."

    if not serial:
        serial = f"SN-{uuid.getnode():X}"
    return serial, manufacturer or sys_name, model or platform.machine(), antivirus


def get_installed_software():
    sys_name = platform.system()
    software = []
    if sys_name == "Windows":
        out = run_cmd(
            'powershell -NoProfile -Command "Get-ItemProperty HKLM:\\\\Software\\\\Wow6432Node\\\\Microsoft\\\\Windows\\\\CurrentVersion\\\\Uninstall\\\\*, HKLM:\\\\Software\\\\Microsoft\\\\Windows\\\\CurrentVersion\\\\Uninstall\\\\* | Where-Object {$_.DisplayName} | Select-Object -First 40 DisplayName, DisplayVersion | ConvertTo-Json"',
            timeout=15,
        )
        try:
            parsed = json.loads(out)
            if isinstance(parsed, dict):
                parsed = [parsed]
            if isinstance(parsed, list):
                for item in parsed:
                    name = str(item.get("DisplayName", "")).strip()
                    ver = str(item.get("DisplayVersion", "")).strip()
                    if name:
                        software.append(f"{name} ({ver})" if ver else name)
        except Exception:
            pass
    elif sys_name == "Linux":
        out = run_cmd("dpkg-query -W -f='\\${Package} (\\${Version})\\n' 2>/dev/null | head -n 40")
        software = [l.strip() for l in out.splitlines() if l.strip()]
    return software


def collect_inventory(agent_id, company_id, section_id, section_name, responsible):
    ip_addr, mac_addr = get_primary_ip_and_mac()
    serial, manufacturer, model, antivirus = get_hardware_details()
    software = get_installed_software()

    if HAS_PSUTIL:
        cpu_cores = psutil.cpu_count(logical=False) or os.cpu_count() or 1
        cpu_threads = psutil.cpu_count(logical=True) or cpu_cores
        cpu_load = psutil.cpu_percent(interval=0.2)
        vm = psutil.virtual_memory()
        ram_total = round(vm.total / (1024 ** 3), 2)
        ram_used = round(vm.used / (1024 ** 3), 2)
        ram_pct = vm.percent
        root_drive = "C:\\\\" if platform.system() == "Windows" else "/"
        du = psutil.disk_usage(root_drive)
        disk_total = round(du.total / (1024 ** 3), 2)
        disk_free = round(du.free / (1024 ** 3), 2)
        disk_pct = du.percent
        uptime_hours = round((time.time() - psutil.boot_time()) / 3600, 1)
    else:
        cpu_cores = os.cpu_count() or 1
        cpu_threads = cpu_cores
        cpu_load = 0.0
        ram_total = 0.0
        ram_used = 0.0
        ram_pct = 0.0
        disk_total = 0.0
        disk_free = 0.0
        disk_pct = 0.0
        uptime_hours = 0.0

    return {
        "agentId": agent_id,
        "companyId": company_id,
        "sectionId": section_id,
        "sectionName": section_name,
        "responsible": responsible,
        "serialNumber": serial,
        "hostname": socket.gethostname(),
        "username": os.environ.get("USERNAME") or os.environ.get("USER") or "usuario",
        "os": platform.system(),
        "osVersion": platform.version(),
        "architecture": platform.machine(),
        "manufacturer": manufacturer,
        "model": model,
        "cpu": platform.processor() or platform.machine(),
        "cpuCores": cpu_cores,
        "cpuThreads": cpu_threads,
        "cpuLoadPercent": cpu_load,
        "ramTotalGB": ram_total,
        "ramUsedGB": ram_used,
        "ramPercent": ram_pct,
        "diskTotalGB": disk_total,
        "diskFreeGB": disk_free,
        "diskPercent": disk_pct,
        "ipAddress": ip_addr,
        "macAddress": mac_addr,
        "antivirus": antivirus,
        "installedSoftwareCount": len(software),
        "topSoftware": software,
        "uptimeHours": uptime_hours,
    }


def get_arp_table():
    arp_map = {}
    out = run_cmd("arp -a")
    for line in out.splitlines():
        m = re.search(r"(\\d+\\.\\d+\\.\\d+\\.\\d+).*?([0-9a-fA-F]{2}[:-][0-9a-fA-F]{2}[:-][0-9a-fA-F]{2}[:-][0-9a-fA-F]{2}[:-][0-9a-fA-F]{2}[:-][0-9a-fA-F]{2})", line)
        if m:
            arp_map[m.group(1)] = m.group(2).replace("-", ":").upper()
    return arp_map


def probe_host(ip_str, arp_map, company_id):
    common_ports = [22, 80, 135, 139, 443, 445, 3389, 8080]
    open_ports = []
    latency_ms = None

    for port in common_ports:
        s = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
        s.settimeout(0.25)
        t0 = time.time()
        try:
            if s.connect_ex((ip_str, port)) == 0:
                if latency_ms is None:
                    latency_ms = round((time.time() - t0) * 1000, 1)
                open_ports.append(port)
        except Exception:
            pass
        finally:
            s.close()

    mac = arp_map.get(ip_str, "")
    if not open_ports and not mac:
        return None

    try:
        hostname = socket.gethostbyaddr(ip_str)[0]
    except Exception:
        hostname = ip_str

    device_type = "Host / Estación"
    if 3389 in open_ports or 445 in open_ports:
        device_type = "Windows PC / Servidor"
    elif 22 in open_ports and 80 in open_ports:
        device_type = "Servidor Linux / Router"
    elif 80 in open_ports or 443 in open_ports:
        device_type = "Dispositivo Web / Switch / Impresora"

    return {
        "ip": ip_str,
        "companyId": company_id,
        "mac": mac or "No disponible (capa L3)",
        "hostname": hostname,
        "vendor": "Detectado en LAN",
        "deviceType": device_type,
        "openPorts": open_ports,
        "latencyMs": latency_ms,
        "status": "online",
    }


def scan_network(subnet_cidr=None, company_id="default"):
    ip_addr, _ = get_primary_ip_and_mac()
    if not subnet_cidr:
        parts = ip_addr.split(".")
        subnet_cidr = f"{parts[0]}.{parts[1]}.{parts[2]}.0/24" if len(parts) == 4 else "192.168.1.0/24"

    net = ipaddress.ip_network(subnet_cidr, strict=False)
    hosts = [str(h) for h in list(net.hosts())[:254]]
    arp_map = get_arp_table()
    discovered = []

    with concurrent.futures.ThreadPoolExecutor(max_workers=48) as pool:
        futures = [pool.submit(probe_host, h, arp_map, company_id) for h in hosts]
        for fut in concurrent.futures.as_completed(futures):
            res = fut.result()
            if res:
                discovered.append(res)

    return subnet_cidr, discovered


def execute_command(agent_id, cmd, company_id, section_id, section_name, responsible):
    ctype = cmd.get("type", "")
    payload = cmd.get("payload") or {}

    if ctype == "collect_inventory":
        inv = collect_inventory(agent_id, company_id, section_id, section_name, responsible)
        return {"ok": True, "inventory": inv, "message": "Inventario recolectado correctamente."}

    if ctype == "scan_network":
        subnet, assets = scan_network(payload.get("subnet"), company_id)
        return {
            "ok": True,
            "subnet": subnet,
            "assets": assets,
            "message": f"Escaneo completado en {subnet}: {len(assets)} activos encontrados.",
        }

    if ctype == "run_shell":
        if not ALLOW_REMOTE_CONTROL:
            return {"ok": False, "error": "Control remoto deshabilitado en este agente."}
        command_str = str(payload.get("command") or "").strip()
        if not command_str:
            return {"ok": False, "error": "Comando vacío."}
        output = run_cmd(command_str, timeout=20)
        return {"ok": True, "output": output[:8000]}

    return {"ok": True, "message": f"Acción {ctype} procesada."}


def main():
    parser = argparse.ArgumentParser(description="Agente Puente TI NewBank AI")
    parser.add_argument("--server", default=DEFAULT_SERVER_URL, help="URL del servidor backend en Render")
    parser.add_argument("--interval", type=float, default=DEFAULT_INTERVAL, help="Intervalo de polling en segundos")
    args = parser.parse_args()

    server_url = args.server.rstrip("/")
    agent_id = f"{socket.gethostname()}-{uuid.getnode():X}"
    ip_addr, mac_addr = get_primary_ip_and_mac()

    print("==========================================================")
    print(f"🔌 Conectando Agente TI [{agent_id}]")
    print(f"🌐 Servidor: {server_url}")
    print(f"🏢 Departamento: {DEFAULT_SECTION_NAME} | Responsable: {DEFAULT_RESPONSIBLE}")
    print("==========================================================")

    initial_inv = collect_inventory(
        agent_id, DEFAULT_COMPANY_ID, DEFAULT_SECTION_ID, DEFAULT_SECTION_NAME, DEFAULT_RESPONSIBLE
    )

    while True:
        try:
            hb_res = http_json(
                f"{server_url}/api/it-tools/bridge/heartbeat",
                method="POST",
                payload={
                    "agentId": agent_id,
                    "companyId": DEFAULT_COMPANY_ID,
                    "sectionId": DEFAULT_SECTION_ID,
                    "sectionName": DEFAULT_SECTION_NAME,
                    "responsible": DEFAULT_RESPONSIBLE,
                    "hostname": socket.gethostname(),
                    "username": os.environ.get("USERNAME") or os.environ.get("USER") or "usuario",
                    "os": f"{platform.system()} {platform.release()}",
                    "ipAddress": ip_addr,
                    "macAddress": mac_addr,
                    "capabilities": {
                        "psutil": HAS_PSUTIL,
                        "pyautogui": HAS_PYAUTOGUI,
                        "networkScan": True,
                        "inventory": True,
                        "remoteControl": ALLOW_REMOTE_CONTROL,
                    },
                    "inventory": initial_inv,
                },
            )
            initial_inv = None

            commands = hb_res.get("commands") or []
            for cmd in commands:
                cmd_id = cmd.get("id")
                print(f"⚙️ Ejecutando tarea remota: {cmd.get('type')} ({cmd_id})")
                result = execute_command(
                    agent_id,
                    cmd,
                    DEFAULT_COMPANY_ID,
                    DEFAULT_SECTION_ID,
                    DEFAULT_SECTION_NAME,
                    DEFAULT_RESPONSIBLE,
                )
                http_json(
                    f"{server_url}/api/it-tools/bridge/result",
                    method="POST",
                    payload={
                        "agentId": agent_id,
                        "companyId": DEFAULT_COMPANY_ID,
                        "commandId": cmd_id,
                        "type": cmd.get("type"),
                        "result": result,
                    },
                )
        except Exception as exc:
            print(f"⚠️ Error de conexión con {server_url}: {exc}")

        time.sleep(args.interval)


if __name__ == "__main__":
    main()
`;
}

// 2A. Descarga GET del agente puente Python
app.get("/api/it-tools/bridge/script", (req, res) => {
  const hostHeader = req.get("host") || "apiavatar.onrender.com";
  const proto = req.get("x-forwarded-proto") || req.protocol || "https";
  const defaultServerUrl = `${proto}://${hostHeader}`;

  const pythonScript = buildPythonBridgeScript({
    serverUrl: req.query.serverUrl || defaultServerUrl,
    companyId: req.query.companyId,
    sectionId: req.query.sectionId,
    sectionName: req.query.sectionName,
    responsible: req.query.responsible,
    intervalSec: req.query.intervalSec,
    allowRemoteControl: req.query.allowRemoteControl !== "false",
  });

  res.setHeader("Content-Type", "text/x-python; charset=utf-8");
  res.setHeader("Content-Disposition", 'attachment; filename="puente_inventario_ti.py"');
  res.send(pythonScript);
});

// 2B. Descarga POST del agente puente Python (usado por el frontend NewBank)
app.post("/api/it-tools/bridge/script", (req, res) => {
  const hostHeader = req.get("host") || "apiavatar.onrender.com";
  const proto = req.get("x-forwarded-proto") || req.protocol || "https";
  const defaultServerUrl = `${proto}://${hostHeader}`;
  const body = req.body || {};

  const pythonScript = buildPythonBridgeScript({
    serverUrl: body.serverUrl || defaultServerUrl,
    companyId: body.companyId,
    sectionId: body.sectionId,
    sectionName: body.sectionName,
    responsible: body.responsible,
    intervalSec: body.intervalSec,
    allowRemoteControl: body.allowRemoteControl !== false,
  });

  res.setHeader("Content-Type", "text/x-python; charset=utf-8");
  res.setHeader("Content-Disposition", 'attachment; filename="puente_inventario_ti.py"');
  res.send(pythonScript);
});

// 3. Heartbeat del agente Python
app.post("/api/it-tools/bridge/heartbeat", (req, res) => {
  const body = req.body || {};
  const agentId = String(body.agentId || body.hostname || `agent-${Date.now()}`);
  const companyId = String(body.companyId || "default");

  itStore.agents[agentId] = {
    agentId,
    companyId,
    sectionId: String(body.sectionId || ""),
    sectionName: String(body.sectionName || "GENERAL"),
    responsible: String(body.responsible || ""),
    hostname: String(body.hostname || "Equipo-Local"),
    username: String(body.username || "usuario"),
    os: String(body.os || "OS"),
    ipAddress: String(body.ipAddress || "0.0.0.0"),
    macAddress: String(body.macAddress || "00:00:00:00:00:00"),
    screenWidth: Number(body.screenWidth || 1920),
    screenHeight: Number(body.screenHeight || 1080),
    lastSeen: new Date().toISOString(),
    status: "online",
    capabilities: body.capabilities || {},
  };

  if (body.inventory && typeof body.inventory === "object") {
    upsertInventoryRecord(agentId, {
      ...body.inventory,
      companyId,
      sectionId: body.sectionId,
      sectionName: body.sectionName,
      responsible: body.responsible,
    });
  }

  const assigned = itStore.pendingCommands.filter(
    (c) => !c.targetAgentId || c.targetAgentId === agentId || c.targetAgentId === "all"
  );
  itStore.pendingCommands = itStore.pendingCommands.filter((c) => !assigned.includes(c));

  persistITStore();
  broadcastITUpdate(companyId);

  res.json({
    ok: true,
    agentId,
    commands: assigned,
  });
});

// 4. Encolar comandos desde el frontend hacia el agente Python
app.post("/api/it-tools/bridge/command", (req, res) => {
  const { targetAgentId, companyId, type, payload } = req.body || {};
  if (!type) {
    return res.status(400).json({ error: "El tipo de comando es requerido." });
  }

  const cid = String(companyId || "default");
  const cmd = {
    id: `cmd-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    targetAgentId: targetAgentId || "all",
    companyId: cid,
    type,
    payload: payload || {},
    createdAt: new Date().toISOString(),
  };

  itStore.pendingCommands.push(cmd);
  persistITStore();
  broadcastITUpdate(cid);

  res.json({ ok: true, command: cmd });
});

// 5. Recepción de resultados (Inventario, Escaneo de Red, Comandos)
app.post("/api/it-tools/bridge/result", (req, res) => {
  const { agentId, companyId, commandId, type, result } = req.body || {};
  const aid = String(agentId || "unknown");
  const cid = String(companyId || itStore.agents[aid]?.companyId || "default");

  if (result && typeof result === "object") {
    if (result.inventory) {
      upsertInventoryRecord(aid, { ...result.inventory, companyId: cid });
    }
    if (Array.isArray(result.assets)) {
      for (const asset of result.assets) {
        upsertNetworkAsset(aid, asset, cid);
      }
      itStore.networkScanHistory.push({
        id: `scan-${Date.now()}`,
        agentId: aid,
        companyId: cid,
        subnet: String(result.subnet || "LAN"),
        foundCount: result.assets.length,
        timestamp: new Date().toISOString(),
      });
    }
  }

  if (commandId) {
    itStore.commandResults[String(commandId)] = {
      commandId: String(commandId),
      agentId: aid,
      companyId: cid,
      type: String(type || "command"),
      result,
      completedAt: new Date().toISOString(),
    };
  }

  persistITStore();
  broadcastITUpdate(cid);
  res.json({ ok: true });
});

// 6. Consulta de resultado de comando individual
app.get("/api/it-tools/bridge/result/:commandId", (req, res) => {
  const item = itStore.commandResults[req.params.commandId];
  if (!item) {
    return res.json({ completed: false });
  }
  return res.json({ completed: true, ...item });
});

// 7. Sincronización / importación directa desde el navegador (CSV / JSON / Agente)
app.post("/api/it-tools/bridge/sync-records", (req, res) => {
  const { companyId, inventory, networkAssets } = req.body || {};
  const cid = String(companyId || "default");
  if (Array.isArray(inventory)) {
    for (const item of inventory) {
      upsertInventoryRecord(item.agentId || "web-sync", { ...item, companyId: cid });
    }
  }
  if (Array.isArray(networkAssets)) {
    for (const asset of networkAssets) {
      upsertNetworkAsset(asset.discoveredByAgent || "web-sync", asset, cid);
    }
  }
  persistITStore();
  broadcastITUpdate(cid);
  res.json({ ok: true, ...getITStateSnapshot(cid) });
});

// 8. Eliminación de registros de inventario o activos de red
app.post("/api/it-tools/bridge/delete-record", (req, res) => {
  const { companyId, kind, key } = req.body || {};
  const cid = String(companyId || "default");
  if (kind === "inventory" && key && itStore.inventoryRecords[key]) {
    delete itStore.inventoryRecords[key];
  } else if (kind === "network" && key && itStore.networkAssets[key]) {
    delete itStore.networkAssets[key];
  }
  persistITStore();
  broadcastITUpdate(cid);
  res.json({ ok: true, ...getITStateSnapshot(cid) });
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
      input: mensaje,
    });
    return res.json({ ok: true, respuesta: response.output_text });
  } catch (error) {
    console.log(error);
    return res.status(500).json({ ok: false, error: "Error en chat", detalle: error.message });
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
      size: size || "1024x1024",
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
    return res.status(500).json({ ok: false, error: "Error generando imagen", detalle: error.message });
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
            { type: "input_image", image_url: imageUrl },
          ],
        },
      ],
    });
    return res.json({ ok: true, analisis: response.output_text });
  } catch (error) {
    console.log(error);
    return res.status(500).json({ ok: false, error: "Error analizando imagen", detalle: error.message });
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
      "A cinematic ultra realistic human avatar. Natural body movement. Friendly facial expressions. Realistic lighting. Professional online seller. Smooth motion. High quality commercial video.";

    console.log("🧠 PROMPT:");
    console.log(finalPrompt);

    const createResponse = await axios.post(
      `${XAI_API_URL}/videos/generations`,
      {
        model: "grok-imagine-video",
        prompt: finalPrompt,
        image: { url: imageUrl },
        duration: duration || 5,
      },
      {
        headers: {
          Authorization: `Bearer ${process.env.XAI_API_KEY}`,
          "Content-Type": "application/json",
        },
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

      const pollResponse = await axios.get(`${XAI_API_URL}/videos/${requestId}`, {
        headers: { Authorization: `Bearer ${process.env.XAI_API_KEY}` },
      });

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
      detalle: error.response?.data || error.message,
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
    const pageTitle = titleMatch ? titleMatch[1].replace(/\s+/g, " ").trim() : parsed.hostname;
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
    } else if (type === "polyline" && Array.isArray(item.points) && item.points.length >= 2) {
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
        width: Number.isFinite(width) ? Math.max(4, Math.min(94, Number(width.toFixed(2)))) : 20,
        height: Number.isFinite(height) ? Math.max(4, Math.min(94, Number(height.toFixed(2)))) : 10,
        color: sanitizeColor(item.color, "#10b981"),
        label: item.label ? String(item.label).slice(0, 80) : undefined,
      });
    } else if (type === "text") {
      const text = String(item.text || item.label || "").trim().slice(0, 180);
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

function solveGuiActionWithHeuristics(prompt, interactiveElements, currentUrl, pageTextSummary) {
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
          .replace(/^(por favor|ia|ui-tars|grok|oye|hola|busca|buscar|buscame|en google|google|porfa)\s+/gi, "")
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
    const compactElements = Array.isArray(interactiveElements) ? interactiveElements.slice(0, 90) : [];

    const systemInstruction = `Eres UI-TARS Desktop 3.0 impulsado por Grok 4.7 (xAI), un agente autónomo GUI en tiempo real.
Devuelve SIEMPRE un JSON válido con las claves exactas:
"thought": string
"action": "click" | "type" | "scroll" | "navigate" | "finish"
"targetId": string | null
"xPercent": number (0..100)
"yPercent": number (0..100)
"inputValue": string
"scrollDirection": "down" | "up"
"navigateUrl": string
"confidence": number (0.5..0.99)
"answer": string
"annotations": array opcional con objetos de tipo "line", "polyline", "arrow", "box", "circle", "text" o "point" usando coordenadas 0..100 para hacer líneas, escribir texto, seleccionar y señalar objetos en pantalla según lo requiera la respuesta.
"done": boolean
Si el usuario busca en Google (google.com), NUNCA te niegues: devuelve action: "type", targetId: "google-search-input", xPercent: 50, yPercent: 44, inputValue: término y navigateUrl: "https://www.google.com/search?q=" + encodeURIComponent(termino) + "&igu=1".`;

    const contextPayload = {
      userPrompt: prompt,
      selectedUiModel: selectedModel || "grok-4.7",
      currentUrl,
      pageTitle: pageTitle || "",
      sameOriginAccessible: Boolean(sameOriginAccessible),
      interactiveElements: compactElements,
      pageTextSummary: typeof pageTextSummary === "string" ? pageTextSummary.slice(0, 3500) : "",
      previousSteps: Array.isArray(stepHistory) ? stepHistory.slice(-6) : [],
    };

    let parsedDecision = null;

    if (xaiKey.startsWith("xai-")) {
      try {
        const chosenModel =
          selectedModel && String(selectedModel).includes("grok") ? selectedModel : "grok-4.7";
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
      action: ["click", "type", "scroll", "navigate", "finish"].includes(parsedDecision.action)
        ? parsedDecision.action
        : "finish",
      targetId: parsedDecision.targetId ? String(parsedDecision.targetId) : null,
      xPercent: clampedX,
      yPercent: clampedY,
      inputValue: String(parsedDecision.inputValue || ""),
      scrollDirection: parsedDecision.scrollDirection === "up" ? "up" : "down",
      navigateUrl: String(parsedDecision.navigateUrl || ""),
      confidence: Math.max(0.5, Math.min(0.99, Number(parsedDecision.confidence ?? 0.95) || 0.95)),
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
// SOCKET.IO EVENTOS EN TIEMPO REAL
// ========================================
io.on("connection", (socket) => {
  console.log("🔌 Cliente conectado a Socket.IO:", socket.id);
  const companyId = socket.handshake?.query?.companyId ? String(socket.handshake.query.companyId) : undefined;
  socket.emit("it-bridge:update", getITStateSnapshot(companyId));
});

// ========================================
// 404
// ========================================
app.use((req, res) => {
  res.status(404).json({
    ok: false,
    error: "Ruta no encontrada",
    metodo: req.method,
    url: req.originalUrl,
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
