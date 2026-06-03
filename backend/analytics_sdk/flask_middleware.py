import datetime
import logging
import typing

from backend.analytics_sdk import client
from backend.analytics_sdk import context


try:
    import flask
except ImportError:
    flask = None


logger = logging.getLogger(__name__)
NOT_FOUND_ENDPOINT = "__not_found__"


def install(app:typing.Any) -> bool:
    """Install analytics request hooks on a Flask app.

    Args:
        app: Flask application instance.

    Returns:
        True when hooks were installed.
    """
    if flask is None:
        logger.warning("analytics_flask_middleware_disabled reason=missing_flask")
        return False

    if not client.SDK_READY:
        logger.info("analytics_flask_middleware_disabled reason=sdk_not_ready")
        return False

    try:
        app.before_request(start_request)
        app.after_request(log_request)
        app.teardown_request(reset_request)
    except Exception as error:
        logger.warning(
            "analytics_flask_middleware_disabled reason=install_failed error=%s",
            error
        )
        logger.debug("analytics_flask_middleware_install_failed", exc_info = True)
        return False

    logger.info("analytics_flask_middleware_enabled")
    return True


def start_request() -> None:
    """Create trace context at the start of a Flask request.

    Args:
        None.

    Returns:
        None.
    """
    if flask is None:
        return

    trace_id = client.generate_trace_id()
    user_id = context.anonymize_ip(flask.request.remote_addr)
    flask.g.analytics_trace_id = trace_id
    flask.g.analytics_user_id = user_id
    flask.g.analytics_started_at = datetime.datetime.now(datetime.UTC)
    flask.g.analytics_context_tokens = context.set_request_context(
        trace_id = trace_id,
        user_id = user_id
    )


def log_request(response:typing.Any) -> typing.Any:
    """Send analytics for a completed Flask request.

    Args:
        response: Flask response object.

    Returns:
        The original response.
    """
    if flask is None or not client.SDK_READY:
        return response

    try:
        client.log_http_request(
            host = flask.request.host,
            endpoint = get_endpoint(),
            method = flask.request.method,
            status_code = response.status_code,
            trace_id = flask.g.analytics_trace_id,
            start_time = flask.g.analytics_started_at,
            user_id = flask.g.analytics_user_id,
            details = get_request_details()
        )
    except Exception as error:
        logger.warning(
            "analytics_request_log_failed trace_id=%s error=%s",
            getattr(flask.g, "analytics_trace_id", None),
            error
        )
        logger.debug("analytics_request_log_failed_traceback", exc_info = True)

    return response


def reset_request(error:BaseException | None = None) -> None:
    """Reset trace context after a Flask request finishes.

    Args:
        error: Optional exception raised during request handling.

    Returns:
        None.
    """
    if flask is None:
        return

    if error is not None:
        logger.warning(
            "analytics_request_failed method=%s endpoint=%s trace_id=%s error=%s",
            flask.request.method,
            get_endpoint(),
            getattr(flask.g, "analytics_trace_id", None),
            error
        )

    tokens = getattr(flask.g, "analytics_context_tokens", None)

    if tokens is not None:
        context.reset_request_context(tokens)


def get_endpoint() -> str:
    """Return the stable Flask route pattern for a request.

    Args:
        None.

    Returns:
        Flask route rule when available, otherwise the not-found label.
    """
    if flask is None:
        return "unknown"

    if flask.request.url_rule is not None:
        return flask.request.url_rule.rule

    return NOT_FOUND_ENDPOINT


def get_request_details() -> dict[str, typing.Any]:
    """Build structured details for a Flask request.

    Args:
        None.

    Returns:
        HTTP request details for telemetry.
    """
    if flask is None:
        return {}  # Example: {"query_string": None}

    details:dict[str, typing.Any] = {}  # Example: {"query_string": "utm_source=demo"}
    query_string = flask.request.query_string.decode("latin-1") or None
    referrer = get_referrer()

    if query_string is not None:
        details["query_string"] = query_string

    if referrer is not None:
        details["referrer"] = referrer

    if flask.request.url_rule is None:
        details["requested_path"] = flask.request.path

    return details


def get_referrer() -> str | None:
    """Read request attribution from utm_source or referrer headers.

    Args:
        None.

    Returns:
        The utm_source value, Referer header, Referrer header, or None.
    """
    if flask is None:
        return None

    utm_source = flask.request.args.get("utm_source")

    if utm_source:
        return utm_source

    return (
        flask.request.headers.get("Referer")
        or flask.request.headers.get("Referrer")
    )
