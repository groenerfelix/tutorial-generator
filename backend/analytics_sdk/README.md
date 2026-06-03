# Analytics SDK

Copy-pasteable Python SDK for sending telemetry to the analytics service. It supports:

- point-in-time events
- exception events with tracebacks
- HTTP request logs
- internal spans and timed function decorators
- request trace context for Flask and FastAPI
- background telemetry delivery with a bounded in-memory queue

## Setup

Copy the `analytics_sdk/` folder into your project and configure these environment variables before importing it:

```env
ANALYTICS_ID=svc_xxxxxxxxxxxxxxxxxxxxx
ANALYTICS_SECRET=svc_secret_xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx
ANALYTICS_BASE_URL=http://127.0.0.1:8000
```

At import time, the SDK only checks that required environment variables are present. It does not contact the analytics service. When the background worker starts, it queues one startup event with:

- `location = "analytics.sdk"`
- `type = "backend-event"`
- `code = "sdk.startup"`

If required env vars are missing, `analytics_sdk.SDK_READY` is `False`. When disabled, telemetry functions return immediately and do not slow the app.

Load `.env` before importing the SDK:

```python
import dotenv


dotenv.load_dotenv()

import analytics_sdk
```

## Flask

Install the Flask hooks once after creating the app:

```python
import atexit
import flask

import analytics_sdk


app = flask.Flask(__name__)
analytics_sdk.flask_middleware.install(app)

if analytics_sdk.SDK_READY:
    analytics_sdk.start_worker()
    atexit.register(analytics_sdk.shutdown_worker)
```

The middleware creates a trace id for each request, logs HTTP request telemetry after the response, and reuses Flask route templates for endpoint cardinality. For example, `/addone/3` is logged as `/addone/<value>`. Requests without a matching route are logged as `__not_found__`.

HTTP request details include:

- `query_string`: raw query string, only when present
- `referrer`: first `utm_source`, then `Referer` header, then `Referrer` header, only when present
- `requested_path`: original path, only for requests without a matching route

## FastAPI

Install the FastAPI middleware once after creating the app:

```python
import contextlib
import typing

import fastapi

import analytics_sdk


@contextlib.asynccontextmanager
async def lifespan(app:fastapi.FastAPI) -> typing.AsyncIterator[None]:
    if analytics_sdk.SDK_READY:
        analytics_sdk.start_worker()

    try:
        yield
    finally:
        if analytics_sdk.SDK_READY:
            analytics_sdk.shutdown_worker()


app = fastapi.FastAPI(lifespan = lifespan)
analytics_sdk.fastapi_middleware.install(app)
```

The middleware creates a trace id for each request, logs HTTP request telemetry after the response, and reuses FastAPI route templates for endpoint cardinality. For example, `/addone/3` is logged as `/addone/{value}`. Requests without a matching route are logged as `__not_found__`.

HTTP request details include:

- `query_string`: raw query string, only when present
- `referrer`: first `utm_source`, then `Referer` header, then `Referrer` header, only when present
- `requested_path`: original path, only for requests without a matching route

## Events

Use events for point-in-time facts.

```python
analytics_sdk.log_event(
    location = "app.checkout",
    type = "backend-event",
    code = "payment_started",
    details = {"cart_id": "cart_123"}
)
```

Parameters:

- `location:str`: Required. Stable module, route, component, or workflow location.
- `type:EventType | str = EventType.BACKEND`: Optional. Low-cardinality event type.
- `details:dict[str, Any] | None = None`: Optional. JSON-serializable structured details.
- `trace_id:str | None = None`: Optional. Uses the active request trace id when omitted.
- `timestamp:datetime | None = None`: Optional. Defaults to current UTC time.
- `code:EventCode | str | int | None = None`: Optional. Low-cardinality event code.

Returns the trace id queued, or `None` when the SDK is disabled.

## Exceptions

Use exceptions when you have the exception object and want traceback content included.

```python
try:
    charge_customer()
except Exception as error:
    analytics_sdk.log_exception(
        location = "app.checkout",
        error = error,
        details = {"cart_id": "cart_123"}
    )
    raise
```

