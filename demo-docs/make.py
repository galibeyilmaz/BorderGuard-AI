# Demo için kurgusal sefer evrakı görselleri üretir (firmalar, kişiler ve numaralar uydurmadır).
# Çalıştırma: python demo-docs/make.py   (Pillow gerekir: pip install pillow)
import os
import random
from PIL import Image, ImageDraw, ImageFilter, ImageFont

OUT = os.path.dirname(os.path.abspath(__file__))
FONTS = "C:/Windows/Fonts/"


def font(size, bold=False):
    for name in (["arialbd.ttf"] if bold else ["arial.ttf"]) + ["DejaVuSans.ttf"]:
        for base in (FONTS, "/usr/share/fonts/truetype/dejavu/", "/Library/Fonts/"):
            if os.path.exists(base + name):
                return ImageFont.truetype(base + name, size)
    return ImageFont.load_default()


def watermark(img):
    layer = Image.new("RGBA", img.size, (0, 0, 0, 0))
    d = ImageDraw.Draw(layer)
    d.text((170, 900), "ÖRNEK BELGE · KURGUSAL · SAMPLE", font=font(50, True), fill=(200, 30, 30, 38))
    layer = layer.rotate(28, center=(620, 900))
    img.paste(layer, (0, 0), layer)


def stamp(d, xy, text):
    x, y = xy
    d.ellipse((x, y, x + 230, y + 230), outline=(40, 70, 170), width=6)
    d.ellipse((x + 18, y + 18, x + 212, y + 212), outline=(40, 70, 170), width=2)
    for i, line in enumerate(text.split("\n")):
        d.text((x + 115, y + 85 + i * 32), line, font=font(24, True), fill=(40, 70, 170), anchor="mm")


def document(title, subtitle, rows, footer="", stamp_text=None):
    img = Image.new("RGB", (1240, 1754), "white")
    d = ImageDraw.Draw(img)
    d.rectangle((50, 50, 1190, 170), fill=(238, 241, 245))
    d.text((80, 70), title, font=font(44, True), fill="black")
    d.text((80, 128), subtitle, font=font(24), fill=(70, 70, 70))
    y = 220
    for label, value in rows:
        d.line((60, y - 14, 1180, y - 14), fill=(210, 210, 210), width=1)
        d.text((80, y), label, font=font(27), fill=(60, 60, 60))
        d.text((560, y), value, font=font(29, True), fill="black")
        y += 72
    d.rectangle((50, 190, 1190, y + 6), outline="black", width=2)
    if footer:
        d.text((80, y + 50), footer, font=font(26), fill="black")
    if stamp_text:
        stamp(d, (880, y + 110), stamp_text)
    d.text((80, 1680), "Bu belge BorderGuard AI demosu için üretilmiş kurgusal bir örnektir; gerçek kişi, firma veya resmî belge değildir.", font=font(20), fill=(120, 120, 120))
    watermark(img)
    return img


