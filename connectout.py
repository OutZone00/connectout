#!/usr/bin/env python3
"""ConnectOut Lite: control a Linux PC from a phone browser over the LAN."""
import json, os, secrets, shutil, subprocess, sys, threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qs, urlparse

HOST = os.environ.get("CO_HOST", "0.0.0.0")
PORT = int(os.environ.get("CO_PORT", 8443))
PUBLIC_BASE_URL = os.environ.get("PUBLIC_BASE_URL", "").rstrip("/")
TOKEN = secrets.token_urlsafe(16)
CONF = Path.home() / ".config/connectout"
INBOX = Path.home() / "Downloads/ConnectOut"
OUTBOX = Path.home() / "ConnectOut-Send"
BUS, OBJ = "org.freedesktop.portal.Desktop", "/org/freedesktop/portal/desktop"
KEYS = {"enter": 0xff0d, "back": 0xff08, "left": 0xff51, "right": 0xff53, "esc": 0xff1b,
        "f5": 0xffc2, "play": 0x1008ff14, "next": 0x1008ff17, "prev": 0x1008ff16,
        "volup": 0x1008ff13, "voldown": 0x1008ff11}
ring = threading.Event()
remote = None


class Remote:
    """Pointer and keyboard through the RemoteDesktop portal (GNOME, KDE)."""
    def __init__(self):
        from gi.repository import Gio, GLib
        self.Gio, self.GLib = Gio, GLib
        self.bus = Gio.bus_get_sync(Gio.BusType.SESSION)
        self.s = self.request("CreateSession", "(a{sv})", (),
                              {"session_handle_token": GLib.Variant("s", "connectout")})["session_handle"]
        saved = CONF / "portal_token"
        opts = {"types": GLib.Variant("u", 3), "persist_mode": GLib.Variant("u", 2)}
        if saved.exists():
            opts["restore_token"] = GLib.Variant("s", saved.read_text())
        self.request("SelectDevices", "(oa{sv})", (self.s,), opts)
        result = self.request("Start", "(osa{sv})", (self.s, ""), {})
        if "restore_token" in result:
            saved.write_text(result["restore_token"])

    def call(self, method, sig, args):
        self.bus.call_sync(BUS, OBJ, "org.freedesktop.portal.RemoteDesktop", method,
                           self.GLib.Variant(sig, args), None, self.Gio.DBusCallFlags.NONE, -1, None)

    def request(self, method, sig, args, opts):
        token = "co" + secrets.token_hex(4)
        opts["handle_token"] = self.GLib.Variant("s", token)
        sender = self.bus.get_unique_name()[1:].replace(".", "_")
        loop, out = self.GLib.MainLoop(), []
        def done(*a):
            out.extend(a[5].unpack())
            loop.quit()
        sub = self.bus.signal_subscribe(BUS, "org.freedesktop.portal.Request", "Response",
                                        f"{OBJ}/request/{sender}/{token}", None,
                                        self.Gio.DBusSignalFlags.NONE, done)
        self.call(method, sig, (*args, opts))
        loop.run()
        self.bus.signal_unsubscribe(sub)
        if out[0]:
            raise RuntimeError("permission denied")
        return out[1]

    def press(self, method, code):
        for state in (1, 0):
            self.call(method, "(oa{sv}iu)", (self.s, {}, code, state))

    def handle(self, m):
        if "move" in m:
            self.call("NotifyPointerMotion", "(oa{sv}dd)", (self.s, {}, *map(float, m["move"])))
        elif "click" in m:
            self.press("NotifyPointerButton", int(m["click"]))
        elif "scroll" in m:
            self.call("NotifyPointerAxisDiscrete", "(oa{sv}ui)", (self.s, {}, 0, int(m["scroll"])))
        elif "key" in m:
            self.press("NotifyKeyboardKeysym", KEYS[m["key"]])
        else:
            for ch in m["text"][:2000]:
                n = ord(ch)
                self.press("NotifyKeyboardKeysym", 0xff0d if ch == "\n" else n if n < 256 else 0x01000000 + n)


