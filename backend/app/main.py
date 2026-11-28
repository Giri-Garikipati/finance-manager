from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.config import settings
from app.routers import auth, categories, dashboard, imports, recurring, rules, tags, transactions

app = FastAPI(title="Finance Manager")

# Browsers only let a page read answers from another address if that address says so
# (CORS). We allow exactly one website: our own React app.
app.add_middleware(
    CORSMiddleware,
    allow_origins=[settings.frontend_origin],
    allow_methods=["*"],
    allow_headers=["Authorization", "Content-Type"],
)
app.include_router(auth.router)
app.include_router(categories.router)
app.include_router(tags.router)
app.include_router(transactions.router)
app.include_router(recurring.router)
app.include_router(recurring.summary_router)
app.include_router(imports.router)
app.include_router(rules.router)
app.include_router(dashboard.router)


@app.get("/health")
def health() -> dict[str, str]:
    """Tell callers (for example Render) that the app is running."""
    return {"status": "ok"}
