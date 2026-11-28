from fastapi import FastAPI

from app.routers import auth, categories, transactions

app = FastAPI(title="Finance Manager")
app.include_router(auth.router)
app.include_router(categories.router)
app.include_router(transactions.router)


@app.get("/health")
def health() -> dict[str, str]:
    """Tell callers (for example Render) that the app is running."""
    return {"status": "ok"}