PAGE = """<!doctype html><meta charset=utf-8><meta name=viewport content="width=device-width,initial-scale=1"><title>ConnectOut</title>
<style>body{font:16px system-ui;margin:12px;background:#111;color:#eee}button,textarea,input{font:inherit;padding:12px;margin:3px;border:0;border-radius:10px;background:#2b2b35;color:#eee}textarea,#kb{width:100%;box-sizing:border-box;margin:3px 0}#pad{height:35vh;border:2px dashed #555;border-radius:14px;touch-action:none}</style>
<h3>ConnectOut <small id=st></small></h3><div id=pad></div>
<button data-c=272>Left click</button><button data-c=273>Right click</button><button data-s=-3>▲</button><button data-s=3>▼</button>
<input id=kb placeholder="Type text for the PC" autocapitalize=off><button id=type>Type it</button><button data-k=enter>Enter</button><button data-k=back>⌫</button>
<h4>Slides and media</h4><button data-k=f5>Start</button><button data-k=left>◀</button><button data-k=right>▶</button><button data-k=esc>End</button><br>
<button data-k=prev>⏮</button><button data-k=play>⏯</button><button data-k=next>⏭</button><button data-k=voldown>Vol −</button><button data-k=volup>Vol +</button>
<h4>Clipboard</h4><textarea id=clip rows=3></textarea><button id=push>Send to PC</button><button id=pull>Get from PC</button>
<h4>Send to PC</h4><input type=file id=up multiple><h4>From PC</h4><div id=list></div>
<script>
const T=location.hash.slice(1),$=i=>document.getElementById(i);
async function api(p,o={}){const r=await fetch(p,{...o,headers:{'X-Token':T}});if(!r.ok){const e=await r.json().catch(()=>({}));$('st').textContent=e.error||r.status;throw Error()}return r}
const post=(p,o)=>api(p,{method:'POST',body:JSON.stringify(o)});
document.querySelectorAll('[data-k],[data-c],[data-s]').forEach(b=>b.onclick=()=>{const d=b.dataset;post('/input',d.k?{key:d.k}:d.c?{click:+d.c}:{scroll:+d.s})});
let last,dx=0,dy=0,busy=false,moved=0;const pad=$('pad');
pad.onpointerdown=e=>{last=e;moved=0;pad.setPointerCapture(e.pointerId)};
pad.onpointermove=e=>{if(!last)return;const x=e.clientX-last.clientX,y=e.clientY-last.clientY;dx+=x*1.6;dy+=y*1.6;moved+=Math.abs(x)+Math.abs(y);last=e;flush()};
pad.onpointerup=()=>{if(moved<6)post('/input',{click:272});last=null};pad.onpointercancel=()=>last=null;
async function flush(){if(busy||!(dx||dy))return;busy=true;const m=[dx,dy];dx=dy=0;try{await post('/input',{move:m})}finally{busy=false;flush()}}
$('type').onclick=async()=>{await post('/input',{text:$('kb').value});$('kb').value=''};
$('push').onclick=async()=>{await post('/clip',{text:$('clip').value});$('st').textContent='Copied to PC'};
$('pull').onclick=async()=>{const t=(await(await api('/clip')).json()).text;$('clip').value=t;navigator.clipboard?.writeText(t).catch(()=>{})};
$('up').onchange=async e=>{for(const f of e.target.files){$('st').textContent='Sending '+f.name;await api('/upload?name='+encodeURIComponent(f.name),{method:'POST',body:f})}$('st').textContent='Sent';e.target.value=''};
async function get(n){const b=await(await api('/file?name='+encodeURIComponent(n))).blob(),a=document.createElement('a');a.href=URL.createObjectURL(b);a.download=n;a.click()}
let ac,shown='';document.addEventListener('pointerdown',()=>{ac||=new AudioContext();ac.resume()});
function beep(){navigator.vibrate?.(2000);if(!ac)return;for(let i=0;i<8;i++){const o=ac.createOscillator();o.frequency.value=1500;o.connect(ac.destination);o.start(ac.currentTime+i*.4);o.stop(ac.currentTime+i*.4+.25)}}
async function poll(){try{const b=navigator.getBattery?Math.round((await navigator.getBattery()).level*100):'';const j=await(await api('/poll?b='+b)).json();if(j.ring)beep();if(j.files.join('/')!==shown){shown=j.files.join('/');$('list').replaceChildren(...j.files.map(n=>{const x=document.createElement('button');x.textContent=n;x.onclick=()=>get(n);return x}))}}catch{}setTimeout(poll,2000)}
poll();
</script>"""


