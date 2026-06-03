import dataclasses
import datetime
import functools
import inspect
import json
import logging
import os
import queue
import socket
import threading
import traceback
import typing
import urllib.error
import urllib.request
import uuid
from enum import StrEnum

from backend.analytics_sdk import context


SDK_VERSION = "0.1.0"
SEND_TIMEOUT_SECONDS = 5
QUEUE_MAX_SIZE = int(os.environ.get("ANALYTICS_QUEUE_MAX_SIZE", "1000"))
QUEUE_GET_TIMEOUT_SECONDS = 0.25
WORKER_JOIN_TIMEOUT_SECONDS = 5
EVENTS_PATH = "/api/events"
HTTP_REQUESTS_PATH = "/api/http-requests"
SPANS_PATH = "/api/spans"

logger = logging.getLogger(__name__)


class EventCode(StrEnum):
    SUCCESS = "success"
    ERROR = "error"
    OTHER = "other"


class EventType(StrEnum):
    BACKEND = "backend_event"
    FRONTEND = "frontend_event"
    EXCEPTION = "exception"


@dataclasses.dataclass(frozen=True)
class ActiveSpan:
    id:str
    trace_id:str
    code:str
    started_at:datetime.datetime
    parent_span_id:str | None = None


@dataclasses.dataclass(frozen=True)
class AnalyticsConfig:
    client_id:str
    client_secret:str
    base_url:str


@dataclasses.dataclass(frozen=True)
class QueuedPayload:
    path:str
    payload:dict[str, typing.Any]
    trace_id:str
    kind:str


TELEMETRY_QUEUE:queue.Queue[QueuedPayload] = queue.Queue(maxsize = QUEUE_MAX_SIZE)
WORKER_LOCK = threading.Lock()
DROPPED_LOCK = threading.Lock()
WORKER_STOP_EVENT = threading.Event()
WORKER_THREAD:threading.Thread | None = None
DROPPED_RECORDS_TOTAL = 0
STARTUP_EVENT_ENQUEUED = False


def generate_trace_id() -> str:
    """Generate a trace id for correlating telemetry records.

    Args:
        None.

    Returns:
        A UUID string.
    """
    return str(uuid.uuid4())


def generate_span_id() -> str:
    """Generate a span id for parent-child span relationships.

    Args:
        None.

    Returns:
        A UUID string.
    """
    return str(uuid.uuid4())


def resolve_trace_id(trace_id:str | None = None) -> str:
    """Resolve an explicit, request-scoped, or generated trace id.

    Args:
        trace_id: Optional caller-provided trace id.

    Returns:
        A trace id for telemetry payloads.
    """
    return trace_id or context.get_current_trace_id() or generate_trace_id()


def log_event(
    location:str,
    type:EventType | str = EventType.BACKEND,
    details:dict[str, typing.Any] | None = None,
    trace_id:str | None = None,
    timestamp:datetime.datetime | None = None,
    code:EventCode | str | int | None = None
) -> str | None:
    """Send a point-in-time event to the analytics ingestion API.

    Args:
        location: Script, module, page, or component where the event happened.
        type: Low-cardinality event type, such as exception or backend-event.
        details: Additional structured event details.
        trace_id: Event trace id. Uses the active request trace id when omitted.
        timestamp: UTC datetime when the event happened. Defaults to now.
        code: Exception name, button id, or app-specific event code.

    Returns:
        The trace id sent with the event, or None when the SDK is disabled.
    """
    if not SDK_READY:
        return None

    event_trace_id = resolve_trace_id(trace_id)
    payload = {
        "trace_id": event_trace_id,
        "timestamp": format_timestamp(timestamp or datetime.datetime.now(datetime.UTC)),
        "location": location,
        "type": type,
        "code": str(code) if code is not None else None,
        "details": normalize_details(details)
    }
    enqueue_payload(
        path = EVENTS_PATH,
        payload = payload,
        trace_id = event_trace_id,
        kind = "event"
    )

    return event_trace_id


def log_exception(
    location:str,
    error:BaseException,
    details:dict[str, typing.Any] | None = None,
    trace_id:str | None = None
) -> str | None:
    """Send an exception event for the current trace.

    Args:
        location: Script, module, page, or component where the exception happened.
        error: Exception that was raised.
        details: Additional structured exception details.
        trace_id: Event trace id. Uses the active request trace id when omitted.

    Returns:
        The trace id sent with the exception event, or None when disabled.
    """
    if not SDK_READY:
        return None

    exception_details = {
        **normalize_details(details),
        "content": "".join(
            traceback.format_exception(
                type(error),
                error,
                error.__traceback__
            )
        )
    }
    return log_event(
        type = "exception",
        location = location,
        trace_id = trace_id,
        code = type(error).__name__,
        details = exception_details
    )


