"""Build the React/Vite frontend before Vercel packages the FastAPI app."""
from __future__ import annotations

import shutil
import subprocess
from pathlib import Path

ROOT = Path(__file__).resolve().parent
FRONTEND = ROOT / "frontend"


def main() -> None:
    if shutil.which("npm") is None:
        raise SystemExit(
            "npm was not found. Install Node.js and npm, then run "
            "'cd frontend && npm install && npm run build'."
        )

    print("Installing React frontend dependencies...")
    subprocess.run(
        ["npm", "install", "--no-audit", "--no-fund"],
        cwd=FRONTEND,
        check=True,
    )
    print("Building AquaGuard AI React frontend...")
    subprocess.run(["npm", "run", "build"], cwd=FRONTEND, check=True)
    print("React frontend build completed.")


if __name__ == "__main__":
    main()