class Handler(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"
    timeout = 60
    battery = None

    def log_message(self, *args):
        pass

    def reply(self, data, code=200, ctype="application/json"):
        body = data if isinstance(data, bytes) else json.dumps(data).encode()
        self.send_response(code)
        self.send_header("Content-Type", ctype)
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def route(self):
        url = urlparse(self.path)
        return url.path, {k: v[0] for k, v in parse_qs(url.query).items()}

    def authed(self):
        if secrets.compare_digest(self.headers.get("X-Token", "").encode(), TOKEN.encode()):
            return True
        self.close_connection = True
        self.reply({"error": "Scan the new QR code"}, 403)

    def do_GET(self):
        path, q = self.route()
        if path == "/":
            return self.reply(PAGE.encode(), ctype="text/html; charset=utf-8")
        if not self.authed():
            return
        if path == "/poll":
            if q.get("b", "").isdigit() and q["b"] != Handler.battery:
                Handler.battery = q["b"]
                print(f"Phone battery: {q['b']}%", flush=True)
            ringing = ring.is_set()
            ring.clear()
            return self.reply({"ring": ringing, "files": sorted(p.name for p in OUTBOX.iterdir() if p.is_file())})
        if path == "/clip":
            try:
                out = subprocess.run(["wl-paste", "--no-newline", "--type", "text"], capture_output=True, timeout=5)
                return self.reply({"text": out.stdout.decode(errors="replace")})
            except (OSError, subprocess.TimeoutExpired) as e:
                return self.reply({"error": f"Clipboard: {e}"}, 500)
        file = OUTBOX / Path(q.get("name", "")).name
        if path != "/file" or not file.is_file():
            return self.reply({"error": "Not found"}, 404)
        self.send_response(200)
        self.send_header("Content-Type", "application/octet-stream")
        self.send_header("Content-Length", str(file.stat().st_size))
        self.end_headers()
        with file.open("rb") as f:
            shutil.copyfileobj(f, self.wfile)

    def do_POST(self):
        if not self.authed():
            return
        path, q = self.route()
        size = int(self.headers.get("Content-Length", 0))
        if path == "/upload":
            name = Path(q.get("name", "")).name.lstrip(".") or "file"
            dest, i = INBOX / name, 1
            while dest.exists():
                dest, i = INBOX / f"{i}-{name}", i + 1
            with dest.open("xb") as f:
                while size > 0 and (chunk := self.rfile.read(min(size, 65536))):
                    f.write(chunk)
                    size -= len(chunk)
            if size:
                dest.unlink()
                self.close_connection = True
                return self.reply({"error": "Upload interrupted"}, 400)
            print(f"Received {dest}", flush=True)
            return self.reply({})
        if size > 1_000_000:
            self.close_connection = True
            return self.reply({"error": "Too large"}, 413)
        try:
            msg = json.loads(self.rfile.read(size))
            if path == "/clip":
                subprocess.run(["wl-copy"], input=msg["text"].encode(), timeout=5, check=True,
                               stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
            elif path == "/input" and remote:
                remote.handle(msg)
            else:
                return self.reply({"error": "Input is off on the PC"}, 503)
            self.reply({})
        except Exception as e:
            self.reply({"error": str(e)}, 500)


def main():
    global remote
    for folder in (CONF, INBOX, OUTBOX):
        folder.mkdir(parents=True, exist_ok=True)
    try:
        remote = Remote()
    except Exception as e:
        print(f"Touchpad and keyboard off: {e}")
    server = ThreadingHTTPServer((HOST, PORT), Handler)
    if PUBLIC_BASE_URL:
        url = f"{PUBLIC_BASE_URL}/#{TOKEN}"
        if shutil.which("qrencode"):
            subprocess.run(["qrencode", "-t", "ANSIUTF8", url])
        print(f"Scan with your phone: {url}")
    else:
        print("Set PUBLIC_BASE_URL to an HTTPS address to generate a phone QR code.")
    print(f"Type 'ring' + Enter to find your phone. Files to share go in {OUTBOX}. Ctrl+C quits.", flush=True)
    threading.Thread(target=lambda: [ring.set() for line in sys.stdin if line.strip() == "ring"], daemon=True).start()
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass


if __name__ == "__main__":
    main()
