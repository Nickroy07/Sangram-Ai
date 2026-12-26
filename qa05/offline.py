"""Run the backend tests with all outbound sockets disabled."""
import socket
import sys

import pytest


def offline(*args, **kwargs):
    raise AssertionError("No external connections in backend QA")


socket.socket.connect = socket.socket.connect_ex = offline
sys.path.insert(0, ".")
raise SystemExit(pytest.main(["-q", "--tb=short", *sys.argv[1:]]))
