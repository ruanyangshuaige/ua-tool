"""Run the prebuilt demo on loopback and launch the browser. No external dependencies."""
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from functools import partial
import threading
import webbrowser
import sys

root = Path(__file__).resolve().parent / 'dist'
if not (root / 'index.html').is_file():
    print('Missing dist/index.html. Extract the complete UA Tool ZIP.')
    sys.exit(1)
url = 'http://localhost:4179/'
try:
    server = ThreadingHTTPServer(('127.0.0.1', 4179), partial(SimpleHTTPRequestHandler, directory=str(root)))
except OSError as exc:
    print(f'Cannot start port 4179: {exc}. Stop the old UA Tool server and try again.')
    sys.exit(1)
print(f'UA Tool is running: {url}\nKeep this window open. Ctrl+C stops the server.', flush=True)
if '--no-browser' not in sys.argv:
    threading.Timer(0.2, lambda: webbrowser.open(url)).start()
try:
    server.serve_forever()
except KeyboardInterrupt:
    print('\nUA Tool stopped.')
finally:
    server.server_close()
