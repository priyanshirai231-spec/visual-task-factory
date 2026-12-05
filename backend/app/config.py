from dataclasses import dataclass
import os
from pathlib import Path

from dotenv import load_dotenv


BACKEND_DIR = Path(__file__).resolve().parents[1]
load_dotenv(BACKEND_DIR / ".env")


def _origins_from_env() -> tuple[str, ...]:
    configured = os.getenv("VTF_CORS_ORIGINS", "http://localhost:5173")
    return tuple(origin.strip() for origin in configured.split(",") if origin.strip())


def _path_from_env(name: str, default: Path) -> Path:
    configured = Path(os.getenv(name, str(default)))
    return configured if configured.is_absolute() else BACKEND_DIR / configured


@dataclass(frozen=True)
class Settings:
    api_title: str = os.getenv("VTF_API_TITLE", "Visual Task Factory API")
    api_version: str = os.getenv("VTF_API_VERSION", "1.0.0")
    cors_origins: tuple[str, ...] = _origins_from_env()
    generated_dir: Path = _path_from_env(
        "VTF_GENERATED_DIR", BACKEND_DIR / "static" / "generated"
    )
    database_path: Path = _path_from_env(
        "VTF_DATABASE_PATH", BACKEND_DIR / "data" / "tasks.sqlite3"
    )


settings = Settings()
settings.generated_dir.mkdir(parents=True, exist_ok=True)
