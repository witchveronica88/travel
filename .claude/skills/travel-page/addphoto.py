"""사진 한 장을 카드에 넣는다: 가로 400px WebP로 줄여 <여행>/photos/<카드 id>.webp로 두고, 설명과 출처를 photos.json에 적고, 페이지를 다시 만든다.

무료 사진 찾기:  python3 .claude/skills/travel-page/addphoto.py kyoto --find kinkakuji ["찾을 말" …]
                 (위키미디어 커먼스에서 후보를 찾아 번호 붙은 그림 한 장으로 만든다. 그림을 열어 보고 고른다)
고른 것 넣기:    python3 .claude/skills/travel-page/addphoto.py kyoto kinkakuji --pick 3 --alt "연못에 비친 금각사"
                 (작가와 라이선스는 저절로 적힌다)
받은 사진 넣기:  python3 .claude/skills/travel-page/addphoto.py kyoto kinkakuji 사진.jpg --alt "…" --credit "파일 이름 (작가)" --license "CC BY-SA 4.0"

사진 이름이 카드 id와 같으면 그 카드에 저절로 붙는다. 일정 카드에만 쓸 사진은 아무 이름으로 넣고 trip.js 카드에 photo: '그 이름'을 적는다.
이스탄불 · 해남(옛 방식 페이지)은 old/addphoto.py가 대신 한다."""
import io, json, os, re, subprocess, sys, tempfile, time, urllib.parse
from PIL import Image, ImageDraw, ImageFont, ImageOps

HERE = os.path.dirname(os.path.abspath(__file__))
args = sys.argv[1:]
if len(args) < 2:
    sys.exit(__doc__)
trip = args.pop(0)
root = trip if os.path.exists(os.path.join(trip, "trip.js")) else os.path.join(HERE, "../../..", trip)
if not os.path.exists(os.path.join(root, "trip.js")):
    os.chdir(os.path.join(HERE, "../../.."))
    sys.exit(subprocess.call([sys.executable, os.path.join(HERE, "old/addphoto.py"), trip, *args]))


def opt(name):
    if name not in args:
        return None
    i = args.index(name)
    value = args[i + 1] if i + 1 < len(args) else sys.exit(f"{name} 뒤에 값을 적는다")
    del args[i:i + 2]
    return value


def curl(url, tries=5, must=True):
    """너무 자주 불렀거나(429) 검색이 붐비면 알려 준 시간만큼 쉬었다 다시 받는다. must가 아니면 못 받았을 때 None을 준다."""
    for left in range(tries, 0, -1):
        r = subprocess.run(["curl", "-sL", "--compressed", "-m", "30", "-A", "FamilyTravelPage/1.0", "-w", "\n%{http_code} %header{retry-after}", url], capture_output=True)
        body, _, tail = r.stdout.rpartition(b"\n")
        code, *rest = tail.decode().split()
        busy = b'"error"' in body[:200] and b"busy" in body[:400]
        if code == "200" and not busy:
            return body
        if left > 1:
            time.sleep(min(int(rest[0]) + 1 if rest and rest[0].isdigit() else 8, 60))
    if not must:
        return None
    sys.exit(f"받지 못했다({'검색이 붐빈다' if busy else code}). 몇 분 뒤 다시 하거나 뮤즈에게 부탁한다 → {url[:80]}")


tmp = os.path.join(tempfile.gettempdir(), "travel-photos", os.path.basename(os.path.normpath(root)))
free = re.compile(r"^(cc0|public domain|pd|cc[ -]by(-sa)?[ -]\d|cc by(-sa)?$)", re.I)

