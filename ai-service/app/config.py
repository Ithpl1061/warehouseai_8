"""
Central configuration for the AI service.

Reads camera/NVR settings from environment variables so the same code works whether
you're pointed at the CP Plus NVR directly (10.10.52.20) or at a docker-compose network alias.
"""
from pydantic_settings import BaseSettings
from typing import Literal
from urllib.parse import quote


class Settings(BaseSettings):
    # NVR connection
    nvr_ip: str = "10.10.52.20"
    nvr_username: str = "admin"
    # No hardcoded default on purpose - always set via AI_NVR_PASSWORD env var
    # (docker/.env, gitignored). Never commit real credentials into source code.
    nvr_password: str = ""
    nvr_port: int = 554
    nvr_channels: int = 20

    # CP Plus units are Dahua OEM -> "dahua" pattern. Switch to "hikvision" if your model needs it.
    nvr_url_style: Literal["dahua", "hikvision", "generic"] = "dahua"

    # Dahua/CP Plus stream index: 0 = main stream (full res, heavy), 1 = sub stream
    # (lower res/bitrate). Many embedded NVRs can't reliably serve many simultaneous
    # main-stream connections - if cameras connect but frames keep failing to read,
    # switch this to 1.
    nvr_stream_subtype: int = 1

    # Backend integration
    backend_url: str = "http://localhost:5001"
    ai_service_key: str = "internal-ai-service-key"

    # Service
    host: str = "0.0.0.0"
    port: int = 8000

    # Detection tuning
    frame_sample_interval_sec: float = 1.0   # how often we pull+process a frame per camera
    barcode_min_confidence: float = 0.0      # pyzbar doesn't give confidence; kept for API symmetry
    # Minimum time (seconds) between two captures of the SAME barcode on the SAME
    # camera. Prevents one item sitting under a continuously-running camera from being
    # saved as dozens of duplicate scans (with dozens of duplicate images) while it
    # lingers in frame - each item is captured once per "pass" instead.
    barcode_recapture_cooldown_sec: float = 8.0
    person_conf_threshold: float = 0.45
    vehicle_conf_threshold: float = 0.45
    intrusion_dwell_sec: float = 2.0         # seconds a person must be inside a restricted zone to alert
    yard_dwell_alert_min: float = 45.0       # minutes a vehicle can sit in yard before an alert

    # Shared directory (mounted as a Docker volume shared with the backend container)
    # where captured frames (barcode scans, vehicle plates, etc.) are written.
    upload_path: str = "/data/uploads"

    class Config:
        env_file = ".env"
        env_prefix = "AI_"


settings = Settings()


def build_rtsp_url(channel: int) -> str:
    """Build the RTSP URL for a given NVR channel based on the configured NVR brand/style.
    Username/password are URL-encoded so special characters (e.g. '@' in a password)
    don't get misparsed as part of the URL structure."""
    user = quote(settings.nvr_username, safe="")
    pwd = quote(settings.nvr_password, safe="")

    if settings.nvr_url_style == "dahua":
        # CP Plus (Dahua OEM) pattern
        return (
            f"rtsp://{user}:{pwd}@"
            f"{settings.nvr_ip}:{settings.nvr_port}/cam/realmonitor?channel={channel}&subtype={settings.nvr_stream_subtype}"
        )
    if settings.nvr_url_style == "hikvision":
        return (
            f"rtsp://{user}:{pwd}@"
            f"{settings.nvr_ip}:{settings.nvr_port}/Streaming/Channels/{channel}01"
        )
    # generic ONVIF-ish fallback
    return (
        f"rtsp://{user}:{pwd}@"
        f"{settings.nvr_ip}:{settings.nvr_port}/channel{channel}"
    )
