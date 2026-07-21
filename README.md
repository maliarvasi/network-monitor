# NexusOS - Gerçek Zamanlı Router ve Cihaz Ağ İzleme Paneli

Bu uygulama, yerel ağınızdaki cihazları, IP/MAC adreslerini ve hangi internet sitelerine (domain) anlık olarak bağlandıklarını gerçek zamanlı izlemenizi sağlayan gelişmiş bir kontrol panelidir.

Uygulamayı kendi bilgisayarınızda (lokalinizde) kurup çalıştırmak oldukça kolaydır. Aşağıdaki adımları takip ederek dakikalar içinde hazır hale getirebilirsiniz.

---

## 💻 Gereksinimler

- **Node.js** (v18 veya daha yeni bir sürüm)
- **Python 3** (Ağ trafiğini yakalamak veya simüle etmek için)
- Paket yöneticisi olarak **npm** (Node.js ile birlikte kurulur)

---

## 🛠️ Adım Adım Kurulum (Kendi Bilgisayarınızda)

### 1. Proje Dosyalarını Hazırlayın
Eğer bu projeyi bir ZIP olarak indirdiyseniz veya dosyaları bilgisayarınıza kopyaladıysanız, terminalinizi (veya komut satırını) bu proje klasörünün içinde açın.

### 2. Bağımlılıkları Yükleyin
Proje dizininde aşağıdaki komutu çalıştırarak gerekli tüm paketleri (React, Express, WebSocket, Tailwind CSS vb.) yükleyin:
```bash
npm install
```

### 3. Uygulamayı Lokalinizde Çalıştırın
Tüm bağımlılıklar yüklendikten sonra geliştirici sunucusunu başlatmak için şu komutu verin:
```bash
npm run dev
```
Bu komut, hem **Express backend** sunucusunu hem de **React frontend** arayüzünü tek bir portta (`http://localhost:3000`) ayağa kaldıracaktır.

Tarayıcınızı açıp `http://localhost:3000` adresine giderek kontrol panelini görebilirsiniz!

---

## 📡 Tüm Ev/Ofis Cihazlarını İzleme Yöntemleri

Modeminize (örneğin **ZTE H3600P v9**) bağlı tüm telefon, akıllı TV, tablet ve diğer cihazların trafiğini izlemek için iki yöntem kullanabilirsiniz. Uygulama arayüzündeki **"Laptop'u Bağla"** (yeni adıyla Kurulum) sekmesinden ilgili kodları kopyalayabilirsiniz:

### 🛡️ Yöntem A: DNS Proxy Sunucusu (En Kararlı ve Önerilen)
Bu yöntemde laptop'unuzu geçici bir yerel DNS sunucusuna dönüştürürsünüz.
1. `dns_monitor.py` dosyasını oluşturun ve kodu yapıştırın.
2. Terminali yönetici olarak açıp çalıştırın: `sudo python dns_monitor.py`
3. ZTE H3600P v9 modem arayüzünüze girip **Yerel Ağ > LAN > DHCP Sunucusu** ayarlarından **Primary DNS (Birincil DNS)** değerini laptop'unuzun yerel IP adresi yapın.
4. Artık ağdaki tüm cihazların sorguları laptop üzerinden geçecek ve panosunda gerçek zamanlı listelenecektir!

### ⚔️ Yöntem B: ARP Spoofing & Paket Koklayıcı (Sıfır Modem Ayarı)
Modem ayarlarına dokunmadan ağ trafiğini laptop'a yönlendirerek DNS paketlerini yakalar.
1. `pip install scapy` komutu ile gerekli kütüphaneyi yükleyin.
2. `arp_monitor.py` dosyasını oluşturun ve kodu yapıştırın.
3. Terminali yönetici olarak açıp çalıştırın: `sudo python arp_monitor.py`

---

## 💡 Dosya Yapısı Bilgisi

- `server.ts` : WebSocket desteği sunan, istemci trafiğini toplayan ve istemcilere canlı dağıtan hafif Express sunucumuzdur.
- `src/App.tsx` : Gerçek zamanlı grafiklerin, log süzgeçlerinin ve cihaz yönetim arayüzünün yer aldığı ana React bileşenidir.
- `src/types.ts` : Cihaz ve ağ veri şemalarını tanımlayan TypeScript arayüzleridir.
