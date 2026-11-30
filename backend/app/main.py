
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles

from app.generators.chart_generator import generate_chart

app = FastAPI(
    title="Visual Task Factory API",
    description="Synthetic visual task generation and evaluation",
    version="1.0.0"
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"]
)

app.mount(
    "/generated",
    StaticFiles(directory="static/generated"),
    name="generated"
)

tasks = {}


@app.get("/")
def home():
    return {
        "message": "Visual Task Factory API is running!"
    }


@app.post("/generate")
def generate_task():

    task = generate_chart()

    import uuid
    task_id = str(uuid.uuid4())

    tasks[task_id] = task

    return {
        "task_id": task_id,
        "image_url": f"http://127.0.0.1:8000/generated/{task['filename']}",
        "question": task["question"],
        "category": "Chart Understanding"
    }


# Development-only endpoint.
# Never expose this endpoint in the production application.
@app.get("/debug/{task_id}")
def debug_task(task_id: str):

    if task_id not in tasks:
        return {"error": "Task not found"}

    return tasks[task_id]["ground_truth"]
