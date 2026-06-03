import contextvars
import hashlib
import ipaddress
import typing


current_trace_id:contextvars.ContextVar[str | None] = contextvars.ContextVar(
    "analytics_trace_id",
    default = None
)
current_user_id:contextvars.ContextVar[str | None] = contextvars.ContextVar(
    "analytics_user_id",
    default = None
)


def set_request_context(
    trace_id:str,
    user_id:str | None
) -> tuple[contextvars.Token[str | None], contextvars.Token[str | None]]:
    """Set telemetry context for the current request.

    Args:
        trace_id: Trace id to reuse for request-scoped telemetry.
        user_id: Optional anonymized user or client identifier.

    Returns:
        Context variable tokens that can restore the previous context.
    """
    return (
        current_trace_id.set(trace_id),
        current_user_id.set(user_id)
    )


def reset_request_context(
    tokens:tuple[contextvars.Token[str | None], contextvars.Token[str | None]]
) -> None:
    """Restore telemetry context after a request finishes.

    Args:
        tokens: Tokens returned by set_request_context.

    Returns:
        None.
    """
    trace_token, user_token = tokens
    current_trace_id.reset(trace_token)
    current_user_id.reset(user_token)


def get_current_trace_id() -> str | None:
    """Read the active request trace id when one exists.

    Args:
        None.

    Returns:
        The current request trace id, or None outside a request.
    """
    return current_trace_id.get()


def get_current_user_id() -> str | None:
    """Read the active request user id when one exists.

    Args:
        None.

    Returns:
        The current anonymized user id, or None outside a request.
    """
    return current_user_id.get()


def anonymize_ip(client_ip:str | None, hash_ip:bool = True) -> str | None:
    """Anonymize a client IP address or framework-provided client label.

    Args:
        client_ip: The IPv4, IPv6, or framework-provided client identifier.
        hash_ip: Whether to hash the anonymized network address.

    Returns:
        The anonymized IPv4 /24, IPv6 /48, or non-IP client identifier.
    """
    if client_ip is None:
        return None

    try:
        parsed_ip = ipaddress.ip_address(client_ip)
    except ValueError:
        if hash_ip:
            return hashlib.sha256(client_ip.encode("utf-8")).hexdigest()[:10]

        return client_ip

    if parsed_ip.version == 4:
        network = ipaddress.ip_network(
            f"{client_ip}/24",
            strict = False
        )
    else:
        network = ipaddress.ip_network(
            f"{client_ip}/48",
            strict = False
        )

    ip_address = str(network.network_address)

    if hash_ip:
        ip_address = hashlib.sha256(ip_address.encode("utf-8")).hexdigest()[:10]

    return ip_address


def get_header(
    headers:typing.Iterable[tuple[bytes, bytes]],
    name:bytes
) -> str | None:
    """Read a byte header value as latin-1 text.

    Args:
        headers: ASGI headers as byte pairs.
        name: Lowercase byte header name to read.

    Returns:
        Header value, or None when missing.
    """
    normalized_name = name.lower()

    for key, value in headers:
        if key.lower() == normalized_name:
            return value.decode("latin-1")

    return None
