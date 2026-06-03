import datetime
import logging
import typing
import urllib.parse

from backend.analytics_sdk import client
from backend.analytics_sdk import context


logger = logging.getLogger(__name__)
NOT_FOUND_ENDPOINT = "__not_found__"


class AnalyticsMiddleware:
    def __init__(self, app:typing.Callable):
        self.app = app

    async def __call__(
        self,
        scope:dict[str, typing.Any],
        receive:typing.Callable[[], typing.Awaitable[dict[str, typing.Any]]],
        send:typing.Callable[[dict[str, typing.Any]], typing.Awaitable[None]]
    ) -> None:
        if scope["type"] != "http" or not client.SDK_READY:
            await self.app(scope, receive, send)
            return

        trace_id = client.generate_trace_id()
        request_started_at = datetime.datetime.now(datetime.UTC)
        status_code = 500
        response_started = False
        user_id = context.anonymize_ip(get_client_ip(scope = scope))
        context_tokens = context.set_request_context(
            trace_id = trace_id,
            user_id = user_id
        )

        async def analytics_send(message:dict[str, typing.Any]) -> None:
            nonlocal response_started
            nonlocal status_code

            if message["type"] == "http.response.start":
                response_started = True
                status_code = typing.cast(int, message["status"])

            await send(message)

        try:
            await self.app(scope, receive, analytics_send)
        except Exception as error:
            logger.warning(
                "analytics_request_failed method=%s endpoint=%s trace_id=%s error=%s",
                scope["method"],
                get_route_endpoint(scope = scope),
                trace_id,
                error
            )
            logger.debug("analytics_request_failed_traceback", exc_info = True)
            status_code = 500

            if response_started:
                raise

            await send_internal_server_error(send = send)
        finally:
            try:
                log_request(
                    scope = scope,
                    trace_id = trace_id,
                    request_started_at = request_started_at,
                    status_code = status_code,
                    user_id = user_id
                )
            finally:
                context.reset_request_context(context_tokens)


def install(app:typing.Any) -> bool:
    """Install analytics request middleware on a FastAPI app.

    Args:
        app: FastAPI application instance.

    Returns:
        True when middleware was installed.
    """
    if not client.SDK_READY:
        logger.info("analytics_fastapi_middleware_disabled reason=sdk_not_ready")
        return False

    try:
        app.add_middleware(AnalyticsMiddleware)
    except Exception as error:
        logger.warning(
            "analytics_fastapi_middleware_disabled reason=install_failed error=%s",
            error
        )
        logger.debug("analytics_fastapi_middleware_install_failed", exc_info = True)
        return False

    logger.info("analytics_fastapi_middleware_enabled")
    return True


def log_request(
    scope:dict[str, typing.Any],
    trace_id:str,
    request_started_at:datetime.datetime,
    status_code:int,
    user_id:str | None
) -> None:
    """Send analytics for a completed ASGI request.

    Args:
        scope: ASGI request scope.
        trace_id: Unique id for correlating events from this request.
        request_started_at: UTC datetime when the request entered the app.
        status_code: HTTP response status code.
        user_id: Optional anonymized user or client identifier.

    Returns:
        None.
    """
    if not client.SDK_READY:
        return

    client.log_http_request(
        host = get_host(scope = scope),
        endpoint = get_route_endpoint(scope = scope),
        method = scope["method"],
        status_code = status_code,
        trace_id = trace_id,
        start_time = request_started_at,
        user_id = user_id,
        details = get_request_details(scope = scope)
    )


async def send_internal_server_error(
    send:typing.Callable[[dict[str, typing.Any]], typing.Awaitable[None]]
) -> None:
    """Send the demo's plain-text 500 response.

    Args:
        send: ASGI send callable.

    Returns:
        None.
    """
    await send(
        {
            "type": "http.response.start",
            "status": 500,
            "headers": [
                (b"content-type", b"text/plain; charset=utf-8")
            ]
        }
    )
    await send(
        {
            "type": "http.response.body",
            "body": b"Internal Server Error"
        }
    )


def get_client_ip(scope:dict[str, typing.Any]) -> str | None:
    """Read the client IP address from an ASGI request scope.

    Args:
        scope: ASGI request scope.

    Returns:
        Client IP address, or None when unavailable.
    """
    client_address = scope.get("client")

    if client_address is None:
        return None

    return typing.cast(str, client_address[0])


def get_host(scope:dict[str, typing.Any]) -> str:
    """Read the request host from ASGI headers or server details.

    Args:
        scope: ASGI request scope.

    Returns:
        Request host value.
    """
    host = context.get_header(
        headers = typing.cast(
            list[tuple[bytes, bytes]],
            scope.get("headers", [])
        ),
        name = b"host"
    )

    if host is not None:
        return host

    server = scope.get("server")

    if server is None:
        return "unknown"

    server_host, server_port = server
    return f"{server_host}:{server_port}"


def get_route_endpoint(scope:dict[str, typing.Any]) -> str:
    """Return the stable FastAPI route pattern for a request.

    Args:
        scope: ASGI request scope.

    Returns:
        FastAPI route path when available, otherwise the not-found label.
    """
    route_path = get_matching_route_path(scope = scope)

    if route_path is not None:
        return route_path

    return NOT_FOUND_ENDPOINT


def get_matching_route_path(scope:dict[str, typing.Any]) -> str | None:
    """Return the matched FastAPI route path.

    Args:
        scope: ASGI request scope.

    Returns:
        FastAPI route path when available, otherwise None.
    """
    route = scope.get("route")

    if route is not None and hasattr(route, "path_format"):
        return typing.cast(str, route.path_format)

    if route is not None and hasattr(route, "path"):
        return typing.cast(str, route.path)

    return None


def get_request_details(scope:dict[str, typing.Any]) -> dict[str, typing.Any]:
    """Build structured details for an ASGI request.

    Args:
        scope: ASGI request scope.

    Returns:
        HTTP request details for telemetry.
    """
    details:dict[str, typing.Any] = {}  # Example: {"query_string": "utm_source=demo"}
    query_string = get_query_string(scope = scope)
    referrer = get_referrer(scope = scope)

    if query_string is not None:
        details["query_string"] = query_string

    if referrer is not None:
        details["referrer"] = referrer

    if get_matching_route_path(scope = scope) is None:
        details["requested_path"] = typing.cast(str, scope.get("path", "unknown"))

    return details


def get_query_string(scope:dict[str, typing.Any]) -> str | None:
    """Read the request query string from an ASGI scope.

    Args:
        scope: ASGI request scope.

    Returns:
        Query string, or None when empty.
    """
    query_string = typing.cast(bytes, scope.get("query_string", b""))

    if not query_string:
        return None

    return query_string.decode("latin-1")


def get_referrer(scope:dict[str, typing.Any]) -> str | None:
    """Read request attribution from utm_source or referrer headers.

    Args:
        scope: ASGI request scope.

    Returns:
        The utm_source value, Referer header, Referrer header, or None.
    """
    query_string = get_query_string(scope = scope)

    if query_string is not None:
        query_params = urllib.parse.parse_qs(query_string)
        utm_sources = query_params.get("utm_source")

        if utm_sources and utm_sources[0]:
            return utm_sources[0]

    headers = typing.cast(
        list[tuple[bytes, bytes]],
        scope.get("headers", [])
    )
    return (
        context.get_header(headers = headers, name = b"referer")
        or context.get_header(headers = headers, name = b"referrer")
    )
