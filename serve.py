#!/usr/bin/env python3
"""Serve docs/ over HTTPS on the local network, for testing on phones.

Browsers only allow the camera and motion sensors on https:// pages, so this
creates a self-signed certificate (in .cert/, outside the served folder).
"""
import functools
import http.server
import pathlib
import socket
import ssl
import subprocess
import sys

ROOT = pathlib.Path(__file__).resolve().parent
PORT = int(sys.argv[1]) if len(sys.argv) > 1 else 8443


def lan_ip():
    with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as s:
        try:
            s.connect(("192.0.2.1", 9))  # UDP: picks a route, sends nothing
            return s.getsockname()[0]
        except OSError:
            return "127.0.0.1"


def certificate(ip):
    folder = ROOT / ".cert"
    folder.mkdir(mode=0o700, exist_ok=True)
    cert, key = folder / f"{ip}.pem", folder / f"{ip}.key"
    if not cert.exists():
        subprocess.run(
            ["openssl", "req", "-x509", "-newkey", "rsa:2048", "-nodes", "-days", "365",
             "-subj", "/CN=ar-fireworks", "-addext", f"subjectAltName=IP:{ip},IP:127.0.0.1,DNS:localhost",
             "-keyout", str(key), "-out", str(cert)],
            check=True, capture_output=True)
    return cert, key


class Handler(http.server.SimpleHTTPRequestHandler):
    extensions_map = {**http.server.SimpleHTTPRequestHandler.extensions_map, ".js": "text/javascript"}

    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()


class Server(http.server.ThreadingHTTPServer):
    # Handshake in the worker thread, so one stalled phone cannot block the rest.
    def finish_request(self, request, client_address):
        request.settimeout(30)
        try:
            tls = context.wrap_socket(request, server_side=True)
        except OSError:
            return  # e.g. the browser rejected the certificate
        with tls:
            super().finish_request(tls, client_address)


ip = lan_ip()
context = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
context.load_cert_chain(*certificate(ip))
server = Server(("0.0.0.0", PORT), functools.partial(Handler, directory=str(ROOT / "docs")))
print(f"Open on your phone (same Wi-Fi): https://{ip}:{PORT}/", flush=True)
try:
    server.serve_forever()
except KeyboardInterrupt:
    pass
