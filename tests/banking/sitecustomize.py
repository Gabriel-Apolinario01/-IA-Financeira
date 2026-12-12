"""Installed on PYTHONPATH only in the HTTP test process."""
import os
import sys


def local_only(event, args):
    if event in ("socket.connect", "socket.getaddrinfo"):
        address = args[1] if event == "socket.connect" else args[0]
        host = address[0] if isinstance(address, tuple) else address
        if host and host not in ("127.0.0.1", "::1", "localhost"):
            with open(os.environ["LAS_TEST_NETWORK_LOG"], "a", encoding="ascii") as log:
                log.write("external connection attempted\n")
            raise RuntimeError("Non-loopback connection in synthetic test")


sys.addaudithook(local_only)
