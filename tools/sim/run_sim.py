"""Simulator za uravnoteženje: igra z resnično kodo igre v brskalniku brez izrisa.
uporaba: python3 tools/sim/run_sim.py index.html [slog=povprecen] [dni=120] [omejitev_s=600]
Potrebuje: pip install playwright && playwright install chromium (ali sistemski Chrome)."""
import asyncio, functools, http.server, threading, json, os, sys
from playwright.async_api import async_playwright
SRC = os.path.abspath(sys.argv[1] if len(sys.argv) > 1 else 'index.html')
STYLE = sys.argv[2] if len(sys.argv) > 2 else 'povprecen'
DAYS = float(sys.argv[3]) if len(sys.argv) > 3 else 120
LIMIT = float(sys.argv[4]) if len(sys.argv) > 4 else 600
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Q, directory=os.path.dirname(SRC)))
threading.Thread(target=srv.serve_forever, daemon=True).start()
BOT = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'bot.js'), encoding='utf-8').read()
async def main():
    async with async_playwright() as p:
        exe = '/usr/bin/google-chrome' if os.path.exists('/usr/bin/google-chrome') else None
        b = await p.chromium.launch(executable_path=exe, args=['--no-sandbox', '--disable-dev-shm-usage'])
        pg = await b.new_page()
        pg.on('console', lambda m: print(m.text, file=sys.stderr, flush=True) if m.text.startswith('CURVE') else None)
        await pg.add_init_script("localStorage.clear(); localStorage.setItem('ct_lang','sl');")
        await pg.goto(f'http://127.0.0.1:{srv.server_address[1]}/' + os.path.basename(SRC))
        await pg.wait_for_timeout(1500)
        # ustavi izris (hitrejša simulacija)
        await pg.evaluate("CT.Game.state.settings.speed = 0; CT.Render.draw = function(){};")
        await pg.add_script_tag(content=BOT)
        r = await pg.evaluate(f"window.__bot.run('{STYLE}', {DAYS}, {int(LIMIT*1000)})")
        print(json.dumps(r, ensure_ascii=False, indent=1))
        await b.close()
asyncio.run(main())