def log_http_request(
    host:str,
    endpoint:str,
    method:str,
    status_code:int,
    details:dict[str, typing.Any] | None = None,
    trace_id:str | None = None,
    start_time:datetime.datetime | None = None,
    duration_ms:float | None = None,
    user_id:str | None = None,
    endpoint_override:str | None = None
) -> str | None:
    """Send a completed HTTP request to the analytics ingestion API.

    Args:
        host: Required request host for inbound or outbound HTTP traffic.
        endpoint: Stable route or operation label.
        method: HTTP method.
        status_code: HTTP response status code.
        details: Additional structured request details.
        trace_id: Request trace id. Uses the active request trace id when omitted.
        start_time: UTC datetime when the request started. Defaults to now.
        duration_ms: Duration in milliseconds. Calculated from start_time when omitted.
        user_id: Optional anonymized user or client identifier.
        endpoint_override: Optional stable route label to send instead of endpoint.

    Returns:
        The trace id sent with the HTTP request, or None when disabled.
    """
    if not SDK_READY:
        return None

    request_trace_id = resolve_trace_id(trace_id)
    request_start_time = start_time or datetime.datetime.now(datetime.UTC)

    if duration_ms is None:
        duration_ms = calculate_duration_ms(request_start_time)

    payload = {
        "trace_id": request_trace_id,
        "host": host,
        "endpoint": endpoint_override or endpoint,
        "method": method,
        "start_time": format_timestamp(request_start_time),
        "duration_ms": duration_ms,
        "status_code": status_code,
        "user_id": user_id,
        "details": normalize_details(details)
    }
    enqueue_payload(
        path = HTTP_REQUESTS_PATH,
        payload = payload,
        trace_id = request_trace_id,
        kind = "http_request"
    )

    return request_trace_id


def start_span(
    code:str,
    trace_id:str | None = None,
    parent_span_id:str | None = None
) -> ActiveSpan | None:
    """Start a span that can be completed with end_span.

    Args:
        code: Low-cardinality identifier for the recurring span.
        trace_id: Span trace id. Uses the active request trace id when omitted.
        parent_span_id: Optional parent span id for nested work.

    Returns:
        Active span object, or None when disabled.
    """
    if not SDK_READY:
        return None

    return ActiveSpan(
        id = generate_span_id(),
        trace_id = resolve_trace_id(trace_id),
        code = code,
        started_at = datetime.datetime.now(datetime.UTC),
        parent_span_id = parent_span_id
    )


def end_span(
    span:ActiveSpan | None,
    status:str,
    details:dict[str, typing.Any] | None = None
) -> tuple[str, str] | None:
    """Complete and send a span started with start_span.

    Args:
        span: Active span object returned by start_span.
        status: Low-cardinality outcome such as success, failure, or cancelled.
        details: Additional structured span details.

    Returns:
        The trace id and span id sent with the span, or None when disabled.
    """
    if not SDK_READY or span is None:
        return None

    return log_span(
        code = span.code,
        status = status,
        details = details,
        trace_id = span.trace_id,
        id = span.id,
        parent_span_id = span.parent_span_id,
        start_time = span.started_at,
        duration_ms = calculate_duration_ms(span.started_at)
    )


def trace_span(
    code:str,
    location:str | None = None,
    details:dict[str, typing.Any] | None = None,
    parent_span_id:str | None = None
) -> typing.Callable[
    [typing.Callable[..., typing.Any]],
    typing.Callable[..., typing.Any]
]:
    """Wrap a sync or async function in a span and log exceptions.

    Args:
        code: Low-cardinality identifier for the recurring span.
        location: Event location used when the wrapped function raises.
        details: Static details to include on the emitted span.
        parent_span_id: Optional parent span id for nested work.

    Returns:
        Decorator for wrapping a function with span telemetry.
    """
    def decorate(
        function:typing.Callable[..., typing.Any]
    ) -> typing.Callable[..., typing.Any]:
        if inspect.iscoroutinefunction(function):
            @functools.wraps(function)
            async def async_wrapper(
                *args:typing.Any,
                **kwargs:typing.Any
            ) -> typing.Any:
                if not SDK_READY:
                    return await function(*args, **kwargs)

                span = start_span(
                    code = code,
                    parent_span_id = parent_span_id
                )

                try:
                    result = await function(*args, **kwargs)
                except Exception as error:
                    end_span(
                        span = span,
                        status = "failure",
                        details = {
                            **normalize_details(details),
                            "error": type(error).__name__
                        }
                    )

                    if location is not None:
                        log_exception(
                            location = location,
                            error = error,
                            trace_id = span.trace_id if span is not None else None
                        )

                    raise

                end_span(
                    span = span,
                    status = "success",
                    details = details
                )
                return result

            return async_wrapper

        @functools.wraps(function)
        def wrapper(*args:typing.Any, **kwargs:typing.Any) -> typing.Any:
            if not SDK_READY:
                return function(*args, **kwargs)

            span = start_span(
                code = code,
                parent_span_id = parent_span_id
            )

            try:
                result = function(*args, **kwargs)
            except Exception as error:
                end_span(
                    span = span,
                    status = "failure",
                    details = {
                        **normalize_details(details),
                        "error": type(error).__name__
                    }
                )

                if location is not None:
                    log_exception(
                        location = location,
                        error = error,
                        trace_id = span.trace_id if span is not None else None
                    )

                raise

            end_span(
                span = span,
                status = "success",
                details = details
            )
            return result

        return wrapper

    return decorate


