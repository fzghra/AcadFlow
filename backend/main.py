from fastapi import FastAPI

app = FastAPI(title="AcadFlow API")


@app.get("/health")
def health_check():
	return {"status": "ok", "message": "AcadFlow backend aktif!"}