if args[0] == "--find":
    card = args[1]
    js = "const d=require(process.argv[1]).load(process.argv[2]),c=d.by[process.argv[3]]||{};console.log(JSON.stringify({title:c.title||'',local:c.local||'',pos:c.tab==='장소'?c.pos:null,lang:(c.lang||d.trip.lang).split('-')[0]}))"
    info = json.loads(subprocess.run(["node", "-e", js, os.path.join(HERE, "lib.js"), root, card], capture_output=True, text=True, check=True).stdout)
    words = args[2:] or [w for w in (info["local"] or info["title"],) if w]
    quote, tail = urllib.parse.quote, "w/api.php?action=query&format=json&prop=imageinfo&iiprop=url|extmetadata|size|mime&iiurlwidth=400&"
    commons = "https://commons.wikimedia.org/" + tail
    asks = [commons + f"generator=search&gsrnamespace=6&gsrlimit=30&gsrsearch={quote(' OR '.join(words) + ' filetype:bitmap')}"]
    # 검색이 붐비거나 없으면: 같은 이름의 사진 묶음 → 그 이름의 위키백과 글에 실린 사진 → 그 자리에서 찍은 사진
    asks += [commons + f"generator=categorymembers&gcmtype=file&gcmlimit=50&gcmtitle={quote('Category:' + w)}" for w in words[:2]]
    asks += [f"https://{lang}.wikipedia.org/{tail}generator=images&gimlimit=50&redirects=1&titles={quote(words[0])}" for lang in dict.fromkeys((info["lang"], "en"))]
    if info["pos"]:
        asks.append(commons + f"generator=geosearch&ggsnamespace=6&ggslimit=30&ggsradius=400&ggscoord={info['pos'][0]}|{info['pos'][1]}")
    found, blocked = [], 0
    for ask in asks:
        body = curl(ask, 2, must=False)
        blocked += body is None
        pages = json.loads(body or "{}").get("query", {}).get("pages", {})
        for p in sorted(pages.values(), key=lambda p: p.get("index", 0)):
            i = (p.get("imageinfo") or [{}])[0]
            meta = {k: re.sub(r"<[^>]+>|\s+", " ", str(v.get("value", ""))).strip() for k, v in i.get("extmetadata", {}).items()}
            # 자유 라이선스, 가로 사진, 600px 이상만
            if i.get("thumburl") and i.get("mime") in ("image/jpeg", "image/png", "image/webp") and free.match(meta.get("LicenseShortName", "")) and i["width"] >= max(600, i["height"]):
                found.append({"name": p["title"].split(":", 1)[1], "thumb": i["thumburl"], "author": re.sub(r"^No machine-readable author provided\.\s*(.*?)\s*assumed.*$", r"\1", meta.get("Artist", ""))[:60], "license": meta["LicenseShortName"]})
        if found:
            break
    found = found[:12]
    if not found and blocked:
        sys.exit("사진 사이트가 붐벼 찾지 못했다. 몇 분 뒤 다시 하거나 뮤즈에게 부탁한다")
    if not found:
        sys.exit(f"쓸 수 있는 사진이 없다 → {', '.join(words)}. 다른 말(영어 · 현지어 이름, 대표 음식 이름)로 다시 찾거나 뮤즈에게 부탁한다")
    os.makedirs(tmp, exist_ok=True)
    sheet = Image.new("RGB", (4 * 300, -(-len(found) // 4) * 225), "#222")
    font = ImageFont.load_default(28)
    for n, f in enumerate(found):
        raw = curl(f["thumb"])
        f["file"] = os.path.join(tmp, f"{card}-{n + 1}.img")
        open(f["file"], "wb").write(raw)
        x, y = n % 4 * 300, n // 4 * 225
        sheet.paste(ImageOps.fit(Image.open(io.BytesIO(raw)).convert("RGB"), (296, 221)), (x, y))
        ImageDraw.Draw(sheet).rectangle((x, y, x + 44, y + 36), fill="#000")
        ImageDraw.Draw(sheet).text((x + 6, y + 2), str(n + 1), fill="#fff", font=font)
        print(f"  {n + 1}. {f['name']} ({f['author']}) {f['license']}")
        time.sleep(0.3)
    json.dump(found, open(os.path.join(tmp, card + ".json"), "w"), ensure_ascii=False)
    sheet.save(os.path.join(tmp, card + ".png"))
    print(f"\n그림을 열어 보고 고른다: {os.path.join(tmp, card + '.png')}")
    sys.exit()

name, alt, credit, license_, pick = args.pop(0), opt("--alt"), opt("--credit"), opt("--license"), opt("--pick")
if not re.fullmatch(r"[a-z0-9][a-z0-9-]*", name):
    sys.exit(f"사진 이름은 카드 id처럼 영문 소문자 · 숫자 · - 로 쓴다 → {name}")
if pick:
    f = json.load(open(os.path.join(tmp, name + ".json")))[int(pick) - 1]
    src, credit, license_ = f["file"], f"{f['name']} ({f['author']})", f["license"]
else:
    src = args.pop(0) if args else sys.exit("사진 파일이나 --pick 번호를 적는다")
if not alt or not credit:
    sys.exit("--alt(무엇이 보이는지 한 줄)와 --credit(파일 이름과 작가. 가족이 찍었으면 '가족 사진')을 적는다")

im = ImageOps.exif_transpose(Image.open(src)).convert("RGB")  # 위치 정보 같은 꼬리표는 저장할 때 빠진다
if im.width > 400:
    im = im.resize((400, round(im.height * 400 / im.width)), Image.LANCZOS)
quality, buf = 75, io.BytesIO()
im.save(buf, "WEBP", quality=quality)
while buf.tell() > 60_000 and quality > 40:  # 한 장에 60KB를 넘지 않게
    quality -= 10
    buf = io.BytesIO()
    im.save(buf, "WEBP", quality=quality)
os.makedirs(os.path.join(root, "photos"), exist_ok=True)
open(os.path.join(root, "photos", name + ".webp"), "wb").write(buf.getvalue())
book = os.path.join(root, "photos", "photos.json")
data = json.load(open(book, encoding="utf-8")) if os.path.exists(book) else {}
data[name] = {"alt": alt, "credit": credit, "license": license_ or "", **({"tall": True} if im.height > im.width else {})}
with open(book, "w", encoding="utf-8") as out:  # 한 장에 한 줄
    out.write("{\n" + ",\n".join(json.dumps(k) + ": " + json.dumps(data[k], ensure_ascii=False) for k in sorted(data)) + "\n}\n")
print(f"photos/{name}.webp {im.width}×{im.height} {buf.tell() // 1024}KB · {credit} · {license_ or ''}")
subprocess.run(["node", os.path.join(HERE, "build.js"), root, "--quiet"])
