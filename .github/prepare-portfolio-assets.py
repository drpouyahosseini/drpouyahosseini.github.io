from pathlib import Path
from PIL import Image, ImageOps
import re, json

ROOT = Path(".")
portrait = ImageOps.exif_transpose(Image.open("pouya-hosseini-940.webp")).convert("RGB")
# Retain the actual photograph; an intentional neutral matte provides square framing
# without inventing facial features or shoulder pixels.
square = Image.new("RGB", (940, 940), (198, 203, 211))
portrait.thumbnail((680, 908), Image.Resampling.LANCZOS)
square.paste(portrait, ((940-portrait.width)//2,(940-portrait.height)//2))
square.save("pouya-hosseini-profile-roomy.webp", "WEBP", quality=89, method=6)
square.resize((480,480), Image.Resampling.LANCZOS).save("pouya-hosseini-profile-roomy-480.webp", "WEBP", quality=88, method=6)

cover = ImageOps.exif_transpose(Image.open("reverie-cover.png")).convert("RGB")
cover.thumbnail((768,768),Image.Resampling.LANCZOS)
for quality in (90,85,80,75,70):
    cover.save("reverie-cover.webp","WEBP",quality=quality,method=6)
    if Path("reverie-cover.webp").stat().st_size <= 200_000:
        break
assert Path("reverie-cover.webp").stat().st_size <= 200_000

sources = {
    "xps-approved-artwork.png": "min(90vw, 640px)",
    "electrochem-atlas-preview.png": "min(90vw, 960px)",
    "atlas-current-globe.png": "(max-width: 46rem) 90vw, 650px",
    "atlas-current-comparison.png": "(max-width: 46rem) 90vw, 650px",
    "atlas-current-open-span.png": "(max-width: 46rem) 90vw, 650px",
    "shur.jpeg": "(max-width: 46rem) 90vw, 420px",
    "bayat-tork-new.jpeg": "(max-width: 46rem) 90vw, 420px",
    "scale-notes.jpeg": "(max-width: 46rem) 90vw, 420px",
    "track-analyzer-new.jpeg": "(max-width: 46rem) 90vw, 420px",
    "atlas-combined.jpg": "(max-width: 46rem) 90vw, 1000px",
}
variants = {}
for filename, sizes in sources.items():
    img = ImageOps.exif_transpose(Image.open(filename))
    if img.mode not in ("RGB","RGBA"):
        img = img.convert("RGBA" if "transparency" in img.info else "RGB")
    stem = Path(filename).stem
    full = stem + "-optimized.webp"
    small = stem + "-480.webp"
    # Preserve the original pixel dimensions in the larger WebP so scientific labels remain readable.
    img.save(full,"WEBP",quality=91,method=6)
    # Keep the optimized copy only when it is actually smaller than the source.
    if Path(full).stat().st_size >= Path(filename).stat().st_size:
        Path(full).unlink()
        full = filename
    w = min(480,img.width)
    scaled = img.resize((w,round(img.height*w/img.width)),Image.Resampling.LANCZOS)
    scaled.save(small,"WEBP",quality=88,method=6)
    variants[filename]=(full,small,img.width,w,sizes)

for path in ROOT.glob("*.html"):
    html=path.read_text(encoding="utf-8")
    html=html.replace("reverie-cover.png","reverie-cover.webp")
    for filename,(full,small,width,w,sizes) in variants.items():
        def responsive(m):
            tag=m.group(0)
            if 'srcset=' in tag: return tag
            tag=tag.replace(f'src="{filename}"',f'src="{full}"')
            if w < width:
                tag=tag.replace(f'src="{full}"',f'src="{full}" srcset="{small} {w}w, {full} {width}w" sizes="{sizes}"')
            return tag
        html=re.sub(r'<img\b[^>]*\bsrc="'+re.escape(filename)+r'"[^>]*>',responsive,html)
        html=html.replace('https://drpouyahosseini.github.io/'+filename,'https://drpouyahosseini.github.io/'+full)
    if path.name=="index.html":
        html=html.replace("pouya-hosseini-profile-square.webp","pouya-hosseini-profile-roomy.webp")
        html,n=re.subn(r'<figure class="portrait"><img src="pouya-hosseini-640.webp"[\s\S]*?alt="Professional headshot of Pouya Hosseini">', '<figure class="portrait" style="aspect-ratio:1"><img src="pouya-hosseini-profile-roomy.webp" srcset="pouya-hosseini-profile-roomy-480.webp 480w, pouya-hosseini-profile-roomy.webp 940w" sizes="(max-width: 40rem) 36vw, (max-width: 70rem) 33vw, 370px" width="940" height="940" fetchpriority="high" alt="Professional headshot of Pouya Hosseini">',html)
        assert n==1
    if path.name in ("index.html","research.html"):
        full=variants["xps-approved-artwork.png"][0]
        html,n=re.subn(r'(<figure class="xps-art">)(<img\b[^>]*>)(<figcaption>)',r'\1<a href="xps-approved-artwork.png" aria-label="View full-resolution XPS illustration">\2</a>\3',html)
        assert n==1
    path.write_text(html,encoding="utf-8")
sitemap=Path("sitemap.xml")
xml=sitemap.read_text(encoding="utf-8")
xml=xml.replace("pouya-hosseini-profile-square.webp","pouya-hosseini-profile-roomy.webp")
xml=xml.replace('<image:image><image:loc>https://drpouyahosseini.github.io/pouya-hosseini-940.webp</image:loc></image:image></url>\n  <url><loc>https://drpouyahosseini.github.io/cv.html','</url>\n  <url><loc>https://drpouyahosseini.github.io/cv.html',1)
sitemap.write_text(xml,encoding="utf-8")
for filename in ["pouya-hosseini-profile-roomy.webp","pouya-hosseini-profile-roomy-480.webp","reverie-cover.webp"]+[v for a in variants.values() for v in a[:2]]:
    p=Path(filename)
    print(f"{filename}: {p.stat().st_size:,} bytes")
    with Image.open(p) as image:
        image.verify()
for path in ROOT.glob("*.html"):
    for match in re.finditer(r'<script type="application/ld\+json">([\s\S]*?)</script>',path.read_text(encoding="utf-8")):
        json.loads(match.group(1))
