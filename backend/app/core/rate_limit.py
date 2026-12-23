from slowapi import Limiter
from slowapi.util import get_remote_address

# Global generous limit of 500 requests per minute per IP to protect the server without disrupting normal workflow
limiter = Limiter(key_func=get_remote_address, default_limits=["500/minute"])
