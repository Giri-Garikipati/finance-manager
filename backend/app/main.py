from fastapi import FastAPI

from app.routers import auth, categories, imports, recurring, rules, tags, transactions

app = FastAPI(title="Finance Manager")
app.include_router(auth.router)
app.include_router(categories.router)
app.include_router(tags.router)
app.include_router(transactions.router)
app.include_router(recurring.router)
app.include_router(recurring.summary_router)
app.include_router(imports.router)
app.include_router(rules.router)


@app.get("/health")
def health() -> dict[str, str]:
    """Tell callers (for example Render) that the app is running."""
    return {"status": "ok"}
