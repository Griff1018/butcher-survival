"""收测试页拍好的图存盘，只认本机、只写指定的文件夹。  python tools/icons_save.py assets/pad 8791"""
import http.server, os, re, sys

OUT = sys.argv[1]; os.makedirs(OUT, exist_ok=True)


class H(http.server.BaseHTTPRequestHandler):
    def do_POST(self):
        n = self.path[1:]; ok = re.fullmatch(r"[a-z0-9_]+\.(png|webp)", n) and self.headers.get("Origin", "").startswith("http://localhost:")
        b = self.rfile.read(int(self.headers["Content-Length"]))
        if ok:
            open(os.path.join(OUT, n), "wb").write(b)
        self.send_response(200 if ok else 403); self.send_header("Access-Control-Allow-Origin", "http://localhost:8790"); self.end_headers()

    def log_message(self, *a):
        pass


http.server.HTTPServer(("127.0.0.1", int(sys.argv[2])), H).serve_forever()
