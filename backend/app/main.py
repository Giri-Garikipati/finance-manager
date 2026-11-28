from fastapi import FastAPI

app = FastAPI(title="Finance Manager")


@app.get("/health")
def health() -> dict[str, str]:
    """Tell callers (for example Render) that the app is running."""
    return {"status": "ok"}
