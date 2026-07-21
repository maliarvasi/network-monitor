import socket
import json
import urllib.request
import threading
import sys

# Dashboard API URL'i
APP_URL = "http://localhost:3000/api/ingest/connection"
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
print("================================================================\n")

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

    print("[▶] DNS Sunucusu dinlemede... İstekler bekleniyor.\n")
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
        print("\n[!] Sunucu kapatıldı.")
    finally:
        server.close()

if __name__ == '__main__':
    main()
