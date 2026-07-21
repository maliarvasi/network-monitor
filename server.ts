import express from "express";
import path from "path";
import { createServer as createViteServer } from "vite";
import { WebSocketServer, WebSocket } from "ws";
import { Device, ConnectionEvent } from "./src/types.js";

async function startServer() {
  const app = express();
  const PORT = 3000;

  app.use(express.json());

  // In-memory data store for the router state
  let devices: Record<string, Device> = {};

  let recentConnections: ConnectionEvent[] = [];
  let isSimulationActive = false;

  // API Routes
  app.get("/api/devices", (req, res) => {
    res.json(Object.values(devices));
  });

  app.post("/api/devices", (req, res) => {
    const { id, ip, name, type } = req.body;
    if (!id) {
      res.status(400).json({ error: "id (MAC address) is required" });
      return;
    }

    if (devices[id]) {
      res.status(400).json({ error: "Device already exists" });
      return;
    }

    const newDevice: Device = {
      id,
      ip: ip || `192.168.1.${Math.floor(Math.random() * 240) + 15}`,
      name: name || `Discovered Device (${id.substring(0, 8)})`,
      type: type || "unknown",
      connectedSince: new Date().toISOString(),
      lastActive: new Date().toISOString(),
      isOnline: true,
      totalBandwidth: 0,
    };

    devices[id] = newDevice;
    broadcast({ type: "DEVICE_UPDATED", payload: newDevice });
    res.status(201).json(newDevice);
  });

  app.put("/api/devices/:id", (req, res) => {
    const id = req.params.id;
    if (!devices[id]) {
       res.status(404).json({ error: "Device not found" });
       return;
    }
    const { name, type, ip, isOnline } = req.body;
    if (name !== undefined) devices[id].name = name;
    if (type !== undefined) devices[id].type = type;
    if (ip !== undefined) devices[id].ip = ip;
    if (isOnline !== undefined) devices[id].isOnline = isOnline;
    
    // Broadcast device update
    broadcast({ type: "DEVICE_UPDATED", payload: devices[id] });
    res.json(devices[id]);
  });

  // Delete all devices
  app.delete("/api/devices", (req, res) => {
    devices = {};
    recentConnections = [];
    broadcast({ 
      type: "INIT", 
      payload: { 
        devices: [], 
        connections: [], 
        simulationActive: isSimulationActive 
      } 
    });
    res.json({ success: true });
  });

  // Delete specific device
  app.delete("/api/devices/:id", (req, res) => {
    const id = req.params.id;
    if (devices[id]) {
      delete devices[id];
      recentConnections = recentConnections.filter(c => c.deviceId !== id);
      broadcast({ 
        type: "INIT", 
        payload: { 
          devices: Object.values(devices), 
          connections: recentConnections, 
          simulationActive: isSimulationActive 
        } 
      });
      res.json({ success: true });
    } else {
      res.status(404).json({ error: "Device not found" });
    }
  });

  // Toggle background simulator
  app.post("/api/simulation/toggle", (req, res) => {
    isSimulationActive = !isSimulationActive;
    
    // If turning on simulation and we have no devices, populate mock ones
    if (isSimulationActive && Object.keys(devices).length === 0) {
      devices = {
        "00:1A:2B:3C:4D:5E": {
          id: "00:1A:2B:3C:4D:5E",
          ip: "192.168.1.10",
          name: "Alice's MacBook Pro",
          type: "laptop",
          connectedSince: new Date(Date.now() - 3600000 * 2).toISOString(),
          lastActive: new Date().toISOString(),
          isOnline: true,
          totalBandwidth: 104857600, // 100 MB
        },
        "AA:BB:CC:DD:EE:FF": {
          id: "AA:BB:CC:DD:EE:FF",
          ip: "192.168.1.12",
          name: "Smart TV - Living Room",
          type: "iot",
          connectedSince: new Date(Date.now() - 86400000).toISOString(),
          lastActive: new Date().toISOString(),
          isOnline: true,
          totalBandwidth: 1048576000 * 2.4, // 2.4 GB
        },
        "11:22:33:44:55:66": {
          id: "11:22:33:44:55:66",
          ip: "192.168.1.15",
          name: "Bob's iPhone 15",
          type: "mobile",
          connectedSince: new Date(Date.now() - 3600000 * 5).toISOString(),
          lastActive: new Date().toISOString(),
          isOnline: true,
          totalBandwidth: 52428800, // 50 MB
        }
      };
      broadcast({ 
        type: "INIT", 
        payload: { 
          devices: Object.values(devices), 
          connections: recentConnections, 
          simulationActive: isSimulationActive 
        } 
      });
    } else {
      // Just notify status change
      broadcast({ 
        type: "INIT", 
        payload: { 
          devices: Object.values(devices), 
          connections: recentConnections, 
          simulationActive: isSimulationActive 
        } 
      });
    }
    
    res.json({ active: isSimulationActive });
  });

  // Data Ingestion Endpoint (Simulating Router Syslog or API hook)
  app.post("/api/ingest/connection", (req, res) => {
    const { deviceId, domain, protocol, bytes, deviceIp } = req.body;
    
    if (!deviceId) {
      res.status(400).json({ error: "deviceId is required" });
      return;
    }

    // Auto-discover/register device if not seen before
    if (!devices[deviceId]) {
      const generatedIp = deviceIp || `192.168.1.${Math.floor(Math.random() * 200) + 20}`;
      devices[deviceId] = {
        id: deviceId,
        ip: generatedIp,
        name: `Discovered Laptop (${deviceId.substring(0, 8)})`,
        type: "laptop",
        connectedSince: new Date().toISOString(),
        lastActive: new Date().toISOString(),
        isOnline: true,
        totalBandwidth: 0,
      };
      broadcast({ type: "DEVICE_UPDATED", payload: devices[deviceId] });
    }

    const newConnection: ConnectionEvent = {
      id: Math.random().toString(36).substring(2, 9),
      deviceId,
      domain: domain || "unknown.com",
      ip: devices[deviceId].ip,
      protocol: protocol || "HTTPS",
      bytes: bytes || Math.floor(Math.random() * 15000) + 120,
      timestamp: new Date().toISOString(),
    };

    // Update device stats
    devices[deviceId].totalBandwidth += newConnection.bytes;
    devices[deviceId].lastActive = newConnection.timestamp;
    devices[deviceId].isOnline = true;

    // Keep last 100 connections
    recentConnections.unshift(newConnection);
    if (recentConnections.length > 100) recentConnections.pop();

    broadcast({ type: "NEW_CONNECTION", payload: newConnection });
    broadcast({ type: "DEVICE_UPDATED", payload: devices[deviceId] });
    
    res.status(201).json(newConnection);
  });

  // Background Simulator: periodic background logs to look premium and authentic
  const popularDomains = [
    { name: "github.com", proto: "HTTPS", weight: 3 },
    { name: "google.com", proto: "HTTPS", weight: 4 },
    { name: "youtube.com", proto: "HTTPS", weight: 5 },
    { name: "netflix.com", proto: "HTTPS", weight: 4 },
    { name: "slack.com", proto: "HTTPS", weight: 2 },
    { name: "spotify.com", proto: "HTTPS", weight: 2 },
    { name: "reddit.com", proto: "HTTPS", weight: 3 },
    { name: "tiktok.com", proto: "HTTPS", weight: 4 },
    { name: "zoom.us", proto: "HTTPS", weight: 1 },
    { name: "api.github.com", proto: "HTTPS", weight: 1 },
    { name: "cloudflare-dns.com", proto: "DNS", weight: 2 },
    { name: "amazon.com", proto: "HTTPS", weight: 2 }
  ];

  setInterval(() => {
    if (!isSimulationActive) return;

    const deviceKeys = Object.keys(devices);
    if (deviceKeys.length === 0) return;

    // Choose random device
    const randDevId = deviceKeys[Math.floor(Math.random() * deviceKeys.length)];
    const device = devices[randDevId];

    // Pick domain weighted
    const dom = popularDomains[Math.floor(Math.random() * popularDomains.length)];
    
    // Choose connection size (10KB to 12MB)
    const sizeMultiplier = dom.name.includes("video") || dom.name.includes("netflix") || dom.name.includes("youtube") || dom.name.includes("tiktok") ? 150 : 1;
    const randomBytes = Math.floor(Math.random() * 25000 * sizeMultiplier) + 400;

    const newConnection: ConnectionEvent = {
      id: Math.random().toString(36).substring(2, 9),
      deviceId: randDevId,
      domain: dom.name,
      ip: device.ip,
      protocol: dom.proto as any,
      bytes: randomBytes,
      timestamp: new Date().toISOString()
    };

    // Update in-memory state
    device.totalBandwidth += randomBytes;
    device.lastActive = newConnection.timestamp;
    device.isOnline = true;

    recentConnections.unshift(newConnection);
    if (recentConnections.length > 150) recentConnections.pop();

    broadcast({ type: "NEW_CONNECTION", payload: newConnection });
    broadcast({ type: "DEVICE_UPDATED", payload: device });
  }, 1800);

  // Vite middleware for development
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  // Create HTTP server
  const server = app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });

  // Setup WebSocket Server
  const wss = new WebSocketServer({ server, path: "/ws" });
  
  function broadcast(data: any) {
    const msg = JSON.stringify(data);
    wss.clients.forEach((client) => {
      if (client.readyState === WebSocket.OPEN) {
        client.send(msg);
      }
    });
  }

  wss.on("connection", (ws) => {
    // Send initial state on connection
    ws.send(JSON.stringify({ 
      type: "INIT", 
      payload: { 
        devices: Object.values(devices),
        connections: recentConnections,
        simulationActive: isSimulationActive
      } 
    }));
  });
}

startServer();
