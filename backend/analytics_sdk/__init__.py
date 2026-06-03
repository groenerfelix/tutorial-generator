"""Copy-pasteable Python SDK for the analytics service."""

from backend.analytics_sdk import fastapi_middleware
from backend.analytics_sdk import flask_middleware
from backend.analytics_sdk.client import ActiveSpan
from backend.analytics_sdk.client import EventCode
from backend.analytics_sdk.client import EventType
from backend.analytics_sdk.client import SDK_READY
from backend.analytics_sdk.client import end_span
from backend.analytics_sdk.client import enqueue_payload
from backend.analytics_sdk.client import generate_span_id
from backend.analytics_sdk.client import generate_trace_id
from backend.analytics_sdk.client import log_event
from backend.analytics_sdk.client import log_exception
from backend.analytics_sdk.client import log_http_request
from backend.analytics_sdk.client import shutdown_worker
from backend.analytics_sdk.client import start_span
from backend.analytics_sdk.client import start_worker
from backend.analytics_sdk.client import trace_span


__all__ = [
    "ActiveSpan",
    "EventCode",
    "EventType",
    "SDK_READY",
    "end_span",
    "enqueue_payload",
    "fastapi_middleware",
    "flask_middleware",
    "generate_span_id",
    "generate_trace_id",
    "log_event",
    "log_exception",
    "log_http_request",
    "shutdown_worker",
    "start_span",
    "start_worker",
    "trace_span"
]
