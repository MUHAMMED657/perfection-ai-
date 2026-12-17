import json
import mimetypes
import webbrowser
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.error import HTTPError, URLError
from urllib.request import Request, urlopen
from urllib.parse import urlsplit


ROOT = Path(__file__).resolve().parent
OLLAMA_URL = "http://127.0.0.1:11434"
FILES = {
    "/": "index.html",
    "/index.html": "index.html",
    "/style.css": "style.css",
    "/index.js": "index.js",
}


class PerfectionHandler(BaseHTTPRequestHandler):
    server_version = "PerfectionLocal/1.0"

    def send_json(self, status, payload):
        body = json.dumps(payload).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        path = urlsplit(self.path).path
        if path == "/api/status":
            self.status()
            return

        filename = FILES.get(path)
        if filename is None:
            self.send_error(404, "Not found")
            return

        content = (ROOT / filename).read_bytes()
        content_type = mimetypes.guess_type(filename)[0] or "application/octet-stream"
        if content_type.startswith("text/") or content_type in ("application/javascript",):
            content_type += "; charset=utf-8"
        self.send_response(200)
        self.send_header("Content-Type", content_type)
        self.send_header("Content-Length", str(len(content)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(content)

    def status(self):
        try:
            with urlopen(OLLAMA_URL + "/api/tags", timeout=2) as response:
                data = json.loads(response.read().decode("utf-8"))
            models = [
                {"name": item["name"]}
                for item in data.get("models", [])
                if isinstance(item, dict) and isinstance(item.get("name"), str)
            ]
            self.send_json(200, {"ollama": True, "models": models})
        except (URLError, TimeoutError, ValueError, OSError):
            self.send_json(200, {"ollama": False, "models": []})

    def do_POST(self):
        if urlsplit(self.path).path != "/api/chat":
            self.send_error(404, "Not found")
            return

        try:
            content_length = int(self.headers.get("Content-Length", "0"))
            if content_length <= 0 or content_length > 2_000_000:
                self.send_json(413, {"error": "The chat request is empty or too large."})
                return

            payload = json.loads(self.rfile.read(content_length).decode("utf-8"))
            if not isinstance(payload, dict):
                self.send_json(400, {"error": "The chat request must be a JSON object."})
                return
            model = payload.get("model")
            messages = payload.get("messages")
            if not isinstance(model, str) or not model.strip():
                self.send_json(400, {"error": "Choose an installed Ollama model in Settings."})
                return
            if not isinstance(messages, list) or not messages:
                self.send_json(400, {"error": "The chat needs at least one message."})
                return
            if not all(
                isinstance(message, dict)
                and message.get("role") in ("system", "user", "assistant")
                and isinstance(message.get("content"), str)
                for message in messages
            ):
                self.send_json(400, {"error": "Each chat message needs a valid role and text."})
                return

            request_body = json.dumps({
                "model": model,
                "messages": messages,
                "stream": True,
                "keep_alive": "30m",
                "think": False,
                "options": {
                    "num_predict": 192,
                    "temperature": 0.6,
                },
            }).encode("utf-8")
            request = Request(
                OLLAMA_URL + "/api/chat",
                data=request_body,
                headers={"Content-Type": "application/json"},
                method="POST",
            )
            with urlopen(request, timeout=180) as response:
                self.send_response(200)
                self.send_header("Content-Type", "application/x-ndjson; charset=utf-8")
                self.send_header("Cache-Control", "no-store")
                self.send_header("Connection", "close")
                self.end_headers()
                for line in response:
                    self.wfile.write(line)
                    self.wfile.flush()
        except HTTPError as error:
            try:
                details = json.loads(error.read().decode("utf-8"))
                message = details.get("error", "Ollama could not complete the request.")
            except (ValueError, AttributeError):
                message = "Ollama could not complete the request."
            self.send_json(502, {"error": message})
        except URLError:
            self.send_json(503, {
                "error": "Ollama is not running. Start Ollama and check the setup steps in Settings."
            })
        except (UnicodeDecodeError, ValueError, TypeError):
            self.send_json(400, {"error": "The chat request was not valid JSON."})
        except TimeoutError:
            self.send_json(504, {"error": "The model took too long to answer. Try a smaller model."})

    def log_message(self, format_string, *args):
        print("%s - %s" % (self.address_string(), format_string % args))


def main():
    address = ("127.0.0.1", 8765)
    server = ThreadingHTTPServer(address, PerfectionHandler)
    print("Perfection AI is running at http://127.0.0.1:8765")
    print("Keep this window open. Press Ctrl+C to stop the app.")
    webbrowser.open("http://127.0.0.1:8765/")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nStopping Perfection AI.")
    finally:
        server.server_close()


if __name__ == "__main__":
    main()