Parameters:

- `location:str`: Required. Stable place where the exception happened.
- `error:BaseException`: Required. Exception object to report.
- `details:dict[str, Any] | None = None`: Optional. Extra JSON-serializable details.
- `trace_id:str | None = None`: Optional. Uses the active request trace id when omitted.

The SDK sends this as an event with `type = "exception"` and `code` set to the exception class name. Returns the trace id queued, or `None` when disabled.

## HTTP Requests

Framework middleware logs inbound HTTP requests automatically. Use `log_http_request` manually for outbound HTTP calls or custom request records.

```python
analytics_sdk.log_http_request(
    host = "api.stripe.com",
    endpoint = "/v1/payment_intents",
    method = "POST",
    status_code = 200,
    details = {"provider": "stripe"}
)
```

Parameters:

- `host:str`: Required. Host name for inbound or outbound traffic.
- `endpoint:str`: Required. Stable endpoint label. Do not include query strings.
- `method:str`: Required. HTTP method.
- `status_code:int`: Required. HTTP response status code.
- `details:dict[str, Any] | None = None`: Optional. JSON-serializable details.
- `trace_id:str | None = None`: Optional. Uses the active request trace id when omitted.
- `start_time:datetime | None = None`: Optional. Defaults to current UTC time.
- `duration_ms:float | None = None`: Optional. Calculated from `start_time` when omitted.
- `user_id:str | None = None`: Optional. Anonymized user or client identifier.
- `endpoint_override:str | None = None`: Optional. Stable endpoint label to send instead of `endpoint`.

Returns the trace id queued, or `None` when disabled.

## Spans

Use spans for timed internal work.

```python
span = analytics_sdk.start_span(code = "sync-users")

try:
    synced_count = sync_users()
except Exception:
    analytics_sdk.end_span(
        span = span,
        status = "failure"
    )
    raise

analytics_sdk.end_span(
    span = span,
    status = "success",
    details = {"synced_count": synced_count}
)
```

`start_span` parameters:

- `code:str`: Required. Low-cardinality span identifier.
- `trace_id:str | None = None`: Optional. Uses the active request trace id when omitted.
- `parent_span_id:str | None = None`: Optional. Parent span id for nested work.

`start_span` returns an `ActiveSpan`, or `None` when disabled.

`end_span` parameters:

- `span:ActiveSpan | None`: Required. The value returned by `start_span`.
- `status:str`: Required. Low-cardinality status such as `success`, `failure`, or `cancelled`.
- `details:dict[str, Any] | None = None`: Optional. JSON-serializable span details.

`end_span` returns `(trace_id, span_id)` after queueing the span, or `None` when disabled.

## Span Decorator

Use `trace_span` for simple timed functions.

```python
@analytics_sdk.trace_span(
    code = "roll",
    location = "app.roll"
)
def roll() -> int:
    return random.randint(1, 6)
```

Parameters:

- `code:str`: Required. Low-cardinality span identifier.
- `location:str | None = None`: Optional. When set, raised exceptions also become exception events.
- `details:dict[str, Any] | None = None`: Optional. Static details included on the emitted span.
- `parent_span_id:str | None = None`: Optional. Parent span id for nested work.

The decorator supports sync and async functions. It records `status = "success"` when the function returns and `status = "failure"` when it raises.

## IDs And Context

- `generate_trace_id() -> str`: Creates a UUID trace id.
- `generate_span_id() -> str`: Creates a UUID span id.
- Middleware stores request trace context with `contextvars`, so normal SDK calls inside a request share one trace id.
- For background jobs, create and pass a trace id explicitly.
- Call `start_worker()` during app startup and `shutdown_worker()` during app shutdown.
- Telemetry calls enqueue records and return immediately. If the queue is full, records are dropped and the SDK logs the dropped count.

## Limitations

- The worker sends queued records to the existing single-record endpoints with synchronous `urllib` calls.
- There are no retries, service-side batch endpoints, or sampling yet.
- Development reloaders may emit more than one startup event.
- The browser/client-side sender is not included in this Python SDK.
