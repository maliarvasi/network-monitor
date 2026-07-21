# NexusOS - Gerçek Zamanlı Router ve Cihaz Ağ İzleme Paneli

Bu uygulama, yerel ağınızdaki cihazları, IP/MAC adreslerini ve hangi internet sitelerine (domain) anlık olarak bağlandıklarını gerçek zamanlı izlemenizi sağlayan gelişmiş bir kontrol panelidir.

Uygulamayı kendi bilgisayarınızda (lokalinizde) kurup çalıştırmak oldukça kolaydır. Aşağıdaki adımları takip ederek dakikalar içinde hazır hale getirebilirsiniz.

---

## 💻 Gereksinimler

- **Node.js** (v18 veya daha yeni bir sürüm)
- **Python 3** (Laptop trafiğini yakalamak ve simüle etmek için)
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

## 📡 Gerçek Zamanlı Trafik Gönderimi (Laptop İzleme Ajanı)

Uygulama lokalde çalışırken, kendi bilgisayarınızdan çıkan canlı trafiği panele akıtmak için:

1. Uygulama arayüzündeki **"Laptop'u Bağla"** sekmesine gidin.
2. Sağ tarafta yer alan Python kodunu kopyalayın.
3. Bilgisayarınızda `monitor.py` adında bir dosya oluşturun ve kopyaladığınız kodu bu dosyaya yapıştırın.
4. Terminalde şu komutla izleyiciyi başlatın:
   ```bash
   python monitor.py
   ```

Çalıştırdığınız an, laptop isminiz, yerel IP ve MAC adresiniz anında tarayıcınızdaki **Cihazlar** ve **Kontrol Paneli** ekranlarında canlı ve gerçek zamanlı olarak akmaya başlayacaktır!

---

## 💡 Dosya Yapısı Bilgisi

- `server.ts` : WebSocket desteği sunan, istemci trafiğini toplayan ve istemcilere canlı dağıtan hafif Express sunucumuzdur.
- `src/App.tsx` : Gerçek zamanlı grafiklerin, log süzgeçlerinin ve cihaz yönetim arayüzünün yer aldığı ana React bileşenidir.
- `src/types.ts` : Cihaz ve ağ veri şemalarını tanımlayan TypeScript arayüzleridir.
