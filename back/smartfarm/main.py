from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from app.database import engine, Base
from app.config import settings
from app.routers import auth, zones, measurements, farms, nodes
import uvicorn

Base.metadata.create_all(bind=engine)

app = FastAPI(title="Smart Farm API")

allowed_origins = [
    "http://localhost:3000",
    "http://127.0.0.1:3000",
    "http://localhost:5173",
    "http://127.0.0.1:5173",
]

# CORS Configuration - Must be added BEFORE routers
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Include all routers
app.include_router(auth.router, prefix="/api/auth", tags=["Authentication"])
app.include_router(farms.router, prefix="/api/farms", tags=["Farms"])
app.include_router(zones.router, prefix="/api/zones", tags=["Zones"])
app.include_router(nodes.router, prefix="/api/nodes", tags=["Nodes"])
app.include_router(measurements.router, prefix="/api/measurements", tags=["Measurements"])

@app.get("/")
def root():
    return {"message": "Server is up and routes are mounted!"}

if __name__ == "__main__":
    uvicorn.run("main:app", host="0.0.0.0", port=8000, reload=True)
