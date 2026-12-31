# Oyunu ücretsiz yayınlama

- **Sayfa** GitHub Pages'te durur: ücretsiz, hep açık, Google tarayabilir.
- **Odalar** Render'ın ücretsiz sunucusunda çalışır. 15 dakika boş kalınca uyur, ilk giren yaklaşık 1 dakika bekler.

Hesapları sen açarsın. Şifreni kimseyle paylaşma. Render'a kart ekleme; eklemezsen ücret çıkmaz.

## 1. GitHub: dosyalar ve sayfa
1. github.com'da hesap aç. Kullanıcı adın site adresinde görünür.
2. **New repository**: ad `yelken-yarisi`, **Public** (ücretsiz sayfa için gerekli; kodu herkes görebilir).
3. **uploading an existing file** de. Bu klasördeki `server` klasörünü ve bütün dosyaları sürükle, `.claude` klasörünü koyma. **Commit changes** de.
4. **Settings > Pages**: Source **Deploy from a branch**, Branch **main**, klasör **/ (root)**, **Save**.
5. Birkaç dakika sonra sitenin adresi hazır: `https://KULLANICIADIN.github.io/yelken-yarisi/`

## 2. Render: oda sunucusu
1. render.com'a GitHub hesabınla gir.
2. **New > Blueprint**, `yelken-yarisi` deposunu seç. Paketin **Free** olduğunu kontrol et.
3. `SAYFA` sorulunca 1. bölümdeki site adresini yaz.
4. Bitince `https://yelken-yarisi-....onrender.com` gibi bir adres çıkar. Kopyala.

## 3. İkisini bağla
1. GitHub'da `sunucu.js` dosyasını aç, kalem simgesine bas.
2. Render adresini son satırdaki tırnakların arasına yapıştır: `var YELKEN_SUNUCU = 'https://yelken-yarisi-....onrender.com';`
3. **Commit changes** de. Birkaç dakika sonra site hazır; arkadaşlarına **github.io** adresini gönder.

## 4. Google'da çıkması için
1. search.google.com/search-console adresinde **URL öneki** ile github.io adresini ekle.
2. **HTML dosyası** yöntemini seç, verdiği dosyayı indir ve GitHub deposuna yükle. Birkaç dakika sonra **Doğrula** de.
3. Üstteki arama kutusuna site adresini yaz, **Dizine eklenmesini iste** de.

## İsteğe bağlı: Google Sites
sites.google.com'da bir site aç, **Yerleştir > URL ile** de ve github.io adresini yapıştır. Kutuyu büyüt. Telefonda oyunu doğrudan github.io adresinden açmak daha rahattır.

## Güncelleme
Değişen dosyaları GitHub'a yeniden yükle; sayfa ve sunucu kendisi yenilenir. O sırada açık yarışlar kapanır. `sunucu.js` dosyasını yeniden yüklersen adresin silinmediğine bak.