def log_span(
    code:str,
    status:str,
    details:dict[str, typing.Any] | None = None,
    trace_id:str | None = None,
    id:str | None = None,
    parent_span_id:str | None = None,
    start_time:datetime.datetime | None = None,
    duration_ms:float | None = None
) -> tuple[str, str] | None:
    """Send a completed internal span to the analytics ingestion API.

    Args:
        code: Low-cardinality identifier for the recurring span.
        status: Low-cardinality outcome such as success, failure, or cancelled.
        details: Additional structured span details.
        trace_id: Span trace id. Uses the active request trace id when omitted.
        id: Span id. Generated when omitted.
        parent_span_id: Optional parent span id for nested work.
        start_time: UTC datetime when the span started. Defaults to now.
        duration_ms: Duration in milliseconds. Calculated from start_time when omitted.

    Returns:
        The trace id and span id sent with the span, or None when disabled.
    """
    if not SDK_READY:
        return None

    span_trace_id = resolve_trace_id(trace_id)
    span_id = id or generate_span_id()
    span_start_time = start_time or datetime.datetime.now(datetime.UTC)

    if duration_ms is None:
        duration_ms = calculate_duration_ms(span_start_time)

    payload = {
        "id": span_id,
        "trace_id": span_trace_id,
        "parent_span_id": parent_span_id,
        "code": code,
        "start_time": format_timestamp(span_start_time),
        "duration_ms": duration_ms,
        "status": status,
        "details": normalize_details(details)
    }
    enqueue_payload(
        path = SPANS_PATH,
        payload = payload,
        trace_id = span_trace_id,
        kind = "span"
    )

    return span_trace_id, span_id


def enqueue_payload(
    path:str,
    payload:dict[str, typing.Any],
    trace_id:str,
    kind:str
) -> bool:
    """Queue a telemetry payload for the background worker.

    Args:
        path: Intake endpoint path.
        payload: JSON payload to send.
        trace_id: Trace id used for logging.
        kind: Telemetry kind used for logging.

    Returns:
        True when the payload was accepted into the in-memory queue.
    """
    if CONFIG is None or not SDK_READY:
        return False

    queued_payload = QueuedPayload(
        path = path,
        payload = payload,
        trace_id = trace_id,
        kind = kind
    )

    try:
        TELEMETRY_QUEUE.put_nowait(queued_payload)
    except queue.Full:
        record_dropped_payload(kind = kind, trace_id = trace_id)
        return False

    return True


def send_payload(
    path:str,
    payload:dict[str, typing.Any],
    trace_id:str,
    kind:str
) -> bool:
    """Queue a telemetry payload for backward compatibility.

    Args:
        path: Intake endpoint path.
        payload: JSON payload to send.
        trace_id: Trace id used for logging.
        kind: Telemetry kind used for logging.

    Returns:
        True when the payload was accepted into the in-memory queue.
    """
    return enqueue_payload(
        path = path,
        payload = payload,
        trace_id = trace_id,
        kind = kind
    )


def start_worker() -> bool:
    """Start the background telemetry worker.

    Args:
        None.

    Returns:
        True when the worker is running or was already running.
    """
    if CONFIG is None or not SDK_READY:
        logger.info("analytics_worker_not_started reason=sdk_not_ready")
        return False

    global WORKER_THREAD

    with WORKER_LOCK:
        if WORKER_THREAD is not None and WORKER_THREAD.is_alive():
            should_log_start = False
        else:
            WORKER_STOP_EVENT.clear()
            WORKER_THREAD = threading.Thread(
                target = run_worker,
                kwargs = {"config": CONFIG},
                name = "analytics-sdk-worker",
                daemon = True
            )
            WORKER_THREAD.start()
            should_log_start = True

    if should_log_start:
        logger.info("analytics_worker_started queue_max_size=%s", QUEUE_MAX_SIZE)

    enqueue_startup_event()
    return True


