from __future__ import annotations

import ipaddress
import socket
from dataclasses import dataclass
from urllib.parse import urlparse


class UnsafeUrlError(ValueError):
    """Raised when a target URL is not safe for browser automation."""


@dataclass(frozen=True)
class UrlGuardResult:
    """Result of URL normalization and SSRF validation."""

    original_url: str
    normalized_url: str
    hostname: str
    resolved_ips: tuple[str, ...]


BLOCKED_HOSTNAMES = {"localhost", "metadata.google.internal"}
BLOCKED_IPS = {ipaddress.ip_address("169.254.169.254")}


def validate_public_url(url: str, *, resolve: bool = True) -> UrlGuardResult:
    """Validate that a URL is public and safe to open in Browser Use.

    The guard blocks localhost, loopback, private, link-local, multicast,
    reserved, unspecified, and cloud metadata addresses.
    """

    parsed = urlparse(url)
    if parsed.scheme not in {"http", "https"}:
        raise UnsafeUrlError("Only http and https URLs are allowed")
    if not parsed.hostname:
        raise UnsafeUrlError("URL must include a hostname")

    hostname = parsed.hostname.lower().strip(".")
    if hostname in BLOCKED_HOSTNAMES or hostname.endswith(".localhost"):
        raise UnsafeUrlError(f"Blocked hostname: {hostname}")

    normalized = parsed._replace(fragment="").geturl()
    resolved_ips = _resolve_hostname(hostname) if resolve else tuple()
    for ip_text in resolved_ips:
        ip = ipaddress.ip_address(ip_text)
        if _is_blocked_ip(ip):
            raise UnsafeUrlError(f"Blocked resolved IP: {ip}")

    if _looks_like_ip(hostname):
        ip = ipaddress.ip_address(hostname)
        if _is_blocked_ip(ip):
            raise UnsafeUrlError(f"Blocked URL IP: {ip}")

    return UrlGuardResult(
        original_url=url,
        normalized_url=normalized,
        hostname=hostname,
        resolved_ips=resolved_ips,
    )


def _resolve_hostname(hostname: str) -> tuple[str, ...]:
    try:
        records = socket.getaddrinfo(hostname, None, proto=socket.IPPROTO_TCP)
    except socket.gaierror as exc:
        raise UnsafeUrlError(f"Unable to resolve hostname: {hostname}") from exc

    return tuple(sorted({record[4][0] for record in records}))


def _looks_like_ip(hostname: str) -> bool:
    try:
        ipaddress.ip_address(hostname)
    except ValueError:
        return False
    return True


def _is_blocked_ip(ip: ipaddress.IPv4Address | ipaddress.IPv6Address) -> bool:
    return (
        ip in BLOCKED_IPS
        or ip.is_loopback
        or ip.is_private
        or ip.is_link_local
        or ip.is_multicast
        or ip.is_reserved
        or ip.is_unspecified
    )
