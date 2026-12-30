"""把羊角屠夫从她自己的网页（../horned-butcher/index.html，只读）取成 assets/her.json + her.bin + 贴图。

    python tools/export_her.py

所有顶点都写成站立姿势下的世界坐标，骨架和权重由 src/rig.js 决定。her.bin 是小端 float32，每个部件依次是
位置(3n) 颜色(3n，线性) 贴图坐标(2n)。
"""
import base64, json, os, re, shutil, struct, subprocess

HERE = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
SRC = os.path.join(HERE, "..", "horned-butcher")
WORK = os.path.join(HERE, "work", "export")
CHROME = r"C:\Program Files\Google\Chrome\Application\chrome.exe"
END = "frame();\n}\n</script>"

JS = r"""{const rig=window.rig(),names=Object.keys(rig.bones),objs=names.map(n=>rig.bones[n]);rig.root.updateMatrixWorld(true);
const inv=rig.root.matrixWorld.clone().invert(),out={parts:[],pictures:rig.pictures,joints:{}},v=V();
objs.forEach((o,i)=>{out.joints[names[i]]=v.setFromMatrixPosition(o.matrixWorld).applyMatrix4(inv).toArray().map(x=>+x.toFixed(5))});
const r5=x=>+x.toFixed(5);out.turns={};for(const n of ['knife','rod']){const q=new T.Quaternion();rig.bones[n].getWorldQuaternion(q);out.turns[n]=q.toArray().map(r5)}
rig.root.traverse(o=>{if(!o.isMesh||o.userData.ink)return;let q=o,vis=true;while(q&&q!==rig.root){vis=vis&&q.visible;q=q.parent}if(!vis&&!o.userData.sheet)return;
 q=o;while(q&&!objs.includes(q))q=q.parent;const l=rig.loose.find(l=>l.a===o.geometry.attributes.position),leg=legs.findIndex(L=>L.skin.some(s=>s.a===o.geometry.attributes.position)),
 g=o.geometry,base=l?l.base:leg>=0?legs[leg].skin.find(s=>s.a===g.attributes.position).base:g.attributes.position.array,m=inv.clone().multiply(o.matrixWorld),idx=g.index?Array.from(g.index.array):Array.from({length:base.length/3},(_,i)=>i),c=g.attributes.color,u=g.attributes.uv,p=[],C=[],U=[];
 for(const i of idx){v.fromArray(base,i*3).applyMatrix4(m);p.push(r5(v.x),r5(v.y),r5(v.z));C.push(...(c?[c.getX(i),c.getY(i),c.getZ(i)]:[1,1,1]).map(r5));U.push(...(u?[u.getX(i),u.getY(i)]:[-1,-1]).map(r5))}
 out.parts.push({bone:names[objs.indexOf(q)],name:o.userData.name||null,sheet:o.userData.sheet||null,worn:!!o.userData.worn,lit:!(o.material.isMeshBasicMaterial),kind:l?l.kind:null,leg,boot:leg>=0&&!!legs[leg].skin.find(s=>s.a===g.attributes.position).boot,n:idx.length,p,C,U})});
out.worn=sheetCv.toDataURL('image/webp',.92);out.legs=legs.map(l=>({H:l.H.toArray(),K:l.K.toArray(),A:l.A.toArray(),turn:l.turn}));out.arms=arms.map(a=>({s:a.s,S:a.S.toArray(),E:a.E.toArray(),W:a.W.toArray()}));out.skull=skull;
const e=document.createElement('pre');e.id='rigged';e.textContent='@@'+JSON.stringify(out)+'@@';document.body.append(e)}"""


def main():
    os.makedirs(WORK, exist_ok=True)
    shutil.copy(os.path.join(SRC, "work", "three.min.js"), WORK)
    page = open(os.path.join(SRC, "index.html"), encoding="utf-8").read()
    assert END in page
    page = page.replace("https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js", "three.min.js").replace(END, JS + "\n}\n</script>")
    path = os.path.abspath(os.path.join(WORK, "page.html"))
    open(path, "w", encoding="utf-8").write(page)
    r = subprocess.run([CHROME, "--headless=new", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--allow-file-access-from-files",
                        "--user-data-dir=" + os.path.abspath(os.path.join(WORK, "chrome")), "--window-size=120,160", "--virtual-time-budget=300",
                        "--dump-dom", "file:///" + path.replace("\\", "/")], capture_output=True, timeout=55)
    m = re.search(r'id="rigged">@@(.*?)@@', r.stdout.decode("utf-8", "replace"), re.S)
    if not m:
        raise SystemExit("页面没有给出数据\n" + r.stderr.decode("utf-8", "replace")[-1500:])
    d = json.loads(m.group(1))
    A = os.path.join(HERE, "assets")
    blob, at = bytearray(), 0
    for p in d["parts"]:
        p["at"] = len(blob) // 4
        for k in ("p", "C", "U"):
            a = p.pop(k)
            blob += struct.pack("<%df" % len(a), *a)
    open(os.path.join(A, "her.bin"), "wb").write(blob)
    img = lambda url, f: open(os.path.join(A, f), "wb").write(base64.b64decode(url.split(",", 1)[1]))
    img(d.pop("worn"), "worn.webp")
    pics = d.pop("pictures")
    for n, u in pics.items():
        if n != "worn":
            img(u, n + ".png")
    json.dump(d, open(os.path.join(A, "her.json"), "w"), separators=(",", ":"))
    for p in d["parts"]:
        print(p["n"] // 3, {k: v for k, v in p.items() if v not in (None, False, -1) and k not in ("n", "at")})
    print(json.dumps(d["joints"]))
    print({k: d[k] for k in ("legs", "arms")})


if __name__ == "__main__":
    main()