def shutdown_worker(
    timeout_seconds:float = WORKER_JOIN_TIMEOUT_SECONDS
) -> bool:
    """Stop the background telemetry worker after flushing queued payloads.

    Args:
        timeout_seconds: Maximum seconds to wait for worker shutdown.

    Returns:
        True when the worker stopped or was not running.
    """
    global WORKER_THREAD

    with WORKER_LOCK:
        thread = WORKER_THREAD

        if thread is None:
            return True

        WORKER_STOP_EVENT.set()

    thread.join(timeout = timeout_seconds)

    with WORKER_LOCK:
        if thread.is_alive():
            logger.warning(
                "analytics_worker_shutdown_timeout queued=%s",
                TELEMETRY_QUEUE.qsize()
            )
            return False

        WORKER_THREAD = None
        WORKER_STOP_EVENT.clear()

    logger.info("analytics_worker_stopped")
    return True


def run_worker(config:AnalyticsConfig) -> None:
    """Send queued telemetry until shutdown and queue drain complete.

    Args:
        config: Resolved SDK configuration.

    Returns:
        None.
    """
    while not WORKER_STOP_EVENT.is_set() or not TELEMETRY_QUEUE.empty():
        try:
            queued_payload = TELEMETRY_QUEUE.get(timeout = QUEUE_GET_TIMEOUT_SECONDS)
        except queue.Empty:
            continue

        try:
            send_payload_with_config(
                config = config,
                path = queued_payload.path,
                payload = queued_payload.payload,
                trace_id = queued_payload.trace_id,
                kind = queued_payload.kind
            )
        finally:
            TELEMETRY_QUEUE.task_done()


def enqueue_startup_event() -> None:
    """Queue the SDK startup event once per process.

    Args:
        None.

    Returns:
        None.
    """
    global STARTUP_EVENT_ENQUEUED

    with WORKER_LOCK:
        if STARTUP_EVENT_ENQUEUED:
            return

        STARTUP_EVENT_ENQUEUED = True

    trace_id = generate_trace_id()
    enqueue_payload(
        path = EVENTS_PATH,
        payload = {
            "trace_id": trace_id,
            "timestamp": format_timestamp(datetime.datetime.now(datetime.UTC)),
            "location": "analytics.sdk",
            "type": "backend-event",
            "code": "sdk.startup",
            "details": {
                "sdk": "python",
                "version": SDK_VERSION
            }
        },
        trace_id = trace_id,
        kind = "startup_event"
    )


def record_dropped_payload(kind:str, trace_id:str) -> None:
    """Record and log telemetry dropped because the local queue is full.

    Args:
        kind: Telemetry kind used for logging.
        trace_id: Trace id used for logging.

    Returns:
        None.
    """
    global DROPPED_RECORDS_TOTAL

    with DROPPED_LOCK:
        DROPPED_RECORDS_TOTAL += 1
        dropped_records_total = DROPPED_RECORDS_TOTAL

    if dropped_records_total == 1 or dropped_records_total % 100 == 0:
        logger.warning(
            "analytics_telemetry_dropped trace_id=%s kind=%s reason=queue_full dropped_total=%s",
            trace_id,
            kind,
            dropped_records_total
        )