def as_photo(img, angle=2.2, blur=1.1, seed=7):
    """Telefonla çekilmiş gibi: hafif eğik, bulanık, gölgeli, kağıt rengi."""
    rnd = random.Random(seed)
    bg = (rnd.randint(150, 175), rnd.randint(140, 160), rnd.randint(120, 140))
    p = img.rotate(angle, expand=True, fillcolor=bg, resample=Image.BICUBIC)
    shade = Image.linear_gradient("L").resize(p.size).point(lambda v: 255 - v // 4)
    p = Image.composite(p, Image.new("RGB", p.size, (90, 85, 75)), shade)
    return p.filter(ImageFilter.GaussianBlur(blur)).resize((int(p.width * 0.75), int(p.height * 0.75)))


def save(img, name, photo=False, **kw):
    path = os.path.join(OUT, name)
    (as_photo(img, **kw) if photo else img).save(path, quality=72) if name.endswith(".jpg") else img.save(path)
    print(name, os.path.getsize(path) // 1024, "KB")


# ---------------- Sefer 1: palet farkı (uyarı) + plaka çelişkisi (hata) ----------------
os.makedirs(os.path.join(OUT, "sefer-1-celiskili"), exist_ok=True)
os.makedirs(os.path.join(OUT, "sefer-2-temiz"), exist_ok=True)
S1, S2 = "sefer-1-celiskili/", "sefer-2-temiz/"

save(document("TİCARİ FATURA / COMMERCIAL INVOICE", "Ege Örme Tekstil San. A.Ş. · Denizli, TR", [
    ("Fatura No / Invoice No", "EXP-2026-1187"),
    ("Tarih / Date", "2026-11-28"),
    ("Satıcı / Seller", "Ege Örme Tekstil San. A.Ş., Denizli, TR"),
    ("Alıcı / Buyer", "Rheinmode Handels GmbH, Düsseldorf, DE"),
    ("Varış / Destination", "Düsseldorf, DE"),
    ("Mal tanımı / Goods", "Pamuklu örme tişört (100% cotton)"),
    ("GTİP / HS Code", "6109.10.00"),
    ("Koli adedi / Packages", "1180 koli / cartons"),
    ("Net ağırlık / Net weight", "16.850 kg"),
    ("Brüt ağırlık / Gross weight", "18.400 kg"),
    ("Teslim / Incoterms", "FCA Denizli"),
], footer="Toplam / Total: EUR 21.240,00", stamp_text="EGE ÖRME\nTEKSTİL\nDENİZLİ"), S1 + "1-fatura.png")

save(document("CMR HAMULE SENEDİ / CONSIGNMENT NOTE", "Uluslararası karayolu taşıma senedi · Marmara Lojistik (Demo)", [
    ("CMR No", "CMR-0045821"),
    ("Gönderici / Sender", "Ege Örme Tekstil San. A.Ş., Denizli, TR"),
    ("Alıcı / Consignee", "Rheinmode Handels GmbH, Düsseldorf, DE"),
    ("Teslim yeri / Place of delivery", "Düsseldorf, DE"),
    ("Mal / Goods", "Pamuklu örme tişört"),
    ("Kap adedi / Packages", "1180"),
    ("Brüt ağırlık / Gross weight", "19.950 kg"),
    ("Mühür No / Seal No", "TR 0712456"),
    ("Çekici plaka / Tractor plate", "34 KBR 118"),
    ("Dorse plaka / Trailer plate", "34 DR 4471"),
    ("Şoför / Driver", "Mehmet Kaya"),
], stamp_text="MARMARA\nLOJİSTİK\nDEMO"), S1 + "2-cmr.png")

packing = document("ÇEKİ LİSTESİ / PACKING LIST", "Ege Örme Tekstil San. A.Ş. · Fatura EXP-2026-1187 eki", [
    ("Liste No / List No", "PL-1187"),
    ("Fatura / Invoice", "EXP-2026-1187"),
    ("Koli adedi / Packages", "1180 koli, 50 palet"),
    ("Net ağırlık / Net weight", "16.850 kg"),
    ("Brüt ağırlık (paletsiz) / Gross", "18.400 kg"),
    ("Palet ağırlığı / Pallet weight", "1.550 kg (50 x 31 kg)"),
    ("Brüt (paletli) / Gross incl. pallets", "19.950 kg"),
])
save(packing, S1 + "3-ceki-listesi.png")
# Aynı belge telefonla çekilmiş gibi: modellerin farklı okuma ihtimali en yüksek olan görsel.
save(packing, S1 + "3b-ceki-listesi-foto.jpg", photo=True, angle=3.0, blur=1.6)

save(document("ARAÇ TESCİL BELGESİ (RUHSAT) · ÖRNEK", "Kurgusal araç belgesi · demo amaçlı", [
    ("Belge No", "RUH-34891"),
    ("Plaka / Plate", "34 KBR 181"),
    ("Araç cinsi / Type", "Çekici"),
    ("Marka / Make", "Demo Trucks 18.480"),
    ("Sahibi / Owner", "Marmara Lojistik (Demo)"),
    ("Muayene geçerlilik / Valid until", "2027-08-15"),
]), S1 + "4-ruhsat.png")

save(document("SÜRÜCÜ BELGESİ · ÖRNEK", "Kurgusal sürücü belgesi · demo amaçlı", [
    ("Belge No", "TR-884120"),
    ("Ad Soyad / Name", "MEHMET KAYA"),
    ("Sınıflar / Classes", "B, C, CE"),
    ("Geçerlilik / Valid until", "2029-06-01"),
]), S1 + "5-ehliyet.png")

save(document("SRC MESLEKİ YETERLİLİK BELGESİ · ÖRNEK", "Kurgusal belge · demo amaçlı", [
    ("Belge No", "SRC-2024-771"),
    ("Ad Soyad / Name", "Mehmet Kaya"),
    ("Belge türü / Type", "SRC3"),
    ("Kapsam / Scope", "Uluslararası eşya taşımacılığı"),
    ("Geçerlilik / Valid until", "2028-04-20"),
]), S1 + "6-src.png")

# ---------------- Sefer 2: her şey uyumlu (yeşil) ----------------
save(document("TİCARİ FATURA / COMMERCIAL INVOICE", "Anadolu Pamuk Giyim Ltd. · Bursa, TR", [
    ("Fatura No / Invoice No", "EXP-2026-2050"),
    ("Tarih / Date", "2026-12-01"),
    ("Satıcı / Seller", "Anadolu Pamuk Giyim Ltd., Bursa, TR"),
    ("Alıcı / Buyer", "Nordtex Vertrieb GmbH, Düsseldorf, DE"),
    ("Varış / Destination", "Düsseldorf, DE"),
    ("Mal tanımı / Goods", "Pamuklu tişört"),
    ("GTİP / HS Code", "6109.10.00"),
    ("Koli adedi / Packages", "800 koli / cartons"),
    ("Net ağırlık / Net weight", "13.100 kg"),
    ("Brüt ağırlık / Gross weight", "14.200 kg"),
], footer="Toplam / Total: EUR 15.600,00", stamp_text="ANADOLU\nPAMUK\nBURSA"), S2 + "1-fatura.png")

save(document("CMR HAMULE SENEDİ / CONSIGNMENT NOTE", "Uluslararası karayolu taşıma senedi · Marmara Lojistik (Demo)", [
    ("CMR No", "CMR-00912"),
    ("Gönderici / Sender", "Anadolu Pamuk Giyim Ltd., Bursa, TR"),
    ("Alıcı / Consignee", "Nordtex Vertrieb GmbH, Düsseldorf, DE"),
    ("Teslim yeri / Place of delivery", "Düsseldorf, DE"),
    ("Kap adedi / Packages", "800"),
    ("Brüt ağırlık / Gross weight", "14.200 kg"),
    ("Çekici plaka / Tractor plate", "34 ZYN 550"),
    ("Dorse plaka / Trailer plate", "34 DR 9901"),
    ("Şoför / Driver", "Zeynep Arslan"),
], stamp_text="MARMARA\nLOJİSTİK\nDEMO"), S2 + "2-cmr.png")

save(document("A.TR DOLAŞIM BELGESİ · ÖRNEK", "Kurgusal dolaşım belgesi · demo amaçlı", [
    ("Belge No", "A 3 918 001"),
    ("Belge türü / Type", "A.TR"),
    ("İhracatçı / Exporter", "Anadolu Pamuk Giyim Ltd., Bursa, TR"),
    ("GTİP / HS Code", "6109.10.00"),
    ("Kap adedi / Packages", "800"),
]), S2 + "3-atr.png")

save(document("ARAÇ TESCİL BELGESİ (RUHSAT) · ÖRNEK", "Kurgusal araç belgesi · demo amaçlı", [
    ("Belge No", "RUH-99102"),
    ("Plaka / Plate", "34 ZYN 550"),
    ("Araç cinsi / Type", "Çekici"),
    ("Sahibi / Owner", "Marmara Lojistik (Demo)"),
    ("Muayene geçerlilik / Valid until", "2028-05-01"),
]), S2 + "4-ruhsat.png")

save(document("SÜRÜCÜ BELGESİ · ÖRNEK", "Kurgusal sürücü belgesi · demo amaçlı", [
    ("Belge No", "TR-554100"),
    ("Ad Soyad / Name", "ZEYNEP ARSLAN"),
    ("Sınıflar / Classes", "B, C, CE"),
    ("Geçerlilik / Valid until", "2030-01-01"),
]), S2 + "5-ehliyet.png")
