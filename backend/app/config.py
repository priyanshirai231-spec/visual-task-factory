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


def _models_from_env() -> tuple[str, ...]:
    configured = os.getenv("VTF_MODELS", "")
    return tuple(model.strip() for model in configured.split(",") if model.strip())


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
    debug: bool = os.getenv(
        "VTF_DEBUG", os.getenv("DEBUG", "false")
    ).strip().lower() == "true"
    model_api_url: str = os.getenv("VTF_MODEL_API_URL", "").strip()
    model_api_key: str = os.getenv("VTF_MODEL_API_KEY", "").strip()
    models: tuple[str, ...] = _models_from_env()
    model_concurrency: int = max(1, int(os.getenv("VTF_MODEL_CONCURRENCY", "3")))


settings = Settings()
settings.generated_dir.mkdir(parents=True, exist_ok=True)