def send_payload_with_config(
    config:AnalyticsConfig,
    path:str,
    payload:dict[str, typing.Any],
    trace_id:str,
    kind:str
) -> bool:
    """Send a telemetry payload using an explicit SDK config.

    Args:
        config: Resolved SDK configuration.
        path: Intake endpoint path.
        payload: JSON payload to send.
        trace_id: Trace id used for logging.
        kind: Telemetry kind used for logging.

    Returns:
        True when the endpoint responds with a 2xx status code.
    """
    url = build_url(config = config, path = path)

    try:
        request = urllib.request.Request(
            url,
            data = json.dumps(payload).encode("utf-8"),
            headers = {
                "Content-Type": "application/json",
                "X-Client-Id": config.client_id,
                "X-Client-Secret": config.client_secret
            },
            method = "POST"
        )
        logger.info(
            "analytics_telemetry_sending trace_id=%s kind=%s",
            trace_id,
            kind
        )
        with urllib.request.urlopen(request, timeout = SEND_TIMEOUT_SECONDS) as response:
            response.read()
            success = 200 <= response.status < 300

        if success:
            logger.info("analytics_telemetry_sent trace_id=%s kind=%s", trace_id, kind)
            return True

        logger.warning(
            "analytics_telemetry_failed trace_id=%s kind=%s status=%s",
            trace_id,
            kind,
            response.status
        )
        return False
    except urllib.error.HTTPError as error:
        logger.warning(
            "analytics_telemetry_failed trace_id=%s kind=%s status=%s reason=%s",
            trace_id,
            kind,
            error.code,
            error.reason
        )
    except urllib.error.URLError as error:
        logger.warning(
            "analytics_telemetry_failed trace_id=%s kind=%s reason=%s",
            trace_id,
            kind,
            error.reason
        )
    except (TimeoutError, socket.timeout) as error:
        logger.warning(
            "analytics_telemetry_failed trace_id=%s kind=%s reason=timeout error=%s",
            trace_id,
            kind,
            error
        )
    except (TypeError, ValueError) as error:
        logger.warning(
            "analytics_telemetry_failed trace_id=%s kind=%s reason=invalid_payload error=%s",
            trace_id,
            kind,
            error
        )
    except Exception as error:
        logger.warning(
            "analytics_telemetry_failed trace_id=%s kind=%s reason=unexpected error=%s",
            trace_id,
            kind,
            error
        )
        logger.debug("analytics_telemetry_failed_traceback", exc_info = True)

    return False


def load_config() -> tuple[AnalyticsConfig | None, list[str]]:
    """Load SDK configuration from environment variables.

    Args:
        None.

    Returns:
        The resolved config and a list of missing environment variable names.
    """
    missing:list[str] = []
    client_id = os.environ.get("ANALYTICS_ID")
    client_secret = os.environ.get("ANALYTICS_SECRET")
    base_url = os.environ.get("ANALYTICS_BASE_URL")

    if not client_id:
        missing.append("ANALYTICS_ID")

    if not client_secret:
        missing.append("ANALYTICS_SECRET")

    if not base_url:
        missing.append("ANALYTICS_BASE_URL")

    if missing:
        return None, missing

    return (
        AnalyticsConfig(
            client_id = typing.cast(str, client_id),
            client_secret = typing.cast(str, client_secret),
            base_url = typing.cast(str, base_url).rstrip("/")
        ),
        []
    )


def run_readiness_check(config:AnalyticsConfig | None, missing:list[str]) -> bool:
    """Check whether the SDK has enough config to queue telemetry.

    Args:
        config: Resolved SDK config, or None when missing env vars.
        missing: Missing environment variable names.

    Returns:
        True when required environment variables are configured.
    """
    if config is None:
        logger.warning(
            "analytics_sdk_ready status=disabled reason=missing_env missing=%s",
            ",".join(missing)
        )
        return False

    logger.info(
        "analytics_sdk_ready status=enabled base_url=%s mode=queued",
        config.base_url
    )
    return True


def build_url(config:AnalyticsConfig, path:str) -> str:
    """Build an intake URL from the configured analytics base URL.

    Args:
        config: Resolved SDK configuration.
        path: Intake endpoint path.

    Returns:
        Absolute intake URL.
    """
    return f"{config.base_url}/{path.lstrip('/')}"


def normalize_details(
    details:dict[str, typing.Any] | None
) -> dict[str, typing.Any]:
    """Return a JSON object for optional telemetry details.

    Args:
        details: Optional structured telemetry details.

    Returns:
        The provided details or an empty JSON object.
    """
    if details is not None:
        return details

    return {}  # Example: {"key": "value"}


def calculate_duration_ms(start_time:datetime.datetime) -> float:
    """Calculate elapsed milliseconds since a UTC start time.

    Args:
        start_time: UTC datetime when the work started.

    Returns:
        Elapsed duration in milliseconds.
    """
    return round(
        (
            datetime.datetime.now(datetime.UTC) - start_time
        ).total_seconds() * 1000,
        2
    )


def format_timestamp(value:datetime.datetime) -> str:
    """Format a UTC datetime for the analytics API.

    Args:
        value: UTC datetime value.

    Returns:
        ISO-8601 timestamp with millisecond precision and Z suffix.
    """
    return value.isoformat(timespec = "milliseconds").replace("+00:00", "Z")


def configure_logging() -> None:
    """Configure basic local logging when the app has no handlers.

    Args:
        None.

    Returns:
        None.
    """
    if not logging.getLogger().handlers:
        logging.basicConfig(level = logging.INFO)


configure_logging()
CONFIG, MISSING_ENV_VARS = load_config()
SDK_READY = run_readiness_check(config = CONFIG, missing = MISSING_ENV_VARS)
